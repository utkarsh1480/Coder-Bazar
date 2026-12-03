import {
  getAddressesService,
  getAddressByIdService,
  createAddressService,
  updateAddressService,
  deleteAddressService,
} from "./address.service.js";

import {
  createAddressSchema,
  updateAddressSchema,
} from "./address.validation.js";

// ─────────────────────────────────────────────
// GET ALL ADDRESSES
// ─────────────────────────────────────────────

/**
 * GET /api/addresses
 * Returns all saved addresses for the current user.
 */
export async function getAddressesController(req, res, next) {
  try {
    const addresses = await getAddressesService(req.user.sub);

    res.status(200).json({
      success: true,
      data: { addresses },
    });
  } catch (error) {
    next(error);
  }
}

// ─────────────────────────────────────────────
// GET SINGLE ADDRESS
// ─────────────────────────────────────────────

/**
 * GET /api/addresses/:addressId
 * Returns a single address that belongs to the current user.
 */
export async function getAddressByIdController(req, res, next) {
  try {
    const address = await getAddressByIdService(
      req.user.sub,
      req.params.addressId
    );

    res.status(200).json({
      success: true,
      data: { address },
    });
  } catch (error) {
    next(error);
  }
}

// ─────────────────────────────────────────────
// CREATE ADDRESS
// ─────────────────────────────────────────────

/**
 * POST /api/addresses
 * Creates a new address for the current user.
 */
export async function createAddressController(req, res, next) {
  try {
    const result = createAddressSchema.safeParse(req.body);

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

    const address = await createAddressService(
      req.user.sub,
      result.data
    );

    res.status(201).json({
      success: true,
      data: { address },
    });
  } catch (error) {
    next(error);
  }
}

// ─────────────────────────────────────────────
// UPDATE ADDRESS
// ─────────────────────────────────────────────

/**
 * PATCH /api/addresses/:addressId
 * Updates an existing address belonging to the current user.
 */
export async function updateAddressController(req, res, next) {
  try {
    const result = updateAddressSchema.safeParse(req.body);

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

    const address = await updateAddressService(
      req.user.sub,
      req.params.addressId,
      result.data
    );

    res.status(200).json({
      success: true,
      data: { address },
    });
  } catch (error) {
    next(error);
  }
}

// ─────────────────────────────────────────────
// DELETE ADDRESS
// ─────────────────────────────────────────────

/**
 * DELETE /api/addresses/:addressId
 * Deletes an address belonging to the current user.
 */
export async function deleteAddressController(req, res, next) {
  try {
    const result = await deleteAddressService(
      req.user.sub,
      req.params.addressId
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
