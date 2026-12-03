import prisma from "../lib/prisma.js";

// ─────────────────────────────────────────────
// VALIDATE COUPON (preview — no DB writes)
// ─────────────────────────────────────────────

/**
 * Fetches a coupon by code and checks all DB-side constraints:
 * active, dates, usageLimit, perUserLimit.
 *
 * Does NOT write anything — safe to call from checkout preview.
 * Pure eligibility logic (category/seller filters, minOrder) is
 * handled inside PricingService.priceCart().
 *
 * Returns the coupon row on success.
 * Throws with error.code = "COUPON_INVALID" and details.reason on failure.
 *
 * @param {string} code    uppercase coupon code
 * @param {string} userId  current user id
 */
export async function validateCouponService(code, userId) {
  const coupon = await prisma.Coupon.findUnique({
    where: { code: code.toUpperCase() },
  });

  if (!coupon) {
    const error = new Error("Coupon not found");
    error.statusCode = 422;
    error.code = "COUPON_INVALID";
    error.details = { reason: "NOT_FOUND" };
    throw error;
  }

  if (!coupon.active) {
    const error = new Error("Coupon is no longer active");
    error.statusCode = 422;
    error.code = "COUPON_INVALID";
    error.details = { reason: "NOT_FOUND" };
    throw error;
  }

  const now = new Date();

  if (new Date(coupon.startsAt) > now) {
    const error = new Error("Coupon has not started yet");
    error.statusCode = 422;
    error.code = "COUPON_INVALID";
    error.details = { reason: "NOT_STARTED" };
    throw error;
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
    const error = new Error("Coupon has expired");
    error.statusCode = 422;
    error.code = "COUPON_INVALID";
    error.details = { reason: "EXPIRED" };
    throw error;
  }

  // Global usage limit
  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    const error = new Error("Coupon usage limit has been reached");
    error.statusCode = 422;
    error.code = "COUPON_INVALID";
    error.details = { reason: "USAGE_LIMIT_REACHED" };
    throw error;
  }

  // Per-user limit
  if (
    coupon.perUserLimit !== null &&
    coupon.perUserLimit !== undefined
  ) {
    const userUseCount = await prisma.CouponRedemption.count({
      where: {
        couponId: coupon.id,
        userId,
        status: "APPLIED",
      },
    });

    if (userUseCount >= coupon.perUserLimit) {
      const error = new Error("You have reached the per-user limit for this coupon");
      error.statusCode = 422;
      error.code = "COUPON_INVALID";
      error.details = { reason: "PER_USER_LIMIT" };
      throw error;
    }
  }

  return coupon;
}

// ─────────────────────────────────────────────
// REDEEM COUPON (inside checkout transaction)
// ─────────────────────────────────────────────

/**
 * Records a coupon redemption and increments the global usedCount.
 * Must be called INSIDE an existing Prisma transaction (tx).
 *
 * @param {object} tx           Prisma transaction client
 * @param {object} coupon       coupon row from validateCouponService
 * @param {string} userId
 * @param {string} orderId
 * @param {number} amountMinor  actual discount amount applied
 */
export async function redeemCouponService(
  tx,
  coupon,
  userId,
  orderId,
  amountMinor
) {
  // Create redemption record
  await tx.CouponRedemption.create({
    data: {
      couponId: coupon.id,
      userId,
      orderId,
      amountMinor,
      status: "APPLIED",
    },
  });

  // Increment global usedCount atomically
  await tx.Coupon.update({
    where: { id: coupon.id },
    data: { usedCount: { increment: 1 } },
  });
}

// ─────────────────────────────────────────────
// RELEASE COUPON (on payment failure / order cancel)
// ─────────────────────────────────────────────

/**
 * Marks a coupon redemption as RELEASED and decrements usedCount.
 * Called when an order is cancelled or payment fails.
 *
 * @param {string} orderId
 * @param {string} userId
 */
export async function releaseCouponService(orderId, userId) {
  const redemption = await prisma.CouponRedemption.findFirst({
    where: {
      orderId,
      userId,
      status: "APPLIED",
    },
    select: {
      id: true,
      couponId: true,
    },
  });

  // No active redemption for this order — nothing to release
  if (!redemption) return;

  await prisma.$transaction(async (tx) => {
    await tx.CouponRedemption.update({
      where: { id: redemption.id },
      data: { status: "RELEASED" },
    });

    // Decrement usedCount but never go below 0
    await tx.Coupon.update({
      where: { id: redemption.couponId },
      data: {
        usedCount: { decrement: 1 },
      },
    });
  });
}
