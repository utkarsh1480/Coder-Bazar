import express from "express";
import {
  getAddressesController,
  getAddressByIdController,
  createAddressController,
  updateAddressController,
  deleteAddressController,
} from "./address.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const addressRouter = express.Router();

/**
 * @route   GET /api/addresses
 * @desc    Get all saved addresses for current user
 * @access  Private
 */
addressRouter.get("/", requireAuth, getAddressesController);

/**
 * @route   GET /api/addresses/:addressId
 * @desc    Get a single address by ID (owner-scoped)
 * @access  Private
 */
addressRouter.get("/:addressId", requireAuth, getAddressByIdController);

/**
 * @route   POST /api/addresses
 * @desc    Create a new address
 * @access  Private
 */
addressRouter.post("/", requireAuth, createAddressController);

/**
 * @route   PATCH /api/addresses/:addressId
 * @desc    Update an existing address
 * @access  Private
 */
addressRouter.patch("/:addressId", requireAuth, updateAddressController);

/**
 * @route   DELETE /api/addresses/:addressId
 * @desc    Delete an address
 * @access  Private
 */
addressRouter.delete("/:addressId", requireAuth, deleteAddressController);

export default addressRouter;
