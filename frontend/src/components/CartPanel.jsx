import { useState, useEffect } from "react";
import {
  ShoppingBag,
  Trash2,
  Clock,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  MapPin
} from "lucide-react";
import { apiRequest } from "../api";

export default function CartPanel({
  cart,
  preview,
  onCartChange,
  onPreviewChange,
  onOrderPlaced
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [highValueAck, setHighValueAck] = useState(false);

  // Reset high-value acknowledgment whenever cart or preview changes
  useEffect(() => {
    setHighValueAck(false);
  }, [preview?.confirmation_id, cart?.total]);

  const updateQty = async (dishId, qty) => {
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest(`/api/cart/${dishId}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity: qty })
      });
      onCartChange(data);
      onPreviewChange(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const clearCart = async () => {
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest("/api/cart", { method: "DELETE" });
      onCartChange(data);
      onPreviewChange(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest("/api/orders/preview", {
        method: "POST",
        body: JSON.stringify({})
      });
      onPreviewChange(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview?.confirmation_id) return;
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest("/api/orders/place", {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          confirm_high_value: preview.requires_high_value_confirm ? highValueAck : false
        })
      });
      onPreviewChange(null);
      setHighValueAck(false);
      onOrderPlaced(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const items = cart?.items || [];

  return (
    <aside className="cart-panel">
      <div className="cart-head">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShoppingBag size={18} color="var(--brand)" />
          <h3 style={{ fontSize: 15, fontWeight: 800 }}>Live Cart</h3>
          {cart?.item_count > 0 && <span className="badge-count">{cart.item_count}</span>}
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearCart}
            disabled={busy}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text-muted)"
            }}
          >
            <Trash2 size={13} /> Clear
          </button>
        )}
      </div>

      <div className="cart-body">
        {error && (
          <div className="alert alert-error" style={{ marginBottom: 4 }}>
            <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {items.length === 0 ? (
          <div className="cart-empty">
            <ShoppingBag size={36} strokeWidth={1.5} style={{ opacity: 0.35, marginBottom: 10 }} />
            <div style={{ fontWeight: 700, color: "var(--text)", marginBottom: 4 }}>
              Your cart is empty
            </div>
            <p>Ask Genie what you're craving or browse menus to add safe, verified dishes.</p>
          </div>
        ) : (
          <>
            <div className="cart-rest-box">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, truncate: "true" }}>
                  {cart.restaurant_name}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--text-muted)",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    marginTop: 2
                  }}
                >
                  <Clock size={12} /> {cart.delivery_eta_minutes} min ETA · {cart.distance_km} km
                </div>
              </div>
              <span className={`pill ${cart.restaurant_is_open ? "pill-veg" : "pill-nonveg"}`}>
                {cart.restaurant_is_open ? "Open" : "Closed"}
              </span>
            </div>

            {items.map((item) => (
              <div key={item.dish_id} className="cart-item">
                <div style={{ display: "flex", gap: 9, alignItems: "flex-start", minWidth: 0 }}>
                  <span
                    className={`veg-dot ${item.veg_type}`}
                    style={{ marginTop: 3 }}
                    title={item.veg_type}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.name}</div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                      ₹{item.price} each
                      {item.jain_friendly ? " · Jain" : ""}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
                  <div className="qty-stepper">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>₹{item.line_total}</span>
                </div>
              </div>
            ))}

            {(cart.exceeds_high_value_threshold || cart.exceeds_budget) && (
              <div className="alert alert-warn" style={{ marginBottom: 0 }}>
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  {cart.exceeds_high_value_threshold
                    ? `Order is ₹${cart.total} (>₹${cart.high_value_threshold}). Extra confirmation required.`
                    : `Exceeds your default budget of ₹${cart.user_budget}.`}
                </span>
              </div>
            )}

            {preview && (
              <div
                style={{
                  background: preview.requires_high_value_confirm ? "#fffbf2" : "var(--brand-soft)",
                  border: `1px solid ${preview.requires_high_value_confirm ? "#eab308" : "var(--brand-border)"}`,
                  borderRadius: 12,
                  padding: 12,
                  fontSize: 12
                }}
              >
                <div style={{ fontWeight: 800, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
                  <CheckCircle2 size={14} color="var(--shield)" /> Preview Locked
                </div>
                <div className="confirm-id" style={{ display: "inline-block", marginBottom: 6 }}>
                  {preview.confirmation_id}
                </div>
                <div style={{ color: "var(--text-muted)", display: "flex", gap: 4, alignItems: "flex-start" }}>
                  <MapPin size={12} style={{ marginTop: 2, flexShrink: 0 }} />
                  <span>{preview.delivery_address}</span>
                </div>

                {preview.requires_high_value_confirm && (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 7,
                      marginTop: 10,
                      fontWeight: 700,
                      color: "var(--jain)",
                      cursor: "pointer"
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={highValueAck}
                      onChange={(e) => setHighValueAck(e.target.checked)}
                      style={{ marginTop: 2 }}
                    />
                    <span>I explicitly confirm placing this ₹{preview.total} order (&gt;₹2,000).</span>
                  </label>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {items.length > 0 && (
        <div className="cart-footer">
          <div className="price-row">
            <span>Subtotal</span>
            <span>₹{cart.subtotal}</span>
          </div>
          <div className="price-row">
            <span>Delivery fee {cart.delivery_fee === 0 ? "(Free above ₹499)" : ""}</span>
            <span>{cart.delivery_fee === 0 ? "FREE" : `₹${cart.delivery_fee}`}</span>
          </div>
          <div className="price-row total">
            <span>Total</span>
            <span>₹{cart.total}</span>
          </div>

          {!preview ? (
            <button
              type="button"
              className="btn-primary"
              style={{ width: "100%", marginTop: 12 }}
              disabled={busy || !cart.can_checkout}
              onClick={handlePreview}
            >
              {busy ? "Validating guardrails..." : "Preview Order & Get Confirmation ID"}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              style={{ width: "100%", marginTop: 12 }}
              disabled={busy || (preview.requires_high_value_confirm && !highValueAck)}
              onClick={handlePlaceOrder}
            >
              {busy ? "Placing order..." : `Confirm & Place Order · ₹${preview.total}`}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
