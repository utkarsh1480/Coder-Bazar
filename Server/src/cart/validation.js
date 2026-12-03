import { z } from "zod";

/**
 * POST /api/cart/items
 * Add a product to the cart.
 */
export const addItemSchema = z.object({
  productId: z
    .string()
    .uuid("Invalid product ID"),

  quantity: z
    .int("Quantity must be an integer")
    .min(1, "Quantity must be at least 1")
    .max(10, "Quantity cannot exceed 10"),
}).strict();


/**
 * PATCH /api/cart/items/:itemId
 * Update quantity of an existing cart line.
 */
export const updateItemSchema = z.object({
  quantity: z
    .int("Quantity must be an integer")
    .min(1, "Quantity must be at least 1")
    .max(10, "Quantity cannot exceed 10"),
}).strict();


/**
 * POST /api/checkout/preview
 * Get a priced summary before placing the order.
 */
export const checkoutPreviewSchema = z.object({
  addressId: z
    .string()
    .uuid("Invalid address ID")
    .optional(),

  couponCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(1)
    .max(50)
    .optional(),
}).strict();


/**
 * POST /api/checkout
 * Confirm and place the order.
 * Idempotency-Key is read from the request header — not validated here.
 */
export const checkoutConfirmSchema = z.object({
  addressId: z
    .string()
    .uuid("Invalid address ID"),

  couponCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(1)
    .max(50)
    .optional(),

  // Client sends this only as a staleness check.
  // Server always recalculates; mismatch → 409 PRICE_CHANGED.
  expectedTotalMinor: z
    .int("Expected total must be an integer")
    .nonnegative("Expected total must be non-negative")
    .optional(),
}).strict();
