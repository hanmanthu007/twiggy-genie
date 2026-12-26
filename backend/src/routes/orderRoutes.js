const express = require("express");
const protect = require("../middleware/authMiddleware");
const commerce = require("../services/commerceService");
const Order = require("../models/Order");
const {
  orderEmitter,
  formatOrderEvent,
  syncOrderStatus,
  advanceOrderOneStage
} = require("../utils/orderLifecycle");

const router = express.Router();

// Preview order and generate server-side confirmation_id
router.post("/preview", protect, async (req, res) => {
  try {
    const preview = await commerce.previewOrder(req.user, req.body || {});
    res.json({ success: true, ...preview });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "PREVIEW_FAILED",
      message: error.message || "Could not preview order",
      details: error.details
    });
  }
});

// Place order (strictly requires confirmation_id from preview)
router.post("/place", protect, async (req, res) => {
  try {
    const order = await commerce.placeOrder(req.user, req.body || {});
    res.status(201).json({ success: true, ...order });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "PLACE_ORDER_FAILED",
      message: error.message || "Could not place order",
      details: error.details
    });
  }
});

// G3: Live SSE stream of ALL order status transitions for the authenticated user
router.get("/stream/live", protect, async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const userKey = `user:${req.user._id}`;
  const sendEvent = (eventName, payload) => {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent("connected", { user_id: req.user._id.toString(), ts: new Date().toISOString() });

  const onUpdate = (payload) => {
    sendEvent("order_update", payload);
  };
  orderEmitter.on(userKey, onUpdate);

  const heartbeat = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 20000);

  req.on("close", () => {
    clearInterval(heartbeat);
    orderEmitter.off(userKey, onUpdate);
  });
});

// List user's orders
router.get("/", protect, async (req, res) => {
  try {
    const orders = await commerce.getUserOrders(req.user);
    res.json({ success: true, count: orders.length, orders });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load orders" });
  }
});

// Track a specific order
router.get("/:orderId", protect, async (req, res) => {
  try {
    const order = await commerce.trackOrder(req.user, { order_id: req.params.orderId });
    res.json({ success: true, ...order });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "TRACK_FAILED",
      message: error.message || "Could not track order"
    });
  }
});

// Live SSE stream for a single order
router.get("/:orderId/stream", protect, async (req, res) => {
  let order;
  try {
    order = await Order.findOne({
      _id: req.params.orderId,
      user_id: req.user._id
    });
  } catch {
    return res.status(400).json({ success: false, message: "Invalid order ID" });
  }
  if (!order) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  await syncOrderStatus(order);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (payload) => {
    res.write(`event: order_update\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  send(formatOrderEvent(order));

  const key = `order:${order._id}`;
  orderEmitter.on(key, send);
  const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 20000);

  req.on("close", () => {
    clearInterval(heartbeat);
    orderEmitter.off(key, send);
  });
});

// Cancel order
router.post("/:orderId/cancel", protect, async (req, res) => {
  try {
    const result = await commerce.cancelOrder(req.user, {
      order_id: req.params.orderId,
      reason: req.body?.reason
    });
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "CANCEL_FAILED",
      message: error.message || "Could not cancel order"
    });
  }
});

// Demo helper: fast-forward an order one stage to showcase live SSE updates during walkthroughs
router.post("/:orderId/advance", protect, async (req, res) => {
  try {
    const order = await Order.findOne({
      _id: req.params.orderId,
      user_id: req.user._id
    });
    if (!order || order.status === "PENDING_CONFIRMATION") {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    const updated = await advanceOrderOneStage(order);
    res.json({ success: true, ...formatOrderEvent(updated) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not advance order" });
  }
});

module.exports = router;
