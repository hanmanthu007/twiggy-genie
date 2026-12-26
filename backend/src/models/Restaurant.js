const mongoose = require("mongoose");

const restaurantSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  city: { type: String, required: true, index: true },
  cuisine: { type: String, required: true, index: true },
  description: { type: String, default: "" },
  lat: Number,
  lng: Number,
  rating: Number,
  open_hours: String,
  is_open: { type: Boolean, default: true, index: true },
  price_band: Number
}, { versionKey: false });

module.exports = mongoose.model("Restaurant", restaurantSchema);
