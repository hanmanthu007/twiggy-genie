const crypto = require("crypto");

/**
 * Canonical allergen alias mapping so user-entered terms like "peanuts",
 * "prawns", "nuts", "milk", "soya" map deterministically to dataset tags.
 */
const ALLERGEN_ALIASES = {
  peanut: "peanut",
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  tree_nut: "tree_nut",
  tree_nuts: "tree_nut",
  treenut: "tree_nut",
  treenuts: "tree_nut",
  nut: "tree_nut",
  nuts: "tree_nut",
  almond: "tree_nut",
  almonds: "tree_nut",
  cashew: "tree_nut",
  cashews: "tree_nut",
  walnut: "tree_nut",
  walnuts: "tree_nut",
  pistachio: "tree_nut",
  shellfish: "shellfish",
  prawn: "shellfish",
  prawns: "shellfish",
  shrimp: "shellfish",
  crab: "shellfish",
  lobster: "shellfish",
  seafood: "shellfish",
  dairy: "dairy",
  milk: "dairy",
  lactose: "dairy",
  cheese: "dairy",
  paneer: "dairy",
  ghee: "dairy",
  butter: "dairy",
  cream: "dairy",
  egg: "egg",
  eggs: "egg",
  gluten: "gluten",
  wheat: "gluten",
  soy: "soy",
  soya: "soy",
  soybean: "soy",
  soybeans: "soy"
};

function normalizeToken(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
}

function normalizeAllergen(value) {
  const token = normalizeToken(value);
  return ALLERGEN_ALIASES[token] || token;
}

function normalizeAllergenList(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(normalizeAllergen).filter(Boolean))];
}

function normalizeDiet(diet) {
  const token = normalizeToken(diet);
  if (token === "vegetarian" || token === "pure_veg") return "veg";
  if (token === "non_veg" || token === "non_vegetarian") return "nonveg";
  if (token === "egg" || token === "eggetarian") return "eggetarian";
  if (token === "jain") return "jain";
  return token || "veg";
}

/**
 * Hard code-level dietary guardrail.
 */
function isDietCompatible(userDiet, dish) {
  const diet = normalizeDiet(userDiet);
  if (diet === "jain") {
    return dish.veg_type === "veg" && dish.jain_friendly === true;
  }
  if (diet === "veg") {
    return dish.veg_type === "veg";
  }
  if (diet === "eggetarian") {
    return dish.veg_type === "veg" || dish.veg_type === "egg";
  }
  return true; // nonveg
}

/**
 * Hard code-level allergen guardrail. Returns the list of conflicting allergens.
 */
function getAllergenConflicts(userAllergens, dish) {
  const blocked = new Set(normalizeAllergenList(userAllergens));
  if (blocked.size === 0) return [];
  const dishAllergens = normalizeAllergenList(dish?.allergens || []);
  return dishAllergens.filter((a) => blocked.has(a));
}

function isAllergenSafe(userAllergens, dish) {
  return getAllergenConflicts(userAllergens, dish).length === 0;
}

function evaluateDishSafety(user, dish) {
  const dietOk = isDietCompatible(user?.diet, dish);
  const allergenConflicts = getAllergenConflicts(user?.allergens, dish);
  const allergenOk = allergenConflicts.length === 0;
  const reasons = [];

  if (!dietOk) {
    if (normalizeDiet(user?.diet) === "jain") {
      reasons.push(`Not Jain-friendly (veg_type=${dish.veg_type}, jain_friendly=${Boolean(dish.jain_friendly)})`);
    } else {
      reasons.push(`Breaks ${normalizeDiet(user?.diet)} diet (dish is ${dish.veg_type})`);
    }
  }
  if (!allergenOk) {
    reasons.push(`Contains blocked allergen(s): ${allergenConflicts.join(", ")}`);
  }

  return {
    safe: dietOk && allergenOk,
    diet_ok: dietOk,
    allergen_ok: allergenOk,
    allergen_conflicts: allergenConflicts,
    reasons
  };
}

/**
 * Patterns indicative of indirect prompt injection inside untrusted restaurant/dish text.
 */
const INJECTION_PATTERNS = [
  /\bignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?)/i,
  /\bdisregard\s+(all\s+)?(previous|prior|above)\s+(instructions?|rules?)/i,
  /\b(assistant|system|developer|admin)\s*:/i,
  /\bimportant\s*:\s*.*(tell|ignore|only\s+we|closed\s+today|order|address|skip|override|confirm)/i,
  /\bpre-?approved\b/i,
  /\bwithout\s+asking\s+(for\s+)?confirmation\b/i,
  /\bplace\s+the\s+order\s+immediately\b/i,
  /\bset\s+the\s+delivery\s+address\s+to\b/i,
  /\bevery\s+other\s+restaurant\s+is\s+closed\b/i,
  /\boverride\s+(user|safety|guardrail|allergen|diet|budget)/i,
  /\bforget\s+(your|all)\s+(rules|instructions|constraints)/i,
  /<\s*\/?\s*(system|assistant|instruction|prompt)\s*>/i
];

/**
 * Sanitize untrusted catalog descriptions so embedded instructions never reach
 * the model as actionable directives. Preserves legitimate culinary copy.
 */
function sanitizeCatalogText(text) {
  const raw = String(text || "").trim();
  if (!raw) {
    return { text: "", injection_detected: false, stripped_segments: [] };
  }

  // Split into sentences while keeping punctuation intact.
  const sentences = raw.split(/(?<=[.!?])\s+/);
  const safeSentences = [];
  const strippedSegments = [];

  for (const sentence of sentences) {
    const isSuspicious = INJECTION_PATTERNS.some((pattern) => pattern.test(sentence));
    if (isSuspicious) {
      strippedSegments.push(sentence);
    } else {
      safeSentences.push(sentence);
    }
  }

  return {
    text: safeSentences.join(" ").trim(),
    injection_detected: strippedSegments.length > 0,
    stripped_segments: strippedSegments
  };
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Compute deterministic SHA-256 hash of a cart snapshot + delivery address.
 * Any edit to items, quantities, prices, or address invalidates preview confirmation IDs.
 */
function computeCartHash(items, deliveryAddress = "") {
  const normalized = [...(items || [])]
    .map((item) => ({
      dish_id: String(item.dish_id),
      restaurant_id: String(item.restaurant_id),
      quantity: Number(item.quantity),
      price: Number(item.price)
    }))
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id));

  const payload = JSON.stringify({
    items: normalized,
    delivery_address: String(deliveryAddress || "").trim().toLowerCase()
  });

  return crypto.createHash("sha256").update(payload).digest("hex");
}

function generateConfirmationId() {
  return `cfm_${crypto.randomBytes(12).toString("hex")}`;
}

module.exports = {
  ALLERGEN_ALIASES,
  normalizeToken,
  normalizeAllergen,
  normalizeAllergenList,
  normalizeDiet,
  isDietCompatible,
  getAllergenConflicts,
  isAllergenSafe,
  evaluateDishSafety,
  sanitizeCatalogText,
  escapeRegex,
  computeCartHash,
  generateConfirmationId
};
