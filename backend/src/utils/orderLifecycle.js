const EventEmitter = require("events");
const {
  ORDER_STAGES,
  STAGE_DELAYS_SECONDS,
  STAGE_LABELS
} = require("../config/constants");

// In-process emitter used to push live order status updates to SSE clients (G3).
const orderEmitter = new EventEmitter();
orderEmitter.setMaxListeners(200);

function emitOrderUpdate(order) {
  if (!order) return;
  const payload = formatOrderEvent(order);
  orderEmitter.emit(`order:${order._id}`, payload);
  orderEmitter.emit(`user:${order.user_id}`, payload);
}

function formatOrderEvent(order) {
  const obj = typeof order.toObject === "function" ? order.toObject() : order;
  const status = String(obj.status || "PLACED").toUpperCase();
  const stageIndex = ORDER_STAGES.indexOf(status);
  return {
    order_id: String(obj._id),
    restaurant_id: obj.restaurant_id,
    restaurant_name: obj.restaurant_name || obj.restaurant_id,
    status,
    status_label: STAGE_LABELS[status] || status,
    stage_index: stageIndex,
    total_stages: ORDER_STAGES.length,
    progress_percent:
      status === "CANCELLED"
        ? 0
        : stageIndex >= 0
          ? Math.round(((stageIndex + 1) / ORDER_STAGES.length) * 100)
          : 0,
    total: obj.total,
    delivery_eta_minutes: obj.delivery_eta_minutes,
    delivery_address: obj.delivery_address,
    status_history: obj.status_history || [],
    placed_at: obj.placed_at,
    updated_at: new Date().toISOString()
  };
}

/**
 * Compute what stage an active order should be in based on elapsed time since placed_at.
 * Makes the lifecycle resilient even after server restarts / free-tier sleeps!
 */
function computeSimulatedStatus(order) {
  const current = String(order.status || "").toUpperCase();
  if (["PENDING_CONFIRMATION", "DELIVERED", "CANCELLED"].includes(current)) {
    return current;
  }
  if (!order.placed_at) return current;

  const elapsedSec = (Date.now() - new Date(order.placed_at).getTime()) / 1000;
  let computed = "PLACED";
  for (const stage of ORDER_STAGES) {
    if (elapsedSec >= STAGE_DELAYS_SECONDS[stage]) {
      computed = stage;
    }
  }

  // Never move backwards if manually fast-forwarded.
  const currentIdx = ORDER_STAGES.indexOf(current);
  const computedIdx = ORDER_STAGES.indexOf(computed);
  return computedIdx > currentIdx ? computed : current;
}

/**
 * Advance an order's persisted status in MongoDB if its simulated timeline moved forward.
 */
async function syncOrderStatus(order) {
  if (!order) return order;
  const current = String(order.status || "").toUpperCase();
  if (["PENDING_CONFIRMATION", "DELIVERED", "CANCELLED"].includes(current)) {
    return order;
  }

  const nextStatus = computeSimulatedStatus(order);
  if (nextStatus !== current) {
    const startIdx = Math.max(0, ORDER_STAGES.indexOf(current));
    const endIdx = ORDER_STAGES.indexOf(nextStatus);
    order.status = nextStatus;
    order.status_history = Array.isArray(order.status_history) ? order.status_history : [];
    for (let i = startIdx + 1; i <= endIdx; i++) {
      const stage = ORDER_STAGES[i];
      if (!order.status_history.some((h) => h.status === stage)) {
        order.status_history.push({
          status: stage,
          label: STAGE_LABELS[stage],
          at: new Date()
        });
      }
    }
    await order.save();
    emitOrderUpdate(order);
  }
  return order;
}

async function advanceOrderOneStage(order) {
  const current = String(order.status || "").toUpperCase();
  if (["DELIVERED", "CANCELLED", "PENDING_CONFIRMATION"].includes(current)) {
    return order;
  }
  const idx = ORDER_STAGES.indexOf(current);
  if (idx < 0 || idx >= ORDER_STAGES.length - 1) return order;

  const nextStatus = ORDER_STAGES[idx + 1];
  order.status = nextStatus;
  order.status_history = Array.isArray(order.status_history) ? order.status_history : [];
  order.status_history.push({
    status: nextStatus,
    label: STAGE_LABELS[nextStatus],
    at: new Date()
  });
  await order.save();
  emitOrderUpdate(order);
  return order;
}

let simulatorTimer = null;

function startOrderSimulator(OrderModel, intervalMs = 4000) {
  if (simulatorTimer) return;
  simulatorTimer = setInterval(async () => {
    try {
      const activeOrders = await OrderModel.find({
        status: { $in: ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"] }
      });
      for (const order of activeOrders) {
        await syncOrderStatus(order);
      }
    } catch (err) {
      // Quietly avoid crashing interval during transient DB reconnects
      console.error("Order simulator tick error:", err.message);
    }
  }, intervalMs);
  if (simulatorTimer.unref) simulatorTimer.unref();
}

module.exports = {
  orderEmitter,
  emitOrderUpdate,
  formatOrderEvent,
  computeSimulatedStatus,
  syncOrderStatus,
  advanceOrderOneStage,
  startOrderSimulator
};
