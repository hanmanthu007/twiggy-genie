/**
 * Multi-provider LLM tool-calling adapter supporting Gemini, Groq, and OpenRouter.
 * Uses Node's native fetch — zero extra SDK bloat.
 */

const MODEL_PRICING_PER_1M = {
  // Approximate public USD pricing per 1M tokens (input / output)
  "gemini-3.5-flash-lite": { input: 0.1, output: 0.4 },
  "gemini-2.5-flash": { input: 0.3, output: 2.5 },
  "gemini-2.0-flash": { input: 0.1, output: 0.4 },
  "llama-3.3-70b-versatile": { input: 0.59, output: 0.79 },
  "llama-3.1-8b-instant": { input: 0.05, output: 0.08 },
  "google/gemini-2.5-flash": { input: 0.3, output: 2.5 },
  "openai/gpt-4o-mini": { input: 0.15, output: 0.6 }
};

function detectProviderConfig() {
  const preferred = String(process.env.LLM_PROVIDER || "").trim().toLowerCase();

  const configs = {
    gemini: process.env.GEMINI_API_KEY
      ? {
          provider: "gemini",
          apiKey: process.env.GEMINI_API_KEY,
          model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
          baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
        }
      : null,
    groq: process.env.GROQ_API_KEY
      ? {
          provider: "groq",
          apiKey: process.env.GROQ_API_KEY,
          model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
          baseUrl: "https://api.groq.com/openai/v1/chat/completions"
        }
      : null,
    openrouter: process.env.OPENROUTER_API_KEY
      ? {
          provider: "openrouter",
          apiKey: process.env.OPENROUTER_API_KEY,
          model: process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash",
          baseUrl: "https://openrouter.ai/api/v1/chat/completions"
        }
      : null
  };

  if (preferred && configs[preferred]) return configs[preferred];
  return configs.gemini || configs.groq || configs.openrouter || null;
}

function estimateCostUsd(model, inputTokens, outputTokens) {
  const price = MODEL_PRICING_PER_1M[model] || { input: 0.3, output: 1.0 };
  const cost =
    (Number(inputTokens || 0) / 1_000_000) * price.input +
    (Number(outputTokens || 0) / 1_000_000) * price.output;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

/**
 * Execute a single chat completion round with OpenAI-compatible tool calling.
 * Note: Gemini exposes a first-class OpenAI-compatible endpoint at /v1beta/openai/chat/completions.
 */
async function callLlmWithTools({ messages, tools, temperature = 0.2, maxTokens = 1024 }) {
  const config = detectProviderConfig();
  if (!config) {
    const err = new Error(
      "No LLM API key configured. Set GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY in backend/.env."
    );
    err.code = "LLM_NOT_CONFIGURED";
    throw err;
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`
  };
  if (config.provider === "openrouter") {
    headers["HTTP-Referer"] = process.env.PUBLIC_URL || "http://localhost:5000";
    headers["X-Title"] = "Twiggy Genie";
  }

  const body = {
    model: config.model,
    messages,
    temperature,
    max_tokens: maxTokens
  };
  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters
      }
    }));
    body.tool_choice = "auto";
  }

  const maxRetries = 3;
  let response;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    response = await fetch(config.baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });

    if (response.ok) break;

    if ((response.status === 429 || response.status === 503) && attempt < maxRetries) {
      const errBody = await response.text().catch(() => "");
      const retryMatch = errBody.match(/retry in\s+([\d.]+)s/i);
      const waitMs = retryMatch
        ? Math.min(Math.ceil(Number(retryMatch[1]) * 1000) + 500, 45000)
        : (attempt + 1) * 10000;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }

    const text = await response.text().catch(() => "");
    const err = new Error(
      `LLM provider '${config.provider}' returned HTTP ${response.status}: ${text.slice(0, 300)}`
    );
    err.code = "LLM_API_ERROR";
    err.status = response.status;
    throw err;
  }

  const json = await response.json();
  const choice = json.choices?.[0];
  const message = choice?.message || {};
  const toolCalls = (message.tool_calls || []).map((tc, idx) => {
    let parsedArgs = {};
    try {
      parsedArgs =
        typeof tc.function?.arguments === "string"
          ? JSON.parse(tc.function.arguments || "{}")
          : tc.function?.arguments || {};
    } catch {
      parsedArgs = {};
    }
    return {
      id: tc.id || `call_${Date.now()}_${idx}`,
      name: tc.function?.name,
      args: parsedArgs
    };
  });

  const inputTokens = json.usage?.prompt_tokens || 0;
  const outputTokens = json.usage?.completion_tokens || 0;

  return {
    provider: config.provider,
    model: config.model,
    text: typeof message.content === "string" ? message.content : "",
    toolCalls,
    // Preserve provider-specific fields (e.g., Gemini thought_signature in extra_content)
    // so multi-turn tool calling round-trips cleanly.
    rawAssistantMessage: message,
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      costUsd: estimateCostUsd(config.model, inputTokens, outputTokens)
    }
  };
}

function getProviderStatus() {
  const active = detectProviderConfig();
  return {
    configured: Boolean(active),
    provider: active?.provider || null,
    model: active?.model || null,
    available: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      groq: Boolean(process.env.GROQ_API_KEY),
      openrouter: Boolean(process.env.OPENROUTER_API_KEY)
    }
  };
}

module.exports = {
  detectProviderConfig,
  estimateCostUsd,
  callLlmWithTools,
  getProviderStatus
};
