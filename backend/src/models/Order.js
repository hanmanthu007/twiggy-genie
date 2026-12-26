const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    dish_id: { type: String, required: true },
    restaurant_id: { type: String, required: true },
    name: { type: String, required: true },
    veg_type: { type: String, default: "veg" },
    jain_friendly: { type: Boolean, default: false },
    allergens: { type: [String], default: [] },
    spice_level: { type: Number, default: 1 },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true }
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    label: { type: String, default: "" },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    items: {
      type: [orderItemSchema],
      required: true
    },
    restaurant_id: { type: String, required: true },
    restaurant_name: { type: String, default: "" },
    subtotal: { type: Number, required: true },
    delivery_fee: { type: Number, default: 0 },
    total: { type: Number, required: true },
    distance_km: { type: Number, default: 0 },
    prep_minutes: { type: Number, default: 18 },
    travel_minutes: { type: Number, default: 10 },
    delivery_eta_minutes: { type: Number, required: true },
    confirmation_id: { type: String, unique: true, sparse: true },
    confirmation_expires_at: { type: Date },
    confirmation_used: { type: Boolean, default: false },
    cart_hash: { type: String, default: "" },
    requires_high_value_confirm: { type: Boolean, default: false },
    high_value_confirmed: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        "PENDING_CONFIRMATION",
        "PLACED",
        "ACCEPTED",
        "PREPARING",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED"
      ],
      default: "PENDING_CONFIRMATION",
      index: true
    },
    status_history: {
      type: [statusHistorySchema],
      default: []
    },
    delivery_address: { type: String, default: "" },
    placed_at: Date,
    cancelled_at: Date
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
