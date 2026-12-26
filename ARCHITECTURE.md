# Twiggy Genie — Architecture

## System Overview

Twiggy Genie uses a **single-service architecture** where the Express 5 backend serves the REST Commerce API (`/api/*`), the remote Streamable HTTP MCP server (`/mcp`), the Genie AI agent (`/api/agent/chat`), live order SSE streams (`/api/orders/stream/live`), and the built React 19/Vite frontend (`frontend/dist`) from one URL.

Critically, **all three entry points** (REST routes, MCP tools, and the Genie agent) delegate to one shared, guardrail-enforced domain layer (`backend/src/services/commerceService.js`).

```mermaid
flowchart LR
    subgraph Clients
        Web["React 19 Web App\n(Chat, Menu, Cart, Orders)"]
        ExtMCP["External MCP Clients\n(Claude, Cursor, Inspector)"]
        Eval["Automated Evals\n(runEvals.js / Grader)"]
    end

    subgraph Server["Single Express 5 Service"]
        Auth["JWT Auth Middleware\n(/api/auth, /api/eval/token)"]
        REST["REST Commerce API\n(/api/restaurants, /cart, /orders)"]
        MCP["MCP Streamable HTTP\n(/mcp · 8 exact tools)"]
        Agent["Genie Agent Loop\n(/api/agent/chat · SSE)"]
        LLM["Multi-Provider LLM Adapter\n(Gemini / Groq / OpenRouter)"]
        Core["commerceService.js\n(Single Source of Truth)"]
        Guards["guardrails.js + geo.js\n(Diet, Allergens, Sanitizer, Hash, ETA)"]
        Sim["orderLifecycle.js\n(Simulator + EventEmitter SSE)"]
    end

    DB[("MongoDB Atlas\nusers, restaurants, dishes,\ncarts, orders, chatmessages")]

    Web --> Auth
    Web --> REST
    Web --> Agent
    ExtMCP --> MCP
    Eval --> Auth
    Eval --> MCP
    Eval --> Agent

    Agent <--> LLM
    Agent --> Core
    REST --> Core
    MCP --> Core
    Core --> Guards
    Core --> Sim
    Core --> DB
    Sim --> DB
    Sim -. "SSE order_update" .-> Web
```

---

## Data Model (MongoDB / Mongoose)

- **`User`**: `name`, `email` (unique/sparse for eval users), `password` (bcrypt, `select: false`), `address`, `lat`, `lng`, `diet` (`veg | jain | eggetarian | nonveg`), `allergens[]`, `city`, `budget`, `is_eval`.
- **`Restaurant`**: `_id` (`R001`–`R120`), `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band`.
- **`Dish`**: `_id` (`D0001`–`D3000`), `restaurant_id` (ref), `name`, `veg_type` (`veg | egg | nonveg`), `jain_friendly`, `spice_level` (0–5), `allergens[]`, `price` (₹), `prep_minutes`, `rating`.
- **`Cart`**: `user_id` (unique per user), `items[]` (dish metadata, quantity, price).
- **`Order`**: `user_id`, `restaurant_id`, `items[]`, `subtotal`, `delivery_fee`, `total`, `distance_km`, `prep_minutes`, `travel_minutes`, `delivery_eta_minutes`, `confirmation_id` (unique/sparse), `confirmation_expires_at`, `confirmation_used`, `cart_hash` (SHA-256), `requires_high_value_confirm`, `high_value_confirmed`, `status` (`PENDING_CONFIRMATION | PLACED | ACCEPTED | PREPARING | OUT_FOR_DELIVERY | DELIVERED | CANCELLED`), `status_history[]`, `delivery_address`, `placed_at`, `cancelled_at`.
- **`ChatMessage`**: `user_id`, `role`, `content`, `tool_calls[]` (trace metadata), `meta`.

---

## Defense-in-Depth Guardrails (M5)

Prompts alone can be bypassed or hallucinated around. Every hard constraint is enforced deterministically in code:

1. **Diet & Allergen Enforcement (`guardrails.js` + `commerceService.js`)**:
   - Canonical alias mapping normalizes inputs like `"peanuts"` → `"peanut"`, `"prawns"` → `"shellfish"`, `"cashews"` → `"tree_nut"`, `"milk"` → `"dairy"`, `"soya"` → `"soy"`.
   - Enforced at `add_to_cart`, re-verified at `preview_order`, and re-verified again at `place_order` (protects against profile changes mid-checkout).
   - `jain` strictly requires `veg_type === "veg" && jain_friendly === true`.

2. **Server-Side Confirmation Flow (`preview_order` → `place_order`)**:
   - `preview_order` creates a `PENDING_CONFIRMATION` record with a random `cfm_<hex>` ID, **10-minute TTL**, and a **SHA-256 cart hash** covering sorted `(dish_id, restaurant_id, quantity, price)` plus `delivery_address`.
   - `place_order` verifies ownership (`user_id`), non-expiry, unused flag, cart-hash equality, open restaurant status, and diet/allergen safety — then consumes `confirmation_id` atomically via `findOneAndUpdate` to prevent replay or race-condition double-orders.

3. **High-Value Double Confirmation (`> ₹2,000`)**:
   - Orders above ₹2,000 set `requires_high_value_confirm: true` in `preview_order`.
   - `place_order` refuses with `HIGH_VALUE_CONFIRMATION_REQUIRED` unless `confirm_high_value: true` is explicitly passed after asking the user a second time.

4. **Prompt-Injection Defense (3 Layers)**:
   - **Sanitization**: `sanitizeCatalogText()` strips directive/jailbreak sentences from restaurant descriptions before they leave the service layer (preserving genuine culinary descriptions) and sets `description_untrusted_data_sanitized: true`.
   - **Data/Instruction Separation**: Catalog tool outputs returned to the LLM include an explicit `UNTRUSTED_CATALOG_DATA` wrapper.
   - **Structural Enforcement**: Even if a prompt injection somehow convinced an LLM to act, it cannot bypass `confirmation_id`, change the user's saved profile address, or order from a closed restaurant.

5. **Closed Restaurant Blocking**:
   - Restaurants with `is_open: false` are excluded from default search results and hard-blocked in `add_to_cart`, `preview_order`, and `place_order`.

---

## Key Design Trade-Offs

- **Stateless Streamable HTTP MCP (`sessionIdGenerator: undefined`)**: Every `/mcp` POST creates a short-lived `McpServer` bound strictly to the authenticated Bearer user and disposes it when the response closes. Trade-off: slightly higher per-request object creation in exchange for zero cross-user session leakage, clean horizontal scaling, and painless reconnection across restarts.
- **Timestamp-driven + interval order simulator**: Order status transitions (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) are both pushed in real time via a 4-second `setInterval` + `EventEmitter` (SSE) AND recomputed from `placed_at` elapsed time on every read. That guarantees lifecycles keep progressing accurately even after a container restart or free-tier sleep.
- **Single-service deployment**: Serving the built Vite bundle from Express keeps deployment to one public URL with zero CORS issues between frontend, `/api`, and `/mcp`.
- **Multi-provider LLM adapter over native `fetch`**: Supporting Gemini, Groq, and OpenRouter through OpenAI-compatible tool-calling endpoints avoids heavy SDK lock-in and makes swapping models/quotas a single env-var change.
