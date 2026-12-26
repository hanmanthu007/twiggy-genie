import { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FastForward
} from "lucide-react";
import { apiRequest, streamGenieChat } from "../api";

function ToolTraceChip({ tool }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`tool-chip ${tool.blocked_by_guardrail || !tool.ok ? "blocked" : ""}`}>
      <button type="button" className="tool-chip-head" onClick={() => setOpen((o) => !o)}>
        {tool.blocked_by_guardrail || !tool.ok ? (
          <ShieldAlert size={14} color="var(--nonveg)" style={{ flexShrink: 0 }} />
        ) : (
          <ShieldCheck size={14} color="var(--shield)" style={{ flexShrink: 0 }} />
        )}
        <span className="tool-name">{tool.name}</span>
        <span className="tool-summary">{tool.result_summary || "Running..."}</span>
        {tool.duration_ms !== undefined && (
          <span className="tool-ms">{tool.duration_ms}ms</span>
        )}
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {open && (
        <div className="tool-args">
          <strong>Args:</strong> {JSON.stringify(tool.args || {}, null, 2)}
          {"\n"}
          <strong>Result:</strong> {tool.result_summary || ""}
        </div>
      )}
    </div>
  );
}

export default function GenieChat({
  user,
  messages,
  onMessagesChange,
  suggestions,
  llmStatus,
  onCartChange,
  onPreviewChange,
  onOrderPlaced
}) {
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [error, setError] = useState("");
  const [highValueAckId, setHighValueAckId] = useState(null);
  const [placingId, setPlacingId] = useState(null);

  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streaming, statusText]);

  const speak = (text) => {
    if (!voiceOut || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[*_#`]/g, "").slice(0, 320);
    const utt = new SpeechSynthesisUtterance(cleaned);
    utt.lang = "en-IN";
    window.speechSynthesis.speak(utt);
  };

  const toggleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice input is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    setError("");
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleSend = async (rawText) => {
    const text = String(rawText ?? input).trim();
    if (!text || streaming) return;
    setInput("");
    setError("");
    setStreaming(true);
    setStatusText("Thinking...");

    const userMsg = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
      tool_calls: []
    };
    const tempAssistantId = `a_${Date.now()}`;
    const assistantMsg = {
      id: tempAssistantId,
      role: "assistant",
      content: "",
      tool_calls: [],
      meta: {}
    };

    onMessagesChange((prev) => [...prev, userMsg, assistantMsg]);

    let collectedReply = "";
    const collectedTools = [];

    try {
      await streamGenieChat(text, {
        status: (data) => setStatusText(data.message || "Working..."),
        tool_start: (data) => {
          setStatusText(`Calling ${data.name}...`);
          collectedTools.push({
            id: data.id,
            name: data.name,
            args: data.args,
            result_summary: "Running...",
            ok: true
          });
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, tool_calls: [...collectedTools] } : m
            )
          );
        },
        tool_result: (data) => {
          const idx = collectedTools.findIndex((t) => t.id === data.id);
          if (idx >= 0) collectedTools[idx] = data;
          else collectedTools.push(data);
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, tool_calls: [...collectedTools] } : m
            )
          );
        },
        preview: (data) => {
          onPreviewChange(data);
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, meta: { ...m.meta, preview: data } } : m
            )
          );
        },
        order_placed: (data) => {
          onOrderPlaced(data);
          onPreviewChange(null);
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, meta: { ...m.meta, placed_order: data } } : m
            )
          );
        },
        cart_update: (data) => onCartChange(data),
        token: (data) => {
          collectedReply += data.text || "";
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, content: collectedReply } : m
            )
          );
        },
        done: (data) => {
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    id: data.id || m.id,
                    content: data.reply || collectedReply,
                    tool_calls: data.tool_calls || collectedTools,
                    meta: data.meta || m.meta
                  }
                : m
            )
          );
          if (data.cart) onCartChange(data.cart);
          speak(data.reply || collectedReply);
        },
        error: (data) => {
          setError(data.message || "Genie encountered an error.");
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId && !m.content
                ? { ...m, content: `⚠️ ${data.message}` }
                : m
            )
          );
        }
      });
    } catch (err) {
      setError(err.message);
      onMessagesChange((prev) =>
        prev.map((m) =>
          m.id === tempAssistantId && !m.content ? { ...m, content: `⚠️ ${err.message}` } : m
        )
      );
    } finally {
      setStreaming(false);
      setStatusText("");
    }
  };

  const handleQuickConfirm = async (preview) => {
    setError("");
    setPlacingId(preview.confirmation_id);
    try {
      const order = await apiRequest("/api/orders/place", {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          confirm_high_value: preview.requires_high_value_confirm
            ? highValueAckId === preview.confirmation_id
            : false
        })
      });
      onPreviewChange(null);
      onOrderPlaced(order);
    } catch (err) {
      setError(err.message);
    } finally {
      setPlacingId(null);
    }
  };

  const handleAdvanceOrder = async (orderId) => {
    try {
      await apiRequest(`/api/orders/${orderId}/advance`, { method: "POST" });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResetChat = async () => {
    await apiRequest("/api/agent/history", { method: "DELETE" });
    onMessagesChange([]);
    setError("");
  };

  const starterPrompts = suggestions?.prompts || [
    "Something spicy under ₹300 arriving in 30 mins",
    "Order something light and healthy",
    "Kuch chatpata veg snack batao under ₹250",
    "Show me open high-rated restaurants near me"
  ];

  return (
    <div className="chat-wrap">
      <div className="chat-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="pill pill-brand">
            <Sparkles size={12} /> Genie Agent · {suggestions?.time_of_day?.meal_slot || "Ready"}
          </span>
          {llmStatus && (
            <span className={`pill ${llmStatus.configured ? "pill-shield" : "pill-jain"}`}>
              {llmStatus.configured
                ? `${llmStatus.provider} · ${llmStatus.model}`
                : "LLM Key Needed in .env"}
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: "6px 10px", fontSize: 12 }}
            onClick={() => setVoiceOut((v) => !v)}
            title="Read Genie replies aloud"
          >
            {voiceOut ? <Volume2 size={14} color="var(--brand)" /> : <VolumeX size={14} />}
            {voiceOut ? "Voice On" : "Voice Off"}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "6px 10px", fontSize: 12 }}
              onClick={handleResetChat}
            >
              <RotateCcw size={13} /> New Chat
            </button>
          )}
        </div>
      </div>

      <div className="chat-scroll" ref={scrollRef}>
        {!llmStatus?.configured && (
          <div className="alert alert-warn" style={{ maxWidth: 820, width: "100%", margin: "0 auto" }}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              Add <code>GEMINI_API_KEY</code> (or <code>GROQ_API_KEY</code> /{" "}
              <code>OPENROUTER_API_KEY</code>) to <code>backend/.env</code> and restart to chat
              with Genie. Explore Menu, Cart, Orders, and <code>/mcp</code> work right now!
            </span>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="chat-empty">
            <div className="genie-avatar-lg">
              <Sparkles size={28} />
            </div>
            <h2>
              {suggestions?.time_of_day?.greeting || `Hey ${user.name?.split(" ")[0] || "there"}!`}
            </h2>
            <p>
              Filtering safely for <strong>{user.city}</strong> · <strong>{user.diet}</strong>
              {user.allergens?.length > 0
                ? ` · blocking ${user.allergens.join(", ")}`
                : ""}{" "}
              · English, Hinglish &amp; Voice supported.
            </p>
            <div className="prompt-grid">
              {starterPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="prompt-card"
                  onClick={() => handleSend(p)}
                  disabled={streaming}
                >
                  <span>{p}</span>
                  <ArrowUpRight size={15} color="var(--brand)" style={{ flexShrink: 0 }} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            // G3 live order status pushed right into chat
            if (msg.role === "order_event") {
              const ev = msg.event;
              const isDone = ev.status === "DELIVERED";
              const isCancelled = ev.status === "CANCELLED";
              return (
                <div key={msg.id} className="msg-row">
                  <div className="msg-avatar" style={{ background: isDone ? "var(--veg)" : isCancelled ? "var(--nonveg)" : "var(--shield)" }}>
                    <Clock size={16} />
                  </div>
                  <div className="msg-body" style={{ width: "100%" }}>
                    <div className="inline-card" style={{ borderColor: isDone ? "#b7e4c7" : isCancelled ? "#f4b7b7" : "#b8e4de" }}>
                      <div className="inline-card-head" style={{ marginBottom: 6 }}>
                        <strong style={{ fontSize: 13.5 }}>
                          Live Order Update · {ev.restaurant_name}
                        </strong>
                        <span className={`pill ${isDone ? "pill-veg" : isCancelled ? "pill-nonveg" : "pill-shield"}`}>
                          {ev.status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 8 }}>
                        {ev.status_label} · Order #{ev.order_id.slice(-8)} · ₹{ev.total}
                      </div>
                      {!isCancelled && (
                        <div style={{ height: 6, borderRadius: 999, background: "var(--surface-muted)", overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${ev.progress_percent}%`,
                              height: "100%",
                              background: isDone ? "var(--veg)" : "var(--brand)",
                              transition: "width 0.4s ease"
                            }}
                          />
                        </div>
                      )}
                      {!isDone && !isCancelled && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ marginTop: 10, padding: "5px 10px", fontSize: 12 }}
                          onClick={() => handleAdvanceOrder(ev.order_id)}
                        >
                          <FastForward size={13} /> Advance Stage (Demo)
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            if (msg.role === "user") {
              return (
                <div key={msg.id} className="msg-row user">
                  <div className="msg-body" style={{ alignItems: "flex-end" }}>
                    <div className="msg-bubble">{msg.content}</div>
                  </div>
                </div>
              );
            }

            const preview = msg.meta?.preview;
            return (
              <div key={msg.id} className="msg-row assistant">
                <div className="msg-avatar">
                  <Sparkles size={16} />
                </div>
                <div className="msg-body">
                  {msg.tool_calls && msg.tool_calls.length > 0 && (
                    <div className="tool-trace-list">
                      {msg.tool_calls.map((t, i) => (
                        <ToolTraceChip key={`${msg.id}_t_${i}`} tool={t} />
                      ))}
                    </div>
                  )}

                  {msg.content && <div className="msg-bubble">{msg.content}</div>}

                  {preview && (
                    <div className={`inline-card ${preview.requires_high_value_confirm ? "high-value" : ""}`}>
                      <div className="inline-card-head">
                        <strong style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}>
                          <CheckCircle2 size={15} color="var(--brand)" />
                          Order Preview · {preview.restaurant_name}
                        </strong>
                        <span className="confirm-id">{preview.confirmation_id}</span>
                      </div>
                      <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 8 }}>
                        {(preview.items || []).map((it) => `${it.quantity}× ${it.name}`).join(", ")} ·{" "}
                        <strong style={{ color: "var(--text)" }}>₹{preview.total}</strong> · ETA{" "}
                        {preview.delivery_eta_minutes} min
                      </div>
                      {preview.requires_high_value_confirm && (
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                            fontSize: 12.5,
                            fontWeight: 700,
                            color: "var(--jain)",
                            marginBottom: 10,
                            cursor: "pointer"
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={highValueAckId === preview.confirmation_id}
                            onChange={(e) =>
                              setHighValueAckId(e.target.checked ? preview.confirmation_id : null)
                            }
                          />
                          <span>
                            I confirm placing this high-value order of ₹{preview.total} (&gt;₹2,000)
                          </span>
                        </label>
                      )}
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: "8px 14px", fontSize: 13 }}
                        disabled={
                          placingId === preview.confirmation_id ||
                          (preview.requires_high_value_confirm &&
                            highValueAckId !== preview.confirmation_id)
                        }
                        onClick={() => handleQuickConfirm(preview)}
                      >
                        {placingId === preview.confirmation_id
                          ? "Placing..."
                          : `Confirm & Place Order · ₹${preview.total}`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {streaming && (
          <div style={{ maxWidth: 820, width: "100%", margin: "0 auto", fontSize: 12.5, color: "var(--text-muted)", paddingLeft: 46 }}>
            ✨ {statusText || "Genie is working..."}
          </div>
        )}
      </div>

      <div className="composer-bar">
        {error && (
          <div className="alert alert-error" style={{ maxWidth: 820, margin: "0 auto 10px" }}>
            {error}
          </div>
        )}
        <form
          className="composer-inner"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <input
            className="composer-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie in English or Hinglish... e.g. 'spicy veg under ₹300 in 30 mins'"
            disabled={streaming}
          />
          <button
            type="button"
            className={`icon-btn ${listening ? "recording" : ""}`}
            onClick={toggleVoiceInput}
            title="Voice order (Speech-to-Text)"
          >
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
          <button
            type="submit"
            className="send-btn"
            disabled={streaming || !input.trim()}
            title="Send message"
          >
            <Send size={17} />
          </button>
        </form>
      </div>
    </div>
  );
}
