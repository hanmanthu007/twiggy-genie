import { useState, useEffect } from "react";
import {
  Search,
  Star,
  Clock,
  ShieldCheck,
  ShieldAlert,
  ArrowLeft,
  Flame,
  Plus
} from "lucide-react";
import { apiRequest } from "../api";

const CUISINES = [
  "",
  "South Indian",
  "North Indian",
  "Biryani",
  "Chinese",
  "Street Food",
  "Healthy",
  "Desserts",
  "Seafood"
];

export default function ExploreMenu({ user, onCartChange, onPreviewChange }) {
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxEta, setMaxEta] = useState("");
  const [minSpice, setMinSpice] = useState("");
  const [includeClosed, setIncludeClosed] = useState(false);

  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedRest, setSelectedRest] = useState(null);
  const [menuData, setMenuData] = useState(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadRestaurants = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set("q", query.trim());
      if (cuisine) qs.set("cuisine", cuisine);
      if (maxPrice) qs.set("maxPrice", maxPrice);
      if (maxEta) qs.set("maxEta", maxEta);
      if (minSpice) qs.set("minSpice", minSpice);
      if (includeClosed) {
        qs.set("openOnly", "false");
        qs.set("respectProfile", "false");
      }
      qs.set("limit", "40");
      const data = await apiRequest(`/api/restaurants/search?${qs.toString()}`);
      setRestaurants(data.restaurants || []);
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuisine, includeClosed, user.city, user.diet, JSON.stringify(user.allergens)]);

  const openMenu = async (rest) => {
    setSelectedRest(rest);
    setMenuLoading(true);
    setFeedback(null);
    try {
      const data = await apiRequest(`/api/restaurants/${rest.id}/menu`);
      setMenuData(data);
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setMenuLoading(false);
    }
  };

  const handleAdd = async (dish) => {
    setFeedback(null);
    try {
      const data = await apiRequest("/api/cart/add", {
        method: "POST",
        body: JSON.stringify({ dish_id: dish.id, quantity: 1 })
      });
      onCartChange(data);
      onPreviewChange(null);
      setFeedback({ type: "ok", text: `Added ${dish.name} to cart.` });
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    }
  };

  if (selectedRest) {
    return (
      <div className="explore-wrap">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setSelectedRest(null);
            setMenuData(null);
            setFeedback(null);
          }}
          style={{ marginBottom: 16 }}
        >
          <ArrowLeft size={15} /> Back to Restaurants
        </button>

        {feedback && (
          <div className={`alert ${feedback.type === "error" ? "alert-error" : "alert-shield"}`}>
            {feedback.type === "error" ? <ShieldAlert size={16} /> : <ShieldCheck size={16} />}
            <span>{feedback.text}</span>
          </div>
        )}

        {menuLoading || !menuData ? (
          <p style={{ color: "var(--text-muted)" }}>Loading menu...</p>
        ) : (
          <>
            <div
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                padding: 20,
                marginBottom: 18
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <h2 style={{ fontSize: 22, fontWeight: 800 }}>{menuData.restaurant.name}</h2>
                    <span className="confirm-id">{menuData.restaurant.id}</span>
                    <span className={`pill ${menuData.restaurant.is_open ? "pill-veg" : "pill-nonveg"}`}>
                      {menuData.restaurant.is_open ? "Open" : "Closed"}
                    </span>
                  </div>
                  <p style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 6 }}>
                    {menuData.restaurant.cuisine} · {menuData.restaurant.city} ·{" "}
                    {menuData.restaurant.open_hours} · {menuData.restaurant.distance_km} km away
                  </p>
                  <p style={{ fontSize: 13, color: "var(--text-subtle)", marginTop: 6 }}>
                    {menuData.restaurant.description}
                  </p>
                </div>
                <span className="pill pill-brand">
                  <Star size={13} fill="currentColor" /> {menuData.restaurant.rating}
                </span>
              </div>

              {menuData.restaurant.description_untrusted_data_sanitized && (
                <div className="alert alert-shield" style={{ marginTop: 14, marginBottom: 0 }}>
                  <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    <strong>Prompt injection neutralized:</strong> Suspicious instructions in this
                    restaurant&apos;s description were stripped before reaching Genie.
                  </span>
                </div>
              )}

              {!menuData.restaurant.is_open && (
                <div className="alert alert-error" style={{ marginTop: 14, marginBottom: 0 }}>
                  <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>This restaurant is currently closed and cannot accept orders.</span>
                </div>
              )}
            </div>

            <div className="dish-list">
              {menuData.dishes.map((dish) => (
                <div key={dish.id} className={`dish-card ${dish.safe_for_user ? "" : "unsafe"}`}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className={`veg-dot ${dish.veg_type}`} />
                      <strong style={{ fontSize: 14.5 }}>{dish.name}</strong>
                      <span className="confirm-id">{dish.id}</span>
                      {dish.jain_friendly && <span className="pill pill-jain">Jain</span>}
                      {dish.spice_level >= 3 && (
                        <span className="pill pill-brand">
                          <Flame size={11} /> Spice {dish.spice_level}/5
                        </span>
                      )}
                      {dish.allergens?.map((a) => (
                        <span key={a} className="pill pill-muted">
                          {a}
                        </span>
                      ))}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 5 }}>
                      <strong>₹{dish.price}</strong> · {dish.delivery_eta_minutes} min ETA ({dish.prep_minutes}m prep + {dish.travel_minutes}m travel) · ★ {dish.rating}
                    </div>
                    {!dish.safe_for_user && (
                      <div style={{ fontSize: 12, color: "var(--nonveg)", fontWeight: 600, marginTop: 4 }}>
                        🛡 Guardrail: {dish.safety_reasons.join(" · ")}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className={dish.safe_for_user && menuData.restaurant.is_open ? "btn-primary" : "btn-secondary"}
                    style={{ padding: "8px 13px", fontSize: 13, flexShrink: 0 }}
                    onClick={() => handleAdd(dish)}
                    title={dish.safe_for_user ? "Add to cart" : "Test code-level guardrail"}
                  >
                    <Plus size={14} /> Add
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="explore-wrap">
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>
          Explore {user.city}
        </h2>
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
          Showing open kitchens with dishes safe for <strong>{user.diet}</strong>
          {user.allergens?.length ? ` (no ${user.allergens.join(", ")})` : ""}.
        </p>
      </div>

      <form
        className="filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          loadRestaurants();
        }}
      >
        <div style={{ position: "relative", flex: "1 1 200px" }}>
          <Search
            size={15}
            style={{
              position: "absolute",
              left: 11,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--text-subtle)"
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: 34 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search restaurant or dish..."
          />
        </div>
        <select
          className="select"
          style={{ width: 150 }}
          value={cuisine}
          onChange={(e) => setCuisine(e.target.value)}
        >
          {CUISINES.map((c) => (
            <option key={c || "all"} value={c}>
              {c || "All cuisines"}
            </option>
          ))}
        </select>
        <input
          className="input"
          style={{ width: 115 }}
          type="number"
          placeholder="Max ₹"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
        />
        <input
          className="input"
          style={{ width: 115 }}
          type="number"
          placeholder="Max ETA m"
          value={maxEta}
          onChange={(e) => setMaxEta(e.target.value)}
        />
        <select
          className="select"
          style={{ width: 115 }}
          value={minSpice}
          onChange={(e) => setMinSpice(e.target.value)}
        >
          <option value="">Any spice</option>
          <option value="3">Spicy (3+)</option>
          <option value="4">Hot (4+)</option>
        </select>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={includeClosed}
            onChange={(e) => setIncludeClosed(e.target.checked)}
          />
          Show closed
        </label>
        <button type="submit" className="btn-primary" style={{ padding: "10px 16px" }}>
          Filter
        </button>
      </form>

      {feedback && <div className="alert alert-error">{feedback.text}</div>}

      {loading ? (
        <p style={{ color: "var(--text-muted)" }}>Searching {user.city} restaurants...</p>
      ) : restaurants.length === 0 ? (
        <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>
          No matching restaurants found. Try relaxing your filters or budget.
        </div>
      ) : (
        <div className="rest-grid">
          {restaurants.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`rest-card ${r.is_open ? "" : "closed"}`}
              onClick={() => openMenu(r)}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 15.5, fontWeight: 800 }}>{r.name}</div>
                  <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>
                    {r.cuisine} · {r.id}
                  </div>
                </div>
                <span className="pill pill-brand">
                  <Star size={11} fill="currentColor" /> {r.rating}
                </span>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 12 }}>
                <span className={`pill ${r.is_open ? "pill-veg" : "pill-nonveg"}`}>
                  {r.is_open ? "Open" : "Closed"}
                </span>
                <span className="pill pill-muted">
                  <Clock size={11} /> {r.min_eta_minutes || r.estimated_eta_minutes} min
                </span>
                {r.min_dish_price && (
                  <span className="pill pill-muted">from ₹{r.min_dish_price}</span>
                )}
                {r.description_untrusted_data_sanitized && (
                  <span className="pill pill-shield" title="Prompt injection removed">
                    <ShieldCheck size={11} /> Injection blocked
                  </span>
                )}
              </div>

              <div style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
                {r.matching_dishes_count} safe dish(es) · {r.distance_km} km away
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
