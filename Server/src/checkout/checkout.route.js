import express from "express";
import {
  checkoutPreviewController,
  checkoutConfirmController,
} from "./checkout.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const checkoutRouter = express.Router();

/**
 * @route   POST /api/checkout/preview
 * @desc    Get a priced summary before placing the order (no DB writes)
 * @access  Private
 */
checkoutRouter.post("/preview", requireAuth, checkoutPreviewController);

/**
 * @route   POST /api/checkout
 * @desc    Confirm and place the order (atomic transaction)
 * @header  Idempotency-Key  required
 * @access  Private
 */
checkoutRouter.post("/", requireAuth, checkoutConfirmController);

export default checkoutRouter;
