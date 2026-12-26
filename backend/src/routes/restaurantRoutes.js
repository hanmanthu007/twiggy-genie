const express = require("express");
const protect = require("../middleware/authMiddleware");
const commerce = require("../services/commerceService");
const { CITY_CENTERS } = require("../config/constants");

const router = express.Router();

// Public list of supported cities & cuisines for onboarding/filters
router.get("/cities", (req, res) => {
  res.json({
    success: true,
    cities: Object.values(CITY_CENTERS).map((c) => c.name),
    cuisines: [
      "Biryani",
      "Chinese",
      "Desserts",
      "Healthy",
      "North Indian",
      "Seafood",
      "South Indian",
      "Street Food"
    ]
  });
});

// Search restaurants using authenticated user's city, diet, allergens, and query filters
router.get("/search", protect, async (req, res) => {
  try {
    const q = req.query || {};
    const result = await commerce.searchRestaurants(req.user, {
      cuisine: q.cuisine,
      query: q.q || q.query,
      city: q.city,
      max_price: q.maxPrice !== undefined ? Number(q.maxPrice) : q.max_price !== undefined ? Number(q.max_price) : undefined,
      max_eta_minutes:
        q.maxEta !== undefined
          ? Number(q.maxEta)
          : q.max_eta_minutes !== undefined
            ? Number(q.max_eta_minutes)
            : undefined,
      min_rating:
        q.minRating !== undefined
          ? Number(q.minRating)
          : q.min_rating !== undefined
            ? Number(q.min_rating)
            : undefined,
      min_spice:
        q.minSpice !== undefined
          ? Number(q.minSpice)
          : q.min_spice !== undefined
            ? Number(q.min_spice)
            : undefined,
      max_spice:
        q.maxSpice !== undefined
          ? Number(q.maxSpice)
          : q.max_spice !== undefined
            ? Number(q.max_spice)
            : undefined,
      veg_only: q.vegOnly === "true" || q.veg_only === "true",
      jain_only: q.jainOnly === "true" || q.jain_only === "true",
      open_only: q.openOnly !== undefined ? q.openOnly !== "false" : q.includeClosed !== "true",
      respect_profile: q.respectProfile !== "false",
      limit: q.limit ? Number(q.limit) : 25
    });

    res.json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "SEARCH_FAILED",
      message: error.message || "Restaurant search failed"
    });
  }
});

// Dish-level search across open city restaurants
router.get("/dishes/search", protect, async (req, res) => {
  try {
    const q = req.query || {};
    const result = await commerce.searchDishes(req.user, {
      query: q.q || q.query,
      cuisine: q.cuisine,
      city: q.city,
      max_price: q.maxPrice !== undefined ? Number(q.maxPrice) : undefined,
      max_eta_minutes: q.maxEta !== undefined ? Number(q.maxEta) : undefined,
      min_spice: q.minSpice !== undefined ? Number(q.minSpice) : undefined,
      max_spice: q.maxSpice !== undefined ? Number(q.maxSpice) : undefined,
      only_safe: q.onlySafe !== "false",
      limit: q.limit ? Number(q.limit) : 30
    });
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Dish search failed"
    });
  }
});

// Get restaurant menu
router.get("/:restaurantId/menu", protect, async (req, res) => {
  try {
    const q = req.query || {};
    const result = await commerce.getMenu(req.user, {
      restaurant_id: req.params.restaurantId,
      query: q.q || q.query,
      max_price: q.maxPrice !== undefined ? Number(q.maxPrice) : undefined,
      max_eta_minutes: q.maxEta !== undefined ? Number(q.maxEta) : undefined,
      min_spice: q.minSpice !== undefined ? Number(q.minSpice) : undefined,
      max_spice: q.maxSpice !== undefined ? Number(q.maxSpice) : undefined,
      only_safe: q.onlySafe === "true"
    });

    res.json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "MENU_FAILED",
      message: error.message || "Could not retrieve menu"
    });
  }
});

module.exports = router;
