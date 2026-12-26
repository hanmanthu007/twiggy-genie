const express = require("express");
const protect = require("../middleware/authMiddleware");
const commerce = require("../services/commerceService");

const router = express.Router();

// View cart
router.get("/", protect, async (req, res) => {
  try {
    const view = await commerce.viewCart(req.user);
    res.json({ success: true, ...view });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "CART_ERROR",
      message: error.message || "Unable to retrieve cart"
    });
  }
});

// Add dish to cart
router.post("/add", protect, async (req, res) => {
  try {
    const { dish_id, quantity = 1, replace_cart = false } = req.body || {};
    const result = await commerce.addToCart(req.user, {
      dish_id,
      quantity,
      replace_cart
    });
    res.json({
      success: true,
      message: `${result.added.name} added to cart`,
      added: result.added,
      ...result.cart
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "ADD_TO_CART_FAILED",
      message: error.message || "Unable to add dish to cart",
      details: error.details
    });
  }
});

// Update item quantity (0 removes item)
router.patch("/:dishId", protect, async (req, res) => {
  try {
    const { quantity } = req.body || {};
    const view = await commerce.updateCartItemQuantity(
      req.user,
      req.params.dishId,
      quantity
    );
    res.json({ success: true, message: "Cart updated", ...view });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "UPDATE_CART_FAILED",
      message: error.message || "Unable to update cart"
    });
  }
});

// Remove a single dish
router.delete("/:dishId", protect, async (req, res) => {
  try {
    const view = await commerce.removeFromCart(req.user, req.params.dishId);
    res.json({ success: true, message: "Item removed from cart", ...view });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "REMOVE_ITEM_FAILED",
      message: error.message || "Unable to remove item"
    });
  }
});

// Clear entire cart
router.delete("/", protect, async (req, res) => {
  try {
    const view = await commerce.clearCart(req.user);
    res.json({ success: true, message: "Cart cleared", ...view });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to clear cart"
    });
  }
});

module.exports = router;
