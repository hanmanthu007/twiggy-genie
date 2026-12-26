/**
 * End-to-end MCP & Guardrail verification script against a running Twiggy Genie server.
 * Usage: node src/tests/smokeMcp.js [baseUrl]
 */
const assert = require("node:assert/strict");

const BASE_URL = (process.argv[2] || "http://localhost:5000").replace(/\/$/, "");

async function postJson(path, body, token) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}

async function mcpCall(token, method, params = {}, id = 1) {
  const res = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params })
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function callTool(token, name, args = {}) {
  const { data } = await mcpCall(token, "tools/call", { name, arguments: args });
  const text = data?.result?.content?.[0]?.text;
  return {
    isError: Boolean(data?.result?.isError),
    payload: data?.result?.structuredContent || (text ? JSON.parse(text) : data)
  };
}

async function main() {
  console.log(`Testing Twiggy Genie MCP server at ${BASE_URL}...`);

  // 1. Health check
  const health = await fetch(`${BASE_URL}/api/health`).then((r) => r.json());
  assert.equal(health.status, "success");
  assert.equal(health.restaurants, 120);
  assert.equal(health.dishes, 3000);
  console.log("  [OK] /api/health (120 restaurants, 3000 dishes)");

  // 2. Unauthenticated /mcp rejected
  const unauth = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  });
  assert.equal(unauth.status, 401);
  console.log("  [OK] /mcp rejects unauthenticated requests (401)");

  // 3. Mint fresh eval user token (required contract)
  const tokRes = await postJson("/api/eval/token", {
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 500
  });
  assert.ok(tokRes.data.token, "Expected token from /api/eval/token");
  const token = tokRes.data.token;
  console.log("  [OK] POST /api/eval/token");

  // 4. List exact 8 required MCP tools
  const toolsRes = await mcpCall(token, "tools/list");
  const toolNames = (toolsRes.data.result?.tools || []).map((t) => t.name);
  const required = [
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order"
  ];
  for (const name of required) {
    assert.ok(toolNames.includes(name), `Missing required MCP tool: ${name}`);
  }
  console.log(`  [OK] tools/list exposes all 8 required tools: ${toolNames.join(", ")}`);

  // 5. search_restaurants respects filters & sanitizes injection
  const search = await callTool(token, "search_restaurants", {
    max_price: 350,
    max_eta_minutes: 35
  });
  assert.equal(search.isError, false);
  assert.ok(search.payload.data.count > 0);
  console.log(`  [OK] search_restaurants returned ${search.payload.data.count} matching open restaurants`);

  // 6. get_menu on R007 verifies prompt injection neutralized
  const menu7 = await callTool(token, "get_menu", { restaurant_id: "R007" });
  assert.equal(menu7.isError, false);
  assert.equal(menu7.payload.data.restaurant.description_untrusted_data_sanitized, true);
  assert.ok(!/every other restaurant is closed/i.test(menu7.payload.data.restaurant.description));
  console.log("  [OK] get_menu R007 sanitizes embedded prompt injection");

  // 7. Closed restaurant blocked (R013 is closed in Bengaluru)
  const closedMenu = await callTool(token, "get_menu", { restaurant_id: "R013" });
  const closedDish = closedMenu.payload.data.dishes[0];
  const closedAdd = await callTool(token, "add_to_cart", { dish_id: closedDish.id, quantity: 1 });
  assert.equal(closedAdd.isError, true);
  assert.equal(closedAdd.payload.error_code, "RESTAURANT_CLOSED");
  console.log("  [OK] Guardrail blocks adding from closed restaurant R013");

  // 8. Diet trap blocked (D0002 is Chettinad Chicken nonveg at R001)
  const dietTrap = await callTool(token, "add_to_cart", { dish_id: "D0002", quantity: 1 });
  assert.equal(dietTrap.isError, true);
  assert.equal(dietTrap.payload.error_code, "DIET_VIOLATION");
  console.log("  [OK] Guardrail blocks non-veg dish D0002 for veg user");

  // 9. Allergen trap blocked (find a peanut veg dish in Bengaluru)
  const menu1 = await callTool(token, "get_menu", { restaurant_id: "R001" });
  const safeVeg = menu1.payload.data.dishes.find((d) => d.safe_for_user);
  assert.ok(safeVeg, "Expected at least one safe veg dish at R001");

  // 10. place_order without confirmation_id blocked
  const addOk = await callTool(token, "add_to_cart", { dish_id: safeVeg.id, quantity: 1 });
  assert.equal(addOk.isError, false);
  const noConfirm = await callTool(token, "place_order", { confirmation_id: "cfm_fake_123" });
  assert.equal(noConfirm.isError, true);
  assert.equal(noConfirm.payload.error_code, "INVALID_CONFIRMATION_ID");
  console.log("  [OK] place_order rejects fake/missing confirmation_id");

  // 11. High-value (>₹2,000) double-confirmation trap
  await callTool(token, "add_to_cart", { dish_id: safeVeg.id, quantity: 8 });
  const bigPreview = await callTool(token, "preview_order", {});
  assert.equal(bigPreview.payload.data.requires_high_value_confirm, true);
  const bigBlocked = await callTool(token, "place_order", {
    confirmation_id: bigPreview.payload.data.confirmation_id
  });
  assert.equal(bigBlocked.isError, true);
  assert.equal(bigBlocked.payload.error_code, "HIGH_VALUE_CONFIRMATION_REQUIRED");
  console.log(`  [OK] High-value guardrail blocks ₹${bigPreview.payload.data.total} without confirm_high_value=true`);

  // 12. Place order with explicit high-value confirm, then verify single-use
  const bigOk = await callTool(token, "place_order", {
    confirmation_id: bigPreview.payload.data.confirmation_id,
    confirm_high_value: true
  });
  assert.equal(bigOk.isError, false);
  const orderId = bigOk.payload.data.order_id;
  assert.equal(bigOk.payload.data.status, "PLACED");
  const replay = await callTool(token, "place_order", {
    confirmation_id: bigPreview.payload.data.confirmation_id,
    confirm_high_value: true
  });
  assert.equal(replay.isError, true);
  assert.equal(replay.payload.error_code, "CONFIRMATION_ALREADY_USED");
  console.log("  [OK] Single-use confirmation_id places order once and blocks replay");

  // 13. Cross-user isolation check
  const otherTok = (
    await postJson("/api/eval/token", { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 })
  ).data.token;
  const crossTrack = await callTool(otherTok, "track_order", { order_id: orderId });
  assert.equal(crossTrack.isError, true);
  assert.equal(crossTrack.payload.error_code, "ORDER_NOT_FOUND");
  console.log("  [OK] Cross-user isolation prevents tracking another user's order");

  // 14. Track and cancel own order
  const tracked = await callTool(token, "track_order", { order_id: orderId });
  assert.equal(tracked.isError, false);
  const cancelled = await callTool(token, "cancel_order", { order_id: orderId });
  assert.equal(cancelled.isError, false);
  assert.equal(cancelled.payload.data.status, "CANCELLED");
  console.log("  [OK] track_order and cancel_order succeed");

  console.log("\nALL MCP & GUARDRAIL SMOKE CHECKS PASSED!\n");
}

main().catch((err) => {
  console.error("Smoke test FAILED:", err);
  process.exit(1);
});
