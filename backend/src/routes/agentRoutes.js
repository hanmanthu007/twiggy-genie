const express = require("express");
const protect = require("../middleware/authMiddleware");
const ChatMessage = require("../models/ChatMessage");
const commerce = require("../services/commerceService");
const { runGenieTurn } = require("../services/genieAgent");
const { getProviderStatus } = require("../services/llmProvider");

const router = express.Router();

// Check configured LLM provider status
router.get("/status", (req, res) => {
  res.json({
    success: true,
    llm: getProviderStatus(),
    time_of_day: commerce.getTimeOfDayContext()
  });
});

// Personalized greeting + time-of-day + preference memory chips (G2 + bonus)
router.get("/suggestions", protect, async (req, res) => {
  try {
    const prefs = await commerce.getPreferenceSummary(req.user);
    const timeCtx = commerce.getTimeOfDayContext();
    const prompts = [...timeCtx.prompts];

    if (prefs.favorite_restaurants[0]) {
      prompts.unshift(
        `Order my usual from ${prefs.favorite_restaurants[0].name}`
      );
    }
    if (req.user.diet === "jain") {
      prompts.push("Light Jain meal under ₹300");
    }

    res.json({
      success: true,
      time_of_day: timeCtx,
      preferences: prefs,
      prompts: prompts.slice(0, 5)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load suggestions" });
  }
});

// Get persisted conversation history for current user
router.get("/history", protect, async (req, res) => {
  try {
    const messages = await ChatMessage.find({ user_id: req.user._id })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();
    res.json({
      success: true,
      messages: messages.map((m) => ({
        id: m._id.toString(),
        role: m.role,
        content: m.content,
        tool_calls: m.tool_calls || [],
        meta: m.meta || {},
        created_at: m.createdAt
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load chat history" });
  }
});

// Clear conversation history (start fresh multi-turn session)
router.delete("/history", protect, async (req, res) => {
  try {
    await ChatMessage.deleteMany({ user_id: req.user._id });
    res.json({ success: true, message: "Conversation cleared" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not clear chat history" });
  }
});

/**
 * POST /api/agent/chat
 * Streams SSE events (G1): status, tool_start, tool_result, token, cart_update, preview, order_placed, done, error.
 * Also supports JSON mode if client sends Accept: application/json or ?stream=false (used by evals).
 */
router.post("/chat", protect, async (req, res) => {
  const userMessage = String(req.body?.message || "").trim();
  if (!userMessage) {
    return res.status(400).json({ success: false, message: "Message cannot be empty" });
  }

  const wantsStream =
    req.query.stream !== "false" &&
    req.headers.accept !== "application/json";

  // Load recent history before persisting the current user message
  const historyDocs = await ChatMessage.find({ user_id: req.user._id })
    .sort({ createdAt: -1 })
    .limit(12)
    .lean();
  const history = historyDocs.reverse().map((m) => ({ role: m.role, content: m.content }));

  await ChatMessage.create({
    user_id: req.user._id,
    role: "user",
    content: userMessage
  });

  if (!wantsStream) {
    try {
      const result = await runGenieTurn({
        user: req.user,
        message: userMessage,
        history
      });
      await ChatMessage.create({
        user_id: req.user._id,
        role: "assistant",
        content: result.reply,
        tool_calls: result.tool_calls,
        meta: result.meta
      });
      return res.json({ success: true, ...result });
    } catch (error) {
      return res.status(error.code === "LLM_NOT_CONFIGURED" ? 503 : 500).json({
        success: false,
        code: error.code || "AGENT_ERROR",
        message: error.message
      });
    }
  }

  // SSE streaming mode
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const emit = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runGenieTurn({
      user: req.user,
      message: userMessage,
      history,
      onEvent: emit
    });

    const saved = await ChatMessage.create({
      user_id: req.user._id,
      role: "assistant",
      content: result.reply,
      tool_calls: result.tool_calls,
      meta: result.meta
    });

    emit("done", {
      id: saved._id.toString(),
      reply: result.reply,
      tool_calls: result.tool_calls,
      cart: result.cart,
      preview: result.preview,
      placed_order: result.placed_order,
      meta: result.meta
    });
  } catch (error) {
    console.error("Genie agent error:", error.message);
    emit("error", {
      code: error.code || "AGENT_ERROR",
      message: error.message || "Something went wrong while calling Genie."
    });
  } finally {
    res.end();
  }
});

module.exports = router;
