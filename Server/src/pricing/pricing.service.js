import crypto from "node:crypto";

/**
 * PricingService — pure, deterministic, integer arithmetic only.
 *
 * All monetary values are in MINOR UNITS (paise).
 * No I/O happens here. Callers must pre-fetch and pass:
 *   - lines       : hydrated cart lines with unitPriceMinor + available flag
 *   - coupon      : validated coupon object or null
 *   - config      : { shippingRules[], taxRates[], pricingSecret }
 *
 * Spec ref: TS-FR-01 §4.5.1
 */

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

/**
 * Rounds x to the nearest integer, with 0.5 rounding up.
 * Used for tax calculation per spec (DEC-02).
 * @param {number} x
 * @returns {number}
 */
function roundHalfUp(x) {
  return Math.floor(x + 0.5);
}

/**
 * Distributes `total` integer across items proportionally by `weights`.
 * Guarantees sum(result) === total by giving any remainder to the last item.
 * @param {number} total
 * @param {number[]} weights
 * @returns {number[]}
 */
export function allocate(total, weights) {
  const weightSum = weights.reduce((a, b) => a + b, 0);

  if (weightSum === 0) {
    return weights.map(() => 0);
  }

  let remaining = total;
  const result = [];

  for (let i = 0; i < weights.length - 1; i++) {
    const share = roundHalfUp((weights[i] / weightSum) * total);
    result.push(share);
    remaining -= share;
  }

  // Last item gets whatever is left to avoid rounding drift
  result.push(remaining);

  return result;
}

// ─────────────────────────────────────────────
// COUPON VALIDATION (eligibility check only — no DB)
// ─────────────────────────────────────────────

/**
 * Checks whether a coupon is eligible for a given set of lines.
 * Returns { valid: true } or { valid: false, reason: string }.
 *
 * @param {object} coupon
 * @param {object[]} lines   priced lines
 * @param {number}   subtotalMinor
 */
function checkCouponEligibility(coupon, lines, subtotalMinor) {
  const now = new Date();

  if (!coupon.active) {
    return { valid: false, reason: "NOT_FOUND" };
  }

  if (new Date(coupon.startsAt) > now) {
    return { valid: false, reason: "NOT_STARTED" };
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
    return { valid: false, reason: "EXPIRED" };
  }

  if (
    coupon.minOrderMinor !== null &&
    coupon.minOrderMinor !== undefined &&
    subtotalMinor < coupon.minOrderMinor
  ) {
    return { valid: false, reason: "MIN_ORDER_NOT_MET" };
  }

  // Eligibility filter — if categoryIds or sellerIds are set,
  // at least one line must match
  const hasCategoryFilter =
    Array.isArray(coupon.categoryIds) && coupon.categoryIds.length > 0;
  const hasSellerFilter =
    Array.isArray(coupon.sellerIds) && coupon.sellerIds.length > 0;

  if (hasCategoryFilter || hasSellerFilter) {
    const eligible = lines.some((line) => {
      const categoryMatch =
        hasCategoryFilter &&
        coupon.categoryIds.includes(line.product?.category?.id);
      const sellerMatch =
        hasSellerFilter &&
        coupon.sellerIds.includes(line.product?.sellerId);
      return categoryMatch || sellerMatch;
    });

    if (!eligible) {
      return { valid: false, reason: "NOT_ELIGIBLE" };
    }
  }

  return { valid: true };
}

// ─────────────────────────────────────────────
// SHIPPING CALCULATOR
// ─────────────────────────────────────────────

/**
 * Calculates shipping cost for a group of lines from one seller.
 * Rules evaluated in order: free-over threshold first, then flat fee.
 * Returns 0 if no rules match.
 *
 * @param {object[]} lines       lines belonging to one seller
 * @param {number}   groupSubtotal  subtotal for this seller's lines (minor)
 * @param {object[]} rules       shipping rules from config
 * @param {string}   pincode     delivery pincode
 * @returns {number} shippingMinor
 */
function calculateGroupShipping(lines, groupSubtotal, rules, pincode) {
  if (!Array.isArray(rules) || rules.length === 0) return 0;

  const zone = pincode ? pincode.substring(0, 3) : null;

  // Filter rules applicable to this zone (or global rules with no zone)
  const applicable = rules.filter(
    (r) => !r.zone || r.zone === zone
  );

  for (const rule of applicable) {
    // Free-over threshold
    if (
      rule.type === "FREE_OVER" &&
      groupSubtotal >= rule.thresholdMinor
    ) {
      return 0;
    }

    // Flat fee
    if (rule.type === "FLAT") {
      return rule.amountMinor;
    }

    // Weight slab (uses total line quantity as proxy weight)
    if (rule.type === "WEIGHT_SLAB") {
      const totalQty = lines.reduce((sum, l) => sum + l.quantity, 0);
      const slab = rule.slabs
        ?.slice()
        .sort((a, b) => b.upToUnits - a.upToUnits)
        .find((s) => totalQty <= s.upToUnits);
      if (slab) return slab.amountMinor;
    }
  }

  return 0;
}

// ─────────────────────────────────────────────
// MAIN PRICING FUNCTION
// ─────────────────────────────────────────────

/**
 * Computes a fully priced cart summary.
 *
 * @param {object[]} lines    hydrated cart lines from CartService.getCart()
 * @param {string}   pincode  delivery pincode (for shipping zone)
 * @param {object|null} coupon validated coupon row or null
 * @param {object}   config  { shippingRules, taxRates, pricingSecret }
 *
 * @returns {{
 *   lines: object[],
 *   subtotalMinor: number,
 *   discountMinor: number,
 *   shippingMinor: number,
 *   taxMinor: number,
 *   grandTotalMinor: number,
 *   currency: string,
 *   coupon: object|null,
 *   pricingHash: string,
 *   warnings: string[],
 * }}
 */
export function priceCart(lines, pincode, coupon, config = {}) {
  const {
    shippingRules = [],
    taxRates = [],
    pricingSecret = "",
  } = config;

  const warnings = [];

  // ── 1. FILTER AVAILABLE LINES ──────────────────
  const availableLines = lines.filter((line) => {
    if (!line.available) {
      warnings.push({ lineId: line.id, reason: "ITEM_UNAVAILABLE" });
      return false;
    }
    return true;
  });

  if (availableLines.length === 0) {
    const error = new Error("Cart is empty or all items are unavailable");
    error.statusCode = 422;
    error.code = "CART_EMPTY";
    throw error;
  }

  // ── 2. LINE BASE PRICES ────────────────────────
  // lineSubtotal = unitPriceMinor * qty  (integer — no floats)
  const pricedLines = availableLines.map((line) => {
    const qty = Math.min(line.quantity, line.maxQty);
    const lineSubtotal = line.unitPriceMinor * qty;

    return {
      ...line,
      quantity: qty,
      lineSubtotal,
      lineDiscount: 0, // filled in coupon step
      lineTax: 0,      // filled in tax step
    };
  });

  const subtotalMinor = pricedLines.reduce(
    (sum, l) => sum + l.lineSubtotal,
    0
  );

  // ── 3. COUPON DISCOUNT ─────────────────────────
  let discountMinor = 0;
  let couponResult = null;

  if (coupon) {
    const eligibility = checkCouponEligibility(
      coupon,
      pricedLines,
      subtotalMinor
    );

    if (!eligibility.valid) {
      const error = new Error("Coupon is not valid");
      error.statusCode = 422;
      error.code = "COUPON_INVALID";
      error.details = { reason: eligibility.reason };
      throw error;
    }

    if (coupon.discountType === "PERCENT") {
      // Determine eligible lines for this coupon
      const eligibleLines =
        (coupon.categoryIds?.length > 0 || coupon.sellerIds?.length > 0)
          ? pricedLines.filter(
              (l) =>
                coupon.categoryIds?.includes(l.product?.category?.id) ||
                coupon.sellerIds?.includes(l.product?.sellerId)
            )
          : pricedLines;

      const eligibleSubtotal = eligibleLines.reduce(
        (sum, l) => sum + l.lineSubtotal,
        0
      );

      let rawDiscount = roundHalfUp(
        (eligibleSubtotal * coupon.value) / 100
      );

      // Cap at maxDiscountMinor if set
      if (
        coupon.maxDiscountMinor !== null &&
        coupon.maxDiscountMinor !== undefined
      ) {
        rawDiscount = Math.min(rawDiscount, coupon.maxDiscountMinor);
      }

      discountMinor = rawDiscount;

      // Split discount across eligible lines proportionally
      const weights = eligibleLines.map((l) => l.lineSubtotal);
      const splits = allocate(discountMinor, weights);

      eligibleLines.forEach((line, i) => {
        const pricedLine = pricedLines.find((l) => l.id === line.id);
        if (pricedLine) pricedLine.lineDiscount = splits[i];
      });
    } else if (coupon.discountType === "FLAT") {
      // Cap flat discount at subtotal
      discountMinor = Math.min(coupon.value, subtotalMinor);

      // Split across all lines proportionally
      const weights = pricedLines.map((l) => l.lineSubtotal);
      const splits = allocate(discountMinor, weights);
      pricedLines.forEach((line, i) => {
        line.lineDiscount = splits[i];
      });
    }

    couponResult = {
      id: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      value: coupon.value,
      discountMinor,
    };
  }

  // ── 4. TAX ─────────────────────────────────────
  // taxable = lineSubtotal - lineDiscount
  // tax     = roundHalfUp(taxable * taxRateBp / 10000)
  // Prices are tax-exclusive per spec (DEC-02)
  let taxMinor = 0;

  pricedLines.forEach((line) => {
    const taxable = line.lineSubtotal - line.lineDiscount;

    // Find tax rate for this line's category or fall back to default
    const taxEntry = taxRates.find(
      (t) => t.categoryId === line.product?.category?.id
    ) ?? taxRates.find((t) => t.categoryId === null);

    const taxRateBp = taxEntry?.rateBp ?? 0; // basis points (1800 = 18%)
    const lineTax = roundHalfUp((taxable * taxRateBp) / 10000);

    line.lineTax = lineTax;
    taxMinor += lineTax;
  });

  // ── 5. SHIPPING ────────────────────────────────
  // Group lines by sellerId, calculate per-seller shipping, then sum
  const sellerGroups = new Map();

  pricedLines.forEach((line) => {
    const sellerId = line.product?.sellerId ?? "unknown";
    if (!sellerGroups.has(sellerId)) {
      sellerGroups.set(sellerId, []);
    }
    sellerGroups.get(sellerId).push(line);
  });

  let shippingMinor = 0;

  sellerGroups.forEach((groupLines, sellerId) => {
    const groupSubtotal = groupLines.reduce(
      (sum, l) => sum + l.lineSubtotal - l.lineDiscount,
      0
    );
    shippingMinor += calculateGroupShipping(
      groupLines,
      groupSubtotal,
      shippingRules,
      pincode
    );
  });

  // ── 6. GRAND TOTAL ─────────────────────────────
  // grandTotal = sum(taxable per line) + tax + shipping
  const taxableTotal = pricedLines.reduce(
    (sum, l) => sum + l.lineSubtotal - l.lineDiscount,
    0
  );
  const grandTotalMinor = taxableTotal + taxMinor + shippingMinor;

  // ── 7. PRICING HASH ────────────────────────────
  // HMAC(secret, canonical totals + line ids + coupon code)
  // Used by checkout confirm to detect drift since preview.
  const lineIds = pricedLines.map((l) => l.id).sort().join(",");
  const couponCode = coupon?.code ?? "";
  const canonical = [
    subtotalMinor,
    discountMinor,
    shippingMinor,
    taxMinor,
    grandTotalMinor,
    lineIds,
    couponCode,
  ].join("|");

  const pricingHash = crypto
    .createHmac("sha256", pricingSecret || "default-secret")
    .update(canonical)
    .digest("hex");

  return {
    lines: pricedLines,
    subtotalMinor,
    discountMinor,
    shippingMinor,
    taxMinor,
    grandTotalMinor,
    currency: "INR",
    coupon: couponResult,
    pricingHash,
    warnings,
  };
}
