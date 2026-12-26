const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const protect = require("../middleware/authMiddleware");
const { ALLOWED_DIETS } = require("../config/constants");
const { getCityDefaults } = require("../utils/geo");
const { normalizeAllergenList, normalizeDiet } = require("../utils/guardrails");

const router = express.Router();

function signToken(user) {
  return jwt.sign({ userId: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: "14d"
  });
}

// Sign up
router.post("/signup", async (req, res) => {
  try {
    const {
      name = "Twiggy User",
      email,
      password,
      address,
      city = "Bengaluru",
      diet = "veg",
      allergens = [],
      budget = 500
    } = req.body || {};

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ success: false, message: "Valid email is required" });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists"
      });
    }

    const cleanDiet = normalizeDiet(diet);
    if (!ALLOWED_DIETS.includes(cleanDiet)) {
      return res.status(400).json({
        success: false,
        message: `Diet must be one of: ${ALLOWED_DIETS.join(", ")}`
      });
    }

    const cityDefaults = getCityDefaults(city);
    const numericBudget = Number(budget);
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: String(name || "Twiggy User").trim(),
      email: normalizedEmail,
      password: hashedPassword,
      address: String(address || cityDefaults.defaultAddress).trim(),
      city: cityDefaults.name,
      lat: cityDefaults.lat,
      lng: cityDefaults.lng,
      diet: cleanDiet,
      allergens: normalizeAllergenList(allergens),
      budget: Number.isFinite(numericBudget) && numericBudget > 0 ? numericBudget : 500
    });

    const token = signToken(user);
    return res.status(201).json({
      success: true,
      token,
      user: user.toSafeProfile()
    });
  } catch (error) {
    console.error("Signup error:", error.message);
    return res.status(500).json({ success: false, message: "Signup failed" });
  }
});

// Log in
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const user = await User.findOne({ email: String(email).trim().toLowerCase() }).select(
      "+password"
    );
    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const ok = await bcrypt.compare(String(password), user.password);
    if (!ok) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const token = signToken(user);
    return res.json({
      success: true,
      token,
      user: user.toSafeProfile()
    });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({ success: false, message: "Login failed" });
  }
});

// Get current user profile
router.get("/me", protect, (req, res) => {
  res.json({
    success: true,
    user: req.user.toSafeProfile()
  });
});

// Update profile (address, diet, allergens, city, budget)
router.patch("/me", protect, async (req, res) => {
  try {
    const updates = req.body || {};
    const user = req.user;

    if (updates.name !== undefined) {
      user.name = String(updates.name).trim() || user.name;
    }
    if (updates.address !== undefined) {
      user.address = String(updates.address).trim();
    }
    if (updates.city !== undefined) {
      const cityDefaults = getCityDefaults(updates.city);
      user.city = cityDefaults.name;
      if (updates.lat === undefined) user.lat = cityDefaults.lat;
      if (updates.lng === undefined) user.lng = cityDefaults.lng;
      if (updates.address === undefined && !user.address) {
        user.address = cityDefaults.defaultAddress;
      }
    }
    if (Number.isFinite(Number(updates.lat))) user.lat = Number(updates.lat);
    if (Number.isFinite(Number(updates.lng))) user.lng = Number(updates.lng);

    if (updates.diet !== undefined) {
      const cleanDiet = normalizeDiet(updates.diet);
      if (!ALLOWED_DIETS.includes(cleanDiet)) {
        return res.status(400).json({
          success: false,
          message: `Diet must be one of: ${ALLOWED_DIETS.join(", ")}`
        });
      }
      user.diet = cleanDiet;
    }

    if (updates.allergens !== undefined) {
      if (!Array.isArray(updates.allergens)) {
        return res.status(400).json({
          success: false,
          message: "allergens must be an array of strings"
        });
      }
      user.allergens = normalizeAllergenList(updates.allergens);
    }

    if (updates.budget !== undefined) {
      const numericBudget = Number(updates.budget);
      if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
        return res.status(400).json({
          success: false,
          message: "budget must be a positive number"
        });
      }
      user.budget = numericBudget;
    }

    await user.save();
    return res.json({
      success: true,
      user: user.toSafeProfile()
    });
  } catch (error) {
    console.error("Profile update error:", error.message);
    return res.status(500).json({ success: false, message: "Could not update profile" });
  }
});

module.exports = router;
