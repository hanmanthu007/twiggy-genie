const TOKEN_KEY = "twiggy_genie_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function authHeaders(extra = {}) {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra
  };
}

export async function apiRequest(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: authHeaders(options.headers || {})
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    err.details = data?.details;
    throw err;
  }
  return data;
}

/**
 * Stream Genie agent chat over SSE (POST /api/agent/chat).
 */
export async function streamGenieChat(message, handlers = {}) {
  const res = await fetch("/api/agent/chat", {
    method: "POST",
    headers: authHeaders({ Accept: "text/event-stream" }),
    body: JSON.stringify({ message })
  });

  if (!res.ok || !res.body) {
    let errText = `Chat request failed (${res.status})`;
    try {
      const json = await res.json();
      errText = json.message || errText;
    } catch {
      // ignore parse error
    }
    throw new Error(errText);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const lines = part.split("\n");
      let eventName = "message";
      let dataLine = "";
      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLine += line.slice(5).trim();
        }
      }
      if (!dataLine) continue;
      let payload = null;
      try {
        payload = JSON.parse(dataLine);
      } catch {
        continue;
      }
      if (handlers[eventName]) {
        handlers[eventName](payload);
      }
    }
  }
}

export function subscribeOrderStream(onOrderUpdate) {
  const token = getToken();
  if (!token) return () => {};
  const source = new EventSource(`/api/orders/stream/live?token=${encodeURIComponent(token)}`);
  source.addEventListener("order_update", (e) => {
    try {
      const data = JSON.parse(e.data);
      onOrderUpdate(data);
    } catch {
      // ignore malformed event
    }
  });
  return () => source.close();
}
