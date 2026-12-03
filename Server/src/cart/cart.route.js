import express from "express";
import {
  getCartController,
  addItemController,
  updateItemController,
  removeItemController,
} from "./cart.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const cartRouter = express.Router();

/**
 * @route   GET /api/cart
 * @desc    Get current user's cart hydrated with live product data
 * @access  Private
 */
cartRouter.get("/", requireAuth, getCartController);

/**
 * @route   POST /api/cart/items
 * @desc    Add a product to the cart or increment its quantity
 * @access  Private
 */
cartRouter.post("/items", requireAuth, addItemController);

/**
 * @route   PATCH /api/cart/items/:itemId
 * @desc    Update quantity of a cart line
 * @access  Private
 */
cartRouter.patch("/items/:itemId", requireAuth, updateItemController);

/**
 * @route   DELETE /api/cart/items/:itemId
 * @desc    Remove a line from the cart (idempotent)
 * @access  Private
 */
cartRouter.delete("/items/:itemId", requireAuth, removeItemController);

export default cartRouter;
