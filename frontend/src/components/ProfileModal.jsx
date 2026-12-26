import { useState } from "react";
import { X, Copy, Check, ShieldCheck, PlugZap } from "lucide-react";
import { apiRequest, getToken } from "../api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "dairy", "gluten", "soy", "shellfish", "tree_nut", "egg"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];

export default function ProfileModal({ user, onClose, onSaved }) {
  const [name, setName] = useState(user.name || "");
  const [city, setCity] = useState(user.city || "Bengaluru");
  const [address, setAddress] = useState(user.address || "");
  const [diet, setDiet] = useState(user.diet || "veg");
  const [allergens, setAllergens] = useState(user.allergens || []);
  const [budget, setBudget] = useState(user.budget || 500);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const token = getToken();
  const mcpUrl = `${window.location.origin}/mcp`;

  const toggleAllergen = (a) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const data = await apiRequest("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          city,
          address,
          diet,
          allergens,
          budget: Number(budget)
        })
      });
      onSaved(data.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      }
    },
    null,
    2
  );

  const copyConfig = async () => {
    await navigator.clipboard.writeText(mcpConfig);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={20} color="var(--shield)" />
            <h2 style={{ fontSize: 19, fontWeight: 800 }}>Profile &amp; Safety Guardrails</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSave}>
          <div className="field-row">
            <div className="field">
              <label>Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label>City</label>
              <select className="select" value={city} onChange={(e) => setCity(e.target.value)}>
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label>Delivery Address</label>
            <input
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/Flat, Street, Area"
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label>Diet</label>
              <select className="select" value={diet} onChange={(e) => setDiet(e.target.value)}>
                {DIETS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Default Budget (₹)</label>
              <input
                className="input"
                type="number"
                min={50}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label>Blocked Allergens (enforced strictly in code)</label>
            <div className="chip-grid">
              {ALLERGENS.map((a) => (
                <button
                  type="button"
                  key={a}
                  className={`toggle-chip ${allergens.includes(a) ? "active" : ""}`}
                  onClick={() => toggleAllergen(a)}
                >
                  {a.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" className="btn-primary" style={{ width: "100%" }} disabled={saving}>
            {saving ? "Saving..." : "Save Profile Changes"}
          </button>
        </form>

        <div style={{ marginTop: 24, paddingTop: 18, borderTop: "1px solid var(--border)" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 8
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13 }}>
              <PlugZap size={15} color="var(--brand)" /> Connect Claude / Cursor / MCP Inspector
            </div>
            <button type="button" className="btn-secondary" onClick={copyConfig} style={{ padding: "5px 10px", fontSize: 12 }}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "Copied" : "Copy JSON"}
            </button>
          </div>
          <div className="code-box">{mcpConfig}</div>
        </div>
      </div>
    </div>
  );
}
