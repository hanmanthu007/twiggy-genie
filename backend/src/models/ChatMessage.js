const mongoose = require("mongoose");

const toolTraceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    args: { type: mongoose.Schema.Types.Mixed, default: {} },
    result_summary: { type: String, default: "" },
    ok: { type: Boolean, default: true },
    blocked_by_guardrail: { type: Boolean, default: false },
    duration_ms: { type: Number, default: 0 }
  },
  { _id: false }
);

const chatMessageSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true
    },
    content: {
      type: String,
      default: ""
    },
    tool_calls: {
      type: [toolTraceSchema],
      default: []
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
