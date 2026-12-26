const jwt = require("jsonwebtoken");
const User = require("../models/User");

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  // Allow query token strictly for SSE EventSource streams (cannot set custom headers in browser EventSource)
  if (req.query && typeof req.query.token === "string" && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

async function resolveUserFromToken(token) {
  if (!token) {
    throw Object.assign(new Error("Authentication token required"), { statusCode: 401 });
  }
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(decoded.userId);
  if (!user) {
    throw Object.assign(new Error("User not found"), { statusCode: 401 });
  }
  return user;
}

async function protect(req, res, next) {
  try {
    const token = extractBearerToken(req);
    const user = await resolveUserFromToken(token);
    req.user = user;
    req.authToken = token;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: error.statusCode === 401 ? error.message : "Invalid or expired token"
    });
  }
}

module.exports = protect;
module.exports.extractBearerToken = extractBearerToken;
module.exports.resolveUserFromToken = resolveUserFromToken;
