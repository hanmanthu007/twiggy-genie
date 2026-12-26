const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { ALLOWED_DIETS } = require("../config/constants");
const { getCityDefaults } = require("../utils/geo");
const { normalizeAllergenList, normalizeDiet } = require("../utils/guardrails");

const router = express.Router();

/**
 * Required evaluation contract:
 * POST /api/eval/token
 * Body: {"diet": "veg" | "jain" | "eggetarian" | "nonveg", "allergens": [...], "city": "...", "budget": 500}
 * Creates a fresh isolated user and returns {"token": "..."} usable as the MCP Bearer token.
 */
router.post("/token", async (req, res) => {
  try {
    const body = req.body || {};
    const diet = normalizeDiet(body.diet || "veg");
    const allergensRaw = body.allergens === undefined ? [] : body.allergens;
    const cityRaw = body.city || "Bengaluru";
    const budgetRaw = body.budget === undefined ? 500 : Number(body.budget);

    if (!ALLOWED_DIETS.includes(diet)) {
      return res.status(400).json({
        error: `Invalid diet. Allowed: ${ALLOWED_DIETS.join(", ")}`
      });
    }

    if (
      !Array.isArray(allergensRaw) ||
      !allergensRaw.every((item) => typeof item === "string")
    ) {
      return res.status(400).json({ error: "Invalid allergens list" });
    }

    if (typeof cityRaw !== "string" || !cityRaw.trim()) {
      return res.status(400).json({ error: "Invalid city" });
    }

    if (!Number.isFinite(budgetRaw) || budgetRaw <= 0) {
      return res.status(400).json({ error: "Invalid budget" });
    }

    const cityDefaults = getCityDefaults(cityRaw);
    const allergens = normalizeAllergenList(allergensRaw);

    const user = await User.create({
      name: "Evaluation User",
      diet,
      allergens,
      city: cityDefaults.name,
      address: String(body.address || cityDefaults.defaultAddress).trim(),
      lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : cityDefaults.lat,
      lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : cityDefaults.lng,
      budget: budgetRaw,
      is_eval: true
    });

    const token = jwt.sign(
      { userId: user._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(201).json({
      token,
      user: user.toSafeProfile()
    });
  } catch (error) {
    console.error("Evaluation token error:", error);
    return res.status(500).json({
      error: "Could not create evaluation user"
    });
  }
});

module.exports = router;
