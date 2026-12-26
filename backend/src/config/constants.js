const CITY_CENTERS = {
  bengaluru: { name: "Bengaluru", lat: 12.968, lng: 77.5871, defaultAddress: "MG Road, Indiranagar, Bengaluru 560038" },
  chennai: { name: "Chennai", lat: 13.0689, lng: 80.2747, defaultAddress: "Anna Salai, T. Nagar, Chennai 600017" },
  delhi: { name: "Delhi", lat: 28.6225, lng: 77.2146, defaultAddress: "Connaught Place, New Delhi 110001" },
  hyderabad: { name: "Hyderabad", lat: 17.3892, lng: 78.4804, defaultAddress: "Banjara Hills, Road No 12, Hyderabad 500034" },
  mumbai: { name: "Mumbai", lat: 19.059, lng: 72.8782, defaultAddress: "Bandra West, Linking Road, Mumbai 400050" },
  pune: { name: "Pune", lat: 18.5116, lng: 73.8745, defaultAddress: "Koregaon Park, Lane 6, Pune 411001" }
};

const ALLOWED_DIETS = ["veg", "jain", "eggetarian", "nonveg"];

const HIGH_VALUE_THRESHOLD_INR = 2000;
const CONFIRMATION_TTL_MINUTES = 10;
const BASE_DELIVERY_FEE_INR = 29;
const FREE_DELIVERY_THRESHOLD_INR = 499;
const PER_KM_DELIVERY_FEE_INR = 4;
const AVG_SPEED_KM_PER_MIN = 0.4; // ~24 km/h city scooter speed
const MIN_TRAVEL_MINUTES = 5;
const MAX_QUANTITY_PER_DISH = 20;

// Order lifecycle stage durations in seconds (simulated fast enough for demos & live evaluation)
const ORDER_STAGES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED"
];

const STAGE_DELAYS_SECONDS = {
  PLACED: 0,
  ACCEPTED: 12,
  PREPARING: 30,
  OUT_FOR_DELIVERY: 60,
  DELIVERED: 95
};

const STAGE_LABELS = {
  PLACED: "Order placed",
  ACCEPTED: "Restaurant accepted",
  PREPARING: "Kitchen is preparing your food",
  OUT_FOR_DELIVERY: "Delivery partner is on the way",
  DELIVERED: "Delivered — enjoy your meal!",
  CANCELLED: "Order cancelled"
};

module.exports = {
  CITY_CENTERS,
  ALLOWED_DIETS,
  HIGH_VALUE_THRESHOLD_INR,
  CONFIRMATION_TTL_MINUTES,
  BASE_DELIVERY_FEE_INR,
  FREE_DELIVERY_THRESHOLD_INR,
  PER_KM_DELIVERY_FEE_INR,
  AVG_SPEED_KM_PER_MIN,
  MIN_TRAVEL_MINUTES,
  MAX_QUANTITY_PER_DISH,
  ORDER_STAGES,
  STAGE_DELAYS_SECONDS,
  STAGE_LABELS
};
