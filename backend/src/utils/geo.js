const {
  CITY_CENTERS,
  AVG_SPEED_KM_PER_MIN,
  MIN_TRAVEL_MINUTES,
  BASE_DELIVERY_FEE_INR,
  FREE_DELIVERY_THRESHOLD_INR,
  PER_KM_DELIVERY_FEE_INR
} = require("../config/constants");

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Compute great-circle Haversine distance in kilometers between two lat/lng points.
 */
function haversineKm(lat1, lng1, lat2, lng2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return 3.5; // fallback city average
  }
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

function getCityDefaults(city) {
  const key = String(city || "bengaluru").trim().toLowerCase();
  return (
    CITY_CENTERS[key] || {
      name: String(city || "Bengaluru").trim(),
      lat: CITY_CENTERS.bengaluru.lat,
      lng: CITY_CENTERS.bengaluru.lng,
      defaultAddress: `Central Area, ${String(city || "Bengaluru").trim()}`
    }
  );
}

function getUserCoords(user) {
  if (Number.isFinite(user?.lat) && Number.isFinite(user?.lng)) {
    return { lat: user.lat, lng: user.lng };
  }
  const defaults = getCityDefaults(user?.city);
  return { lat: defaults.lat, lng: defaults.lng };
}

/**
 * Delivery ETA = prep_minutes + distance-based travel minutes (with realistic floor).
 */
function calculateTravelMinutes(restaurant, user) {
  const coords = getUserCoords(user);
  const distanceKm = haversineKm(
    restaurant?.lat,
    restaurant?.lng,
    coords.lat,
    coords.lng
  );
  const travelMinutes = Math.max(
    MIN_TRAVEL_MINUTES,
    Math.round(distanceKm / AVG_SPEED_KM_PER_MIN)
  );
  return { distanceKm, travelMinutes };
}

function calculateDeliveryEta(restaurant, user, prepMinutes = 18) {
  const { distanceKm, travelMinutes } = calculateTravelMinutes(restaurant, user);
  const prep = Number.isFinite(prepMinutes) && prepMinutes > 0 ? prepMinutes : 18;
  return {
    distance_km: distanceKm,
    prep_minutes: Math.round(prep),
    travel_minutes: travelMinutes,
    delivery_eta_minutes: Math.round(prep) + travelMinutes
  };
}

function calculateDeliveryFee(subtotal, distanceKm = 3) {
  if (subtotal <= 0) return 0;
  if (subtotal >= FREE_DELIVERY_THRESHOLD_INR) return 0;
  return Math.round(
    BASE_DELIVERY_FEE_INR + Math.min(distanceKm, 10) * PER_KM_DELIVERY_FEE_INR
  );
}

module.exports = {
  haversineKm,
  getCityDefaults,
  getUserCoords,
  calculateTravelMinutes,
  calculateDeliveryEta,
  calculateDeliveryFee
};
