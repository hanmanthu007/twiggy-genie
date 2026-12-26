import { useState } from "react";
import {
  Sparkles,
  ShieldCheck,
  PlugZap,
  Flame,
  ArrowRight,
  AlertCircle
} from "lucide-react";
import { apiRequest, setToken } from "../api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "dairy", "gluten", "soy", "shellfish", "tree_nut", "egg"];
const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" }
];

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("signup");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState([]);
  const [budget, setBudget] = useState(500);

  const toggleAllergen = (a) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "login"
          ? { email, password }
          : { name, email, password, city, address, diet, allergens, budget: Number(budget) };
      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      setToken(data.token);
      onAuthenticated(data.user, data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="brand-mark">
          <div className="brand-icon">
            <Sparkles size={20} />
          </div>
          <span>Twiggy Genie</span>
        </div>

        <div>
          <h1>Order food safely from any AI assistant.</h1>
          <p className="lead">
            A full-stack commerce API, remote Streamable HTTP MCP server, and Genie
            AI chat agent — with code-enforced diet, allergen, budget, and
            prompt-injection guardrails across 120 restaurants and 3,000 dishes.
          </p>
          <div className="hero-pills">
            <span className="hero-pill">
              <PlugZap size={15} /> Remote MCP at /mcp
            </span>
            <span className="hero-pill">
              <ShieldCheck size={15} /> Hard Guardrails in Code
            </span>
            <span className="hero-pill">
              <Flame size={15} /> English + Hinglish + Voice
            </span>
          </div>
        </div>

        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)" }}>
          India AI Open · Round 2 · AI Engineer (Build)
        </div>
      </div>

      <div className="auth-form-wrap">
        <form className="auth-card" onSubmit={handleSubmit}>
          <div className="auth-tabs">
            <button
              type="button"
              className={`auth-tab ${mode === "signup" ? "active" : ""}`}
              onClick={() => {
                setMode("signup");
                setError("");
              }}
            >
              Create Account
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => {
                setMode("login");
                setError("");
              }}
            >
              Log In
            </button>
          </div>

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          {mode === "signup" && (
            <div className="field">
              <label>Full Name</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aarav Mehta"
                required
              />
            </div>
          )}

          <div className="field">
            <label>Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="field">
            <label>Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              required
              minLength={6}
            />
          </div>

          {mode === "signup" && (
            <>
              <div className="field-row">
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
                <div className="field">
                  <label>Default Budget (₹)</label>
                  <input
                    className="input"
                    type="number"
                    min={50}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label>Delivery Address (optional)</label>
                <input
                  className="input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Leave blank for city center default"
                />
              </div>

              <div className="field">
                <label>Diet Preference</label>
                <div className="chip-grid">
                  {DIETS.map((d) => (
                    <button
                      type="button"
                      key={d.value}
                      className={`toggle-chip ${diet === d.value ? "brand-active" : ""}`}
                      onClick={() => setDiet(d.value)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Allergens to Block (enforced in code)</label>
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
            </>
          )}

          <button
            type="submit"
            className="btn-primary"
            style={{ width: "100%", marginTop: 8 }}
            disabled={loading}
          >
            <span>{loading ? "Please wait..." : mode === "login" ? "Log In" : "Start Ordering"}</span>
            <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
