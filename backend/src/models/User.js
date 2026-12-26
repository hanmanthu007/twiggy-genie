const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      default: "Twiggy User",
      trim: true
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      select: false
    },
    address: {
      type: String,
      default: ""
    },
    lat: {
      type: Number
    },
    lng: {
      type: Number
    },
    diet: {
      type: String,
      enum: ["veg", "jain", "eggetarian", "nonveg"],
      default: "veg"
    },
    allergens: {
      type: [String],
      default: []
    },
    city: {
      type: String,
      required: true,
      trim: true
    },
    budget: {
      type: Number,
      default: 500,
      min: 1
    },
    is_eval: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

userSchema.methods.toSafeProfile = function () {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email || null,
    address: this.address || "",
    lat: this.lat,
    lng: this.lng,
    diet: this.diet,
    allergens: this.allergens || [],
    city: this.city,
    budget: this.budget,
    is_eval: Boolean(this.is_eval)
  };
};

module.exports = mongoose.model("User", userSchema);
