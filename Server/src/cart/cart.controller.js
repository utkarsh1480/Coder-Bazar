import {
  getCartService,
  addItemService,
  updateItemService,
  removeItemService,
} from "./cart.services.js";

import {
  addItemSchema,
  updateItemSchema,
} from "./validation.js";

// ─────────────────────────────────────────────
// GET CART
// ─────────────────────────────────────────────

/**
 * GET /api/cart
 * Returns the user's cart hydrated with live product data.
 */
export async function getCartController(req, res, next) {
  try {
    const result = await getCartService(req.user.sub);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// ─────────────────────────────────────────────
// ADD ITEM
// ─────────────────────────────────────────────

/**
 * POST /api/cart/items
 * Adds a product to the cart or increments quantity.
 */
export async function addItemController(req, res, next) {
  try {
    const result = addItemSchema.safeParse(req.body);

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

    const item = await addItemService(req.user.sub, result.data);

    res.status(201).json({
      success: true,
      data: { item },
    });
  } catch (error) {
    // Map known business error codes to spec-defined HTTP codes
    if (error.code === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: error.message,
        code: "NOT_FOUND",
      });
    }

    if (error.code === "INVALID_QUANTITY") {
      return res.status(422).json({
        success: false,
        message: error.message,
        code: "INVALID_QUANTITY",
      });
    }

    if (error.code === "CART_FULL") {
      return res.status(422).json({
        success: false,
        message: error.message,
        code: "CART_FULL",
      });
    }

    next(error);
  }
}

// ─────────────────────────────────────────────
// UPDATE ITEM
// ─────────────────────────────────────────────

/**
 * PATCH /api/cart/items/:itemId
 * Updates the quantity of a cart line.
 */
export async function updateItemController(req, res, next) {
  try {
    const result = updateItemSchema.safeParse(req.body);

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

    const item = await updateItemService(
      req.user.sub,
      req.params.itemId,
      result.data.quantity
    );

    res.status(200).json({
      success: true,
      data: { item },
    });
  } catch (error) {
    if (error.code === "INVALID_QUANTITY") {
      return res.status(422).json({
        success: false,
        message: error.message,
        code: "INVALID_QUANTITY",
      });
    }

    next(error);
  }
}

// ─────────────────────────────────────────────
// REMOVE ITEM
// ─────────────────────────────────────────────

/**
 * DELETE /api/cart/items/:itemId
 * Removes a line from the cart. Idempotent — always 204.
 */
export async function removeItemController(req, res, next) {
  try {
    await removeItemService(req.user.sub, req.params.itemId);

    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
