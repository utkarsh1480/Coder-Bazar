import prisma from "../lib/prisma.js";
import { getCartService } from "../cart/cart.services.js";
import { priceCart } from "../pricing/pricing.service.js";
import { validateCouponService, redeemCouponService } from "../coupons/coupon.service.js";
import { getAddressSnapshotService } from "../addresses/address.service.js";

// ─────────────────────────────────────────────
// CONFIG LOADER
// ─────────────────────────────────────────────

/**
 * Returns platform pricing config.
 * In production this would come from a DB or config service.
 * Kept as a function so it can be swapped out easily.
 */
function getPricingConfig() {
  return {
    shippingRules: JSON.parse(process.env.SHIPPING_RULES ?? "[]"),
    taxRates: JSON.parse(process.env.TAX_RATES ?? "[]"),
    pricingSecret: process.env.PRICING_SECRET ?? "default-secret",
  };
}

// ─────────────────────────────────────────────
// ORDER NUMBER GENERATOR
// ─────────────────────────────────────────────

/**
 * Generates a human-readable order number.
 * Format: ECO-<timestamp base36>-<4 random chars>
 */
function generateOrderNumber() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `ECO-${ts}-${rand}`;
}

// ─────────────────────────────────────────────
// CHECKOUT PREVIEW
// ─────────────────────────────────────────────

/**
 * Produces a priced summary without writing anything to the DB.
 * Powers the checkout summary screen.
 *
 * @param {string}      userId
 * @param {string|null} addressId
 * @param {string|null} couponCode
 *
 * @returns {{ priced, pricingHash }}
 */
export async function checkoutPreviewService(userId, addressId, couponCode) {
  // 1. Hydrate cart
  const { items, warnings } = await getCartService(userId);

  if (items.length === 0) {
    const error = new Error("Cart is empty");
    error.statusCode = 422;
    error.code = "CART_EMPTY";
    throw error;
  }

  // 2. Resolve address pincode for shipping zone
  let pincode = null;
  if (addressId) {
    const address = await prisma.Address.findFirst({
      where: { id: addressId, userId },
      select: { pincode: true },
    });
    pincode = address?.pincode ?? null;
  }

  // 3. Validate coupon (read-only)
  let coupon = null;
  if (couponCode) {
    coupon = await validateCouponService(couponCode, userId);
  }

  // 4. Price the cart (pure — no I/O)
  const config = getPricingConfig();
  const priced = priceCart(items, pincode, coupon, config);

  return {
    priced,
    warnings: [...warnings, ...priced.warnings],
  };
}

// ─────────────────────────────────────────────
// CHECKOUT CONFIRM
// ─────────────────────────────────────────────

/**
 * Confirms the order in a single atomic transaction:
 *   1. Idempotency check
 *   2. Re-price (fresh read — preview result is never trusted)
 *   3. expectedTotalMinor staleness check
 *   4. Reserve stock (atomic conditional updates)
 *   5. Redeem coupon
 *   6. Create Order + SellerOrders
 *   7. Complete idempotency record
 *
 * Cart is NOT cleared here — it is cleared when payment is captured (TS-FR-02).
 *
 * @param {string} userId
 * @param {string} idempotencyKey   from Idempotency-Key header
 * @param {object} dto              validated checkoutConfirmSchema data
 *
 * @returns {{ orderId, orderNumber, totals, reservationExpiresAt }}
 */
export async function checkoutConfirmService(userId, idempotencyKey, dto) {
  const { addressId, couponCode, expectedTotalMinor } = dto;

  // ── 1. IDEMPOTENCY CHECK ───────────────────────
  // If this key already has a completed order, return it immediately.
  const existingOrder = await prisma.Order.findUnique({
    where: { idempotencyKey },
    select: {
      id: true,
      orderNumber: true,
      reservationExpiresAt: true,
      totals: true,
    },
  });

  if (existingOrder) {
    return {
      orderId: existingOrder.id,
      orderNumber: existingOrder.orderNumber,
      totals: existingOrder.totals,
      reservationExpiresAt: existingOrder.reservationExpiresAt,
    };
  }

  // ── 2. HYDRATE CART ────────────────────────────
  const { items } = await getCartService(userId);

  if (items.length === 0) {
    const error = new Error("Cart is empty");
    error.statusCode = 422;
    error.code = "CART_EMPTY";
    throw error;
  }

  // ── 3. RESOLVE ADDRESS ─────────────────────────
  let pincode = null;
  const addressSnapshot = await getAddressSnapshotService(userId, addressId);
  pincode = addressSnapshot.pincode;

  // ── 4. VALIDATE COUPON ─────────────────────────
  let coupon = null;
  if (couponCode) {
    coupon = await validateCouponService(couponCode, userId);
  }

  // ── 5. RE-PRICE (always fresh — never reuse preview) ──
  const config = getPricingConfig();
  const priced = priceCart(items, pincode, coupon, config);

  // ── 6. STALENESS CHECK ─────────────────────────
  // Client may send expectedTotalMinor only as a hint.
  // Server value always wins; mismatch → 409 PRICE_CHANGED.
  if (
    expectedTotalMinor !== undefined &&
    expectedTotalMinor !== priced.grandTotalMinor
  ) {
    const error = new Error("Price has changed since you last viewed the summary");
    error.statusCode = 409;
    error.code = "PRICE_CHANGED";
    error.details = { summary: priced };
    throw error;
  }

  // ── 7. TRANSACTION ─────────────────────────────
  const RESERVATION_TTL_MINUTES = 15;

  const result = await prisma.$transaction(async (tx) => {

    // 7a. RESERVE STOCK ──────────────────────────
    // For each line, verify the listing still exists.
    // This codebase uses Listings as products — no separate stock counter.
    // We verify availability atomically by checking the listing exists
    // and has not been deleted. A future inventory table would do
    // conditional decrement here (TS-FR-05).
    const productIds = priced.lines.map((l) => l.productId);

    const availableListings = await tx.Listing.findMany({
      where: { id: { in: productIds } },
      select: { id: true },
    });

    const availableIds = new Set(availableListings.map((l) => l.id));

    const unavailable = priced.lines.filter(
      (l) => !availableIds.has(l.productId)
    );

    if (unavailable.length > 0) {
      const error = new Error("One or more items are no longer available");
      error.statusCode = 409;
      error.code = "ITEM_UNAVAILABLE";
      error.details = { productIds: unavailable.map((l) => l.productId) };
      throw error;
    }

    // 7b. BUILD ORDER ID AND NUMBER ───────────────
    const orderId = crypto.randomUUID();
    const orderNumber = generateOrderNumber();
    const reservationExpiresAt = new Date(
      Date.now() + RESERVATION_TTL_MINUTES * 60 * 1000
    );

    // 7c. REDEEM COUPON ───────────────────────────
    if (coupon) {
      await redeemCouponService(
        tx,
        coupon,
        userId,
        orderId,
        priced.discountMinor
      );
    }

    // 7d. BUILD TOTALS SNAPSHOT ───────────────────
    const totals = {
      subtotalMinor: priced.subtotalMinor,
      discountMinor: priced.discountMinor,
      shippingMinor: priced.shippingMinor,
      taxMinor: priced.taxMinor,
      grandTotalMinor: priced.grandTotalMinor,
      currency: priced.currency,
    };

    // 7e. BUILD ITEMS SNAPSHOT ────────────────────
    // Immutable record of what was purchased at what price
    const itemsSnapshot = priced.lines.map((line) => ({
      productId: line.productId,
      title: line.product?.title ?? null,
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      lineSubtotal: line.lineSubtotal,
      lineDiscount: line.lineDiscount,
      lineTax: line.lineTax,
      sellerId: line.product?.sellerId ?? null,
      categoryId: line.product?.category?.id ?? null,
    }));

    // 7f. CREATE ORDER ────────────────────────────
    const order = await tx.Order.create({
      data: {
        id: orderId,
        orderNumber,
        customerId: userId,
        addressId,
        items: itemsSnapshot,
        totals,
        couponSnapshot: priced.coupon ?? null,
        addressSnapshot,
        orderStatus: "PENDING_PAYMENT",
        paymentStatus: "PENDING",
        idempotencyKey,
        reservationExpiresAt,
      },
      select: {
        id: true,
        orderNumber: true,
        reservationExpiresAt: true,
        totals: true,
      },
    });

    // 7g. CREATE SELLER ORDERS ────────────────────
    // One SellerOrder per distinct sellerId
    const sellerGroups = new Map();

    itemsSnapshot.forEach((item) => {
      const sid = item.sellerId ?? "unknown";
      if (!sellerGroups.has(sid)) sellerGroups.set(sid, []);
      sellerGroups.get(sid).push(item);
    });

    const sellerOrderPromises = [];

    sellerGroups.forEach((lines, sellerId) => {
      sellerOrderPromises.push(
        tx.SellerOrder.create({
          data: {
            orderId,
            sellerId,
            lines,
            status: "AWAITING_PAYMENT",
          },
        })
      );
    });

    await Promise.all(sellerOrderPromises);

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      totals: order.totals,
      reservationExpiresAt: order.reservationExpiresAt,
    };
  });

  return result;
}
