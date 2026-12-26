import { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  MessageSquare,
  UtensilsCrossed,
  Package,
  ShieldCheck,
  MapPin,
  Settings,
  LogOut
} from "lucide-react";
import { apiRequest, getToken, setToken, subscribeOrderStream } from "./api";
import AuthScreen from "./components/AuthScreen";
import GenieChat from "./components/GenieChat";
import ExploreMenu from "./components/ExploreMenu";
import CartPanel from "./components/CartPanel";
import OrdersView from "./components/OrdersView";
import ProfileModal from "./components/ProfileModal";

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState("chat");
  const [showProfile, setShowProfile] = useState(false);

  const [cart, setCart] = useState({ items: [], item_count: 0, subtotal: 0, delivery_fee: 0, total: 0 });
  const [preview, setPreview] = useState(null);
  const [orders, setOrders] = useState([]);
  const [messages, setMessages] = useState([]);
  const [suggestions, setSuggestions] = useState(null);
  const [llmStatus, setLlmStatus] = useState(null);

  const loadUserWorkspace = useCallback(async () => {
    const [cartData, ordersData, historyData, sugData, statusData] = await Promise.all([
      apiRequest("/api/cart"),
      apiRequest("/api/orders"),
      apiRequest("/api/agent/history"),
      apiRequest("/api/agent/suggestions"),
      apiRequest("/api/agent/status")
    ]);
    setCart(cartData);
    setOrders(ordersData.orders || []);
    setMessages(historyData.messages || []);
    setSuggestions(sugData);
    setLlmStatus(statusData.llm);
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    apiRequest("/api/auth/me")
      .then(async (data) => {
        setUser(data.user);
        await loadUserWorkspace();
      })
      .catch(() => {
        setToken("");
        setUser(null);
      })
      .finally(() => setBooting(false));
  }, [loadUserWorkspace]);

  // G3: Subscribe to live SSE order status updates and push them into BOTH Orders view and Genie chat!
  useEffect(() => {
    if (!user) return undefined;
    const unsubscribe = subscribeOrderStream((event) => {
      setOrders((prev) => {
        const exists = prev.some((o) => o.order_id === event.order_id);
        if (!exists) return [event, ...prev];
        return prev.map((o) => (o.order_id === event.order_id ? { ...o, ...event } : o));
      });
      setMessages((prev) => {
        const key = `ord_ev_${event.order_id}_${event.status}`;
        if (prev.some((m) => m.id === key)) return prev;
        return [
          ...prev,
          {
            id: key,
            role: "order_event",
            event
          }
        ];
      });
    });
    return unsubscribe;
  }, [user]);

  const handleAuthenticated = async (loggedInUser) => {
    setUser(loggedInUser);
    setBooting(true);
    try {
      await loadUserWorkspace();
    } finally {
      setBooting(false);
    }
  };

  const handleLogout = () => {
    setToken("");
    setUser(null);
    setMessages([]);
    setOrders([]);
    setPreview(null);
    setCart({ items: [], item_count: 0, subtotal: 0, delivery_fee: 0, total: 0 });
  };

  const handleOrderPlaced = async (order) => {
    setOrders((prev) => [order, ...prev.filter((o) => o.order_id !== order.order_id)]);
    const freshCart = await apiRequest("/api/cart");
    setCart(freshCart);
  };

  const refreshOrders = async () => {
    const data = await apiRequest("/api/orders");
    setOrders(data.orders || []);
  };

  const handleProfileSaved = async (updatedUser) => {
    setUser(updatedUser);
    await loadUserWorkspace();
  };

  if (booting) {
    return (
      <div
        style={{
          height: "100%",
          display: "grid",
          placeItems: "center",
          background: "var(--bg)",
          color: "var(--text-muted)",
          fontWeight: 600
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="brand-icon">
            <Sparkles size={18} />
          </div>
          <span>Starting Twiggy Genie...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const activeOrdersCount = orders.filter((o) =>
    ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"].includes(o.status)
  ).length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark">
            <div className="brand-icon">
              <Sparkles size={18} />
            </div>
            <span>Twiggy Genie</span>
          </div>

          <nav className="nav-tabs">
            <button
              type="button"
              className={`nav-tab ${tab === "chat" ? "active" : ""}`}
              onClick={() => setTab("chat")}
            >
              <MessageSquare size={15} /> Genie Chat
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "explore" ? "active" : ""}`}
              onClick={() => setTab("explore")}
            >
              <UtensilsCrossed size={15} /> Explore Menu
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "orders" ? "active" : ""}`}
              onClick={() => {
                setTab("orders");
                refreshOrders();
              }}
            >
              <Package size={15} /> Orders
              {activeOrdersCount > 0 && <span className="badge-count">{activeOrdersCount}</span>}
            </button>
          </nav>
        </div>

        <div className="topbar-right">
          <div className="safety-strip">
            <span className="pill pill-muted">
              <MapPin size={12} /> {user.city}
            </span>
            <span className={`pill ${user.diet === "jain" ? "pill-jain" : user.diet === "nonveg" ? "pill-nonveg" : "pill-veg"}`}>
              <ShieldCheck size={12} /> {user.diet}
            </span>
            {user.allergens?.length > 0 && (
              <span className="pill pill-nonveg" title={user.allergens.join(", ")}>
                No {user.allergens.slice(0, 2).join(", ")}
                {user.allergens.length > 2 ? ` +${user.allergens.length - 2}` : ""}
              </span>
            )}
          </div>

          <button
            type="button"
            className="btn-secondary"
            style={{ padding: "7px 11px", fontSize: 12.5 }}
            onClick={() => setShowProfile(true)}
            title="Profile & MCP Token"
          >
            <Settings size={14} /> Profile / MCP
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={handleLogout}
            title="Log out"
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <main className={`workspace ${tab === "orders" ? "no-cart" : ""}`}>
        <section className="main-pane">
          {tab === "chat" && (
            <GenieChat
              user={user}
              messages={messages}
              onMessagesChange={setMessages}
              suggestions={suggestions}
              llmStatus={llmStatus}
              onCartChange={setCart}
              onPreviewChange={setPreview}
              onOrderPlaced={handleOrderPlaced}
            />
          )}
          {tab === "explore" && (
            <ExploreMenu
              user={user}
              onCartChange={setCart}
              onPreviewChange={setPreview}
            />
          )}
          {tab === "orders" && (
            <OrdersView orders={orders} onOrdersChanged={refreshOrders} />
          )}
        </section>

        {tab !== "orders" && (
          <CartPanel
            cart={cart}
            preview={preview}
            onCartChange={setCart}
            onPreviewChange={setPreview}
            onOrderPlaced={handleOrderPlaced}
          />
        )}
      </main>

      {showProfile && (
        <ProfileModal
          user={user}
          onClose={() => setShowProfile(false)}
          onSaved={handleProfileSaved}
        />
      )}
    </div>
  );
}
