import {
  checkoutPreviewService,
  checkoutConfirmService,
} from "./checkout.service.js";

import {
  checkoutPreviewSchema,
  checkoutConfirmSchema,
} from "../cart/validation.js";

// ─────────────────────────────────────────────
// CHECKOUT PREVIEW
// ─────────────────────────────────────────────

/**
 * POST /api/checkout/preview
 * Returns a priced summary (subtotal, discount, tax, shipping, grandTotal).
 * No DB writes — safe to call multiple times.
 */
export async function checkoutPreviewController(req, res, next) {
  try {
    const result = checkoutPreviewSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { addressId, couponCode } = result.data;

    const { priced, warnings } = await checkoutPreviewService(
      req.user.sub,
      addressId ?? null,
      couponCode ?? null
    );

    res.status(200).json({
      success: true,
      data: {
        subtotalMinor: priced.subtotalMinor,
        discountMinor: priced.discountMinor,
        shippingMinor: priced.shippingMinor,
        taxMinor: priced.taxMinor,
        grandTotalMinor: priced.grandTotalMinor,
        currency: priced.currency,
        coupon: priced.coupon,
        pricingHash: priced.pricingHash,
        lines: priced.lines,
        warnings,
      },
    });
  } catch (error) {
    if (error.code === "CART_EMPTY") {
      return res.status(422).json({
        success: false,
        message: error.message,
        code: "CART_EMPTY",
      });
    }

    if (error.code === "COUPON_INVALID") {
      return res.status(422).json({
        success: false,
        message: error.message,
        code: "COUPON_INVALID",
        details: error.details,
      });
    }

    if (error.code === "ITEM_UNAVAILABLE") {
      return res.status(409).json({
        success: false,
        message: error.message,
        code: "ITEM_UNAVAILABLE",
      });
    }

    next(error);
  }
}

// ─────────────────────────────────────────────
// CHECKOUT CONFIRM
// ─────────────────────────────────────────────

/**
 * POST /api/checkout
 * Places the order atomically.
 *
 * Requires header: Idempotency-Key  (UUID generated client-side)
 * Body: { addressId, couponCode?, expectedTotalMinor? }
 */
export async function checkoutConfirmController(req, res, next) {
  try {
    // ── Validate Idempotency-Key header ──────────
    const idempotencyKey = req.headers["idempotency-key"];

    if (!idempotencyKey || typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
      return res.status(400).json({
        success: false,
        message: "Idempotency-Key header is required",
        code: "MISSING_IDEMPOTENCY_KEY",
      });
    }

    // ── Validate body ────────────────────────────
    const result = checkoutConfirmSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const data = await checkoutConfirmService(
      req.user.sub,
      idempotencyKey.trim(),
      result.data
    );

    res.status(201).json({
      success: true,
      data: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        totals: data.totals,
        reservationExpiresAt: data.reservationExpiresAt,
      },
    });
  } catch (error) {
    if (error.code === "CART_EMPTY") {
      return res.status(422).json({
        success: false,
        message: error.message,
        code: "CART_EMPTY",
      });
    }

    if (error.code === "PRICE_CHANGED") {
      return res.status(409).json({
        success: false,
        message: error.message,
        code: "PRICE_CHANGED",
        details: error.details,
      });
    }

    if (error.code === "COUPON_INVALID") {
      return res.status(422).json({
        success: false,
        message: error.message,
        code: "COUPON_INVALID",
        details: error.details,
      });
    }

    if (error.code === "ITEM_UNAVAILABLE") {
      return res.status(409).json({
        success: false,
        message: error.message,
        code: "ITEM_UNAVAILABLE",
        details: error.details,
      });
    }

    if (error.code === "INSUFFICIENT_STOCK") {
      return res.status(409).json({
        success: false,
        message: error.message,
        code: "INSUFFICIENT_STOCK",
        details: error.details,
      });
    }

    next(error);
  }
}
