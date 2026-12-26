import { useState } from "react";
import {
  Package,
  Clock,
  MapPin,
  FastForward,
  XCircle,
  Radio,
  CheckCircle2
} from "lucide-react";
import { apiRequest } from "../api";

const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

const STAGE_TITLES = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered"
};

export default function OrdersView({ orders, onOrdersChanged }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const handleCancel = async (orderId) => {
    setError("");
    setBusyId(orderId);
    try {
      await apiRequest(`/api/orders/${orderId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled by user" })
      });
      await onOrdersChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvance = async (orderId) => {
    setError("");
    setBusyId(orderId);
    try {
      await apiRequest(`/api/orders/${orderId}/advance`, { method: "POST" });
      await onOrdersChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="orders-wrap">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 18
        }}
      >
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>
            Your Orders
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
            Real-time order lifecycle streamed over Server-Sent Events (SSE).
          </p>
        </div>
        <span className="pill pill-shield">
          <Radio size={13} /> Live Tracking Active
        </span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {orders.length === 0 ? (
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            padding: 48,
            textAlign: "center",
            color: "var(--text-muted)"
          }}
        >
          <Package size={40} strokeWidth={1.5} style={{ opacity: 0.35, marginBottom: 10 }} />
          <div style={{ fontWeight: 700, color: "var(--text)", marginBottom: 4 }}>
            No orders yet
          </div>
          <p style={{ fontSize: 13 }}>
            Ask Genie to build a meal or order directly from Explore Menu to watch live tracking.
          </p>
        </div>
      ) : (
        orders.map((order) => {
          const isCancelled = order.status === "CANCELLED";
          const isDelivered = order.status === "DELIVERED";
          const canCancel = ["PLACED", "ACCEPTED", "PREPARING"].includes(order.status);
          const canAdvance = !isCancelled && !isDelivered;
          const stageIndex = STAGES.indexOf(order.status);

          return (
            <div key={order.order_id} className="order-card">
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap"
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 800 }}>
                      {order.restaurant_name || order.restaurant_id}
                    </h3>
                    <span
                      className={`pill ${
                        isCancelled
                          ? "pill-nonveg"
                          : isDelivered
                            ? "pill-veg"
                            : "pill-brand"
                      }`}
                    >
                      {isDelivered && <CheckCircle2 size={12} />}
                      {order.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted)",
                      marginTop: 4,
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 12
                    }}
                  >
                    <span className="confirm-id">#{order.order_id.slice(-8)}</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <Clock size={12} /> ETA {order.delivery_eta_minutes} min
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <MapPin size={12} /> {order.delivery_address}
                    </span>
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>₹{order.total}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    {order.placed_at
                      ? new Date(order.placed_at).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      : ""}
                  </div>
                </div>
              </div>

              {!isCancelled && (
                <div className="stepper">
                  {STAGES.map((stage, i) => {
                    const done = i <= stageIndex;
                    return (
                      <div key={stage} className="step-item">
                        <div className={`step-bar ${done ? (isDelivered ? "delivered" : "done") : ""}`} />
                        <span className={`step-label ${done ? "done" : ""}`}>
                          {STAGE_TITLES[stage]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div
                style={{
                  background: "var(--bg)",
                  borderRadius: 11,
                  padding: "10px 13px",
                  fontSize: 13,
                  color: "var(--text-muted)",
                  marginTop: 8
                }}
              >
                {(order.items || []).map((item) => (
                  <div
                    key={item.dish_id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "3px 0"
                    }}
                  >
                    <span>
                      <strong style={{ color: "var(--text)" }}>{item.quantity}×</strong> {item.name}
                    </span>
                    <span>₹{item.price * item.quantity}</span>
                  </div>
                ))}
              </div>

              {(canCancel || canAdvance) && (
                <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
                  {canAdvance && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busyId === order.order_id}
                      onClick={() => handleAdvance(order.order_id)}
                    >
                      <FastForward size={14} /> Advance Stage (Demo)
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={busyId === order.order_id}
                      onClick={() => handleCancel(order.order_id)}
                    >
                      <XCircle size={14} /> Cancel Order
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
