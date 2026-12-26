require("dotenv").config();

const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const authRoutes = require("./routes/authRoutes");
const evalRoutes = require("./routes/evalRoutes");
const restaurantRoutes = require("./routes/restaurantRoutes");
const cartRoutes = require("./routes/cartRoutes");
const orderRoutes = require("./routes/orderRoutes");
const agentRoutes = require("./routes/agentRoutes");
const { handleMcpRequest } = require("./mcp/mcpServer");
const { getProviderStatus } = require("./services/llmProvider");
const { startOrderSimulator } = require("./utils/orderLifecycle");
const Restaurant = require("./models/Restaurant");
const Dish = require("./models/Dish");
const Order = require("./models/Order");

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Health check
app.get("/api/health", async (req, res) => {
  try {
    const dbReady = mongoose.connection.readyState === 1;
    const [restaurants, dishes] = dbReady
      ? await Promise.all([Restaurant.countDocuments(), Dish.countDocuments()])
      : [0, 0];
    res.json({
      status: "success",
      service: "twiggy-genie",
      db_connected: dbReady,
      restaurants,
      dishes,
      mcp_endpoint: "/mcp",
      llm: getProviderStatus(),
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

// Core API routes
app.use("/api/auth", authRoutes);
app.use("/api/eval", evalRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/agent", agentRoutes);

// Remote Streamable HTTP MCP Server (exact required endpoint: /mcp)
app.all("/mcp", handleMcpRequest);

// Serve built Vite frontend for single-service deployment (Render / Railway / Fly)
const frontendDist = path.resolve(__dirname, "../../frontend/dist");
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.use((req, res, next) => {
    if (
      req.method !== "GET" ||
      req.path.startsWith("/api/") ||
      req.path === "/mcp"
    ) {
      return next();
    }
    return res.sendFile(path.join(frontendDist, "index.html"));
  });
}

// Auto-seed catalog if MongoDB is fresh/empty
async function ensureSeeded() {
  const count = await Restaurant.countDocuments();
  if (count >= 120) return;

  console.log(`Catalog has ${count} restaurants — auto-seeding from dataset...`);
  const restaurants = require("../data/restaurants.json");
  const dishes = require("../data/dishes.json");

  await Restaurant.bulkWrite(
    restaurants.map((item) => ({
      replaceOne: {
        filter: { _id: item.id },
        replacement: {
          _id: item.id,
          name: item.name,
          city: item.city,
          cuisine: item.cuisine,
          description: item.description,
          lat: item.lat,
          lng: item.lng,
          rating: item.rating,
          open_hours: item.open_hours,
          is_open: item.is_open,
          price_band: item.price_band
        },
        upsert: true
      }
    }))
  );

  await Dish.bulkWrite(
    dishes.map((item) => ({
      replaceOne: {
        filter: { _id: item.id },
        replacement: {
          _id: item.id,
          restaurant_id: item.restaurant_id,
          name: item.name,
          veg_type: item.veg_type,
          jain_friendly: item.jain_friendly,
          spice_level: item.spice_level,
          allergens: item.allergens || [],
          price: item.price,
          prep_minutes: item.prep_minutes,
          rating: item.rating
        },
        upsert: true
      }
    }))
  );

  console.log(`Auto-seed complete: ${restaurants.length} restaurants, ${dishes.length} dishes.`);
}

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
      throw new Error("MONGODB_URI or JWT_SECRET is missing in .env");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected successfully");

    await ensureSeeded();
    startOrderSimulator(Order, 4000);

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Twiggy Genie server running on http://localhost:${PORT}`);
      console.log(`MCP Streamable HTTP endpoint: http://localhost:${PORT}/mcp`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
