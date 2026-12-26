const mongoose = require("mongoose");

const dishSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  restaurant_id: {
    type: String,
    required: true,
    index: true,
    ref: "Restaurant"
  },
  name: { type: String, required: true },
  veg_type: {
    type: String,
    enum: ["veg", "egg", "nonveg"],
    required: true,
    index: true
  },
  jain_friendly: { type: Boolean, default: false },
  spice_level: Number,
  allergens: { type: [String], default: [] },
  price: { type: Number, required: true },
  prep_minutes: Number,
  rating: Number
}, { versionKey: false });

module.exports = mongoose.model("Dish", dishSchema);
