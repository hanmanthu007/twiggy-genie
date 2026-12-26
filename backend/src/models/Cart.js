const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema(
  {
    dish_id: { type: String, required: true },
    restaurant_id: { type: String, required: true },
    restaurant_name: { type: String, default: "" },
    name: { type: String, default: "" },
    veg_type: { type: String, default: "veg" },
    jain_friendly: { type: Boolean, default: false },
    spice_level: { type: Number, default: 1 },
    allergens: { type: [String], default: [] },
    prep_minutes: { type: Number, default: 18 },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true }
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },
    items: { type: [cartItemSchema], default: [] },
    updatedAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

module.exports = mongoose.model("Cart", cartSchema);
