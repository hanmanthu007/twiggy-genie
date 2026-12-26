require("dotenv").config();

const mongoose = require("mongoose");
const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");

const restaurants = require("../../data/restaurants.json");
const dishes = require("../../data/dishes.json");

async function seedData() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB Atlas");

    if (restaurants.length !== 120 || dishes.length !== 3000) {
      throw new Error("Dataset count verification failed");
    }

    const restaurantIds = new Set(restaurants.map(r => r.id));

    const invalidDishes = dishes.filter(
      d => !restaurantIds.has(d.restaurant_id)
    );

    if (invalidDishes.length > 0) {
      throw new Error(`${invalidDishes.length} dishes have invalid restaurant IDs`);
    }

    const restaurantOps = restaurants.map(item => ({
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
    }));

    const dishOps = dishes.map(item => ({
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
    }));

    await Restaurant.bulkWrite(restaurantOps);
    console.log("Restaurants imported:", restaurants.length);

    await Dish.bulkWrite(dishOps);
    console.log("Dishes imported:", dishes.length);

    const restaurantCount = await Restaurant.countDocuments();
    const dishCount = await Dish.countDocuments();

    console.log("Final database counts:");
    console.log("Restaurants:", restaurantCount);
    console.log("Dishes:", dishCount);

    if (restaurantCount < 120 || dishCount < 3000) {
      throw new Error("Final database count verification failed");
    }

    console.log("Dataset import completed successfully!");
  } catch (error) {
    console.error("Import failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedData();
