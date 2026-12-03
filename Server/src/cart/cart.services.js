import prisma from "../lib/prisma.js";

const CART_LINE_LIMIT = 50;
const MAX_QTY_PER_LINE = 10;

// ─────────────────────────────────────────────
// INTERNAL HELPER
// ─────────────────────────────────────────────

/**
 * Finds the user's cart or creates one if it doesn't exist yet.
 * @param {string} userId
 */
async function getOrCreateCart(userId) {
  let cart = await prisma.Cart.findUnique({
    where: { userId },
    include: { items: true },
  });

  if (!cart) {
    cart = await prisma.Cart.create({
      data: { userId },
      include: { items: true },
    });
  }

  return cart;
}

// ─────────────────────────────────────────────
// GET CART — hydrated with live product data
// ─────────────────────────────────────────────

/**
 * Returns the cart with each line hydrated with live listing data,
 * unitPriceMinor, available flag, maxQty, and any warnings.
 * @param {string} userId
 */
export async function getCartService(userId) {
  const cart = await getOrCreateCart(userId);

  if (cart.items.length === 0) {
    return { items: [], warnings: [] };
  }

  const productIds = cart.items.map((item) => item.productId);

  const listings = await prisma.Listing.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      title: true,
      price: true,
      city: true,
      sellerId: true,
      images: {
        select: { url: true },
        take: 1,
      },
      category: {
        select: { id: true, name: true },
      },
    },
  });

  const listingMap = new Map(listings.map((l) => [l.id, l]));
  const warnings = [];

  const hydratedItems = cart.items.map((item) => {
    const listing = listingMap.get(item.productId);

    // Product was deleted or is no longer available
    if (!listing) {
      warnings.push({
        itemId: item.id,
        productId: item.productId,
        reason: "ITEM_UNAVAILABLE",
      });

      return {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        addedAt: item.addedAt,
        available: false,
        unitPriceMinor: null,
        maxQty: 0,
        product: null,
      };
    }

    // price is a Decimal from Prisma — convert to integer minor units (paise)
    const unitPriceMinor = Math.round(Number(listing.price) * 100);
    const maxQty = MAX_QTY_PER_LINE;
    const available = true;

    // Warn if the cart qty exceeds current maxQty
    if (item.quantity > maxQty) {
      warnings.push({
        itemId: item.id,
        productId: item.productId,
        reason: "QUANTITY_CAPPED",
        cappedTo: maxQty,
      });
    }

    return {
      id: item.id,
      productId: item.productId,
      quantity: item.quantity,
      addedAt: item.addedAt,
      available,
      unitPriceMinor,
      maxQty,
      product: {
        id: listing.id,
        title: listing.title,
        city: listing.city,
        sellerId: listing.sellerId,
        image: listing.images[0]?.url ?? null,
        category: listing.category,
      },
    };
  });

  return { items: hydratedItems, warnings };
}

// ─────────────────────────────────────────────
// ADD ITEM
// ─────────────────────────────────────────────

/**
 * Adds a product to the cart or increments its quantity.
 * Enforces the 50-line cap and per-line qty limit.
 * @param {string} userId
 * @param {{ productId: string, quantity: number }} data
 */
export async function addItemService(userId, data) {
  const { productId, quantity } = data;

  // Verify the listing exists
  const listing = await prisma.Listing.findUnique({
    where: { id: productId },
    select: { id: true, price: true },
  });

  if (!listing) {
    const error = new Error("Product not found");
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }

  const cart = await getOrCreateCart(userId);

  // Check if this product is already in the cart
  const existingItem = cart.items.find(
    (item) => item.productId === productId
  );

  if (existingItem) {
    const newQty = existingItem.quantity + quantity;

    if (newQty > MAX_QTY_PER_LINE) {
      const error = new Error(
        `Quantity cannot exceed ${MAX_QTY_PER_LINE} per item`
      );
      error.statusCode = 422;
      error.code = "INVALID_QUANTITY";
      throw error;
    }

    const updatedItem = await prisma.CartItem.update({
      where: { id: existingItem.id },
      data: { quantity: newQty },
    });

    return updatedItem;
  }

  // New line — enforce 50-line cap
  if (cart.items.length >= CART_LINE_LIMIT) {
    const error = new Error(
      `Cart cannot have more than ${CART_LINE_LIMIT} distinct items`
    );
    error.statusCode = 422;
    error.code = "CART_FULL";
    throw error;
  }

  if (quantity > MAX_QTY_PER_LINE) {
    const error = new Error(
      `Quantity cannot exceed ${MAX_QTY_PER_LINE} per item`
    );
    error.statusCode = 422;
    error.code = "INVALID_QUANTITY";
    throw error;
  }

  const newItem = await prisma.CartItem.create({
    data: {
      cartId: cart.id,
      productId,
      quantity,
    },
  });

  // Touch cart updatedAt
  await prisma.Cart.update({
    where: { id: cart.id },
    data: { updatedAt: new Date() },
  });

  return newItem;
}

// ─────────────────────────────────────────────
// UPDATE ITEM
// ─────────────────────────────────────────────

/**
 * Updates the quantity of a cart line.
 * Verifies the line belongs to the user's own cart.
 * @param {string} userId
 * @param {string} itemId
 * @param {number} quantity
 */
export async function updateItemService(userId, itemId, quantity) {
  const cart = await prisma.Cart.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!cart) {
    const error = new Error("Cart not found");
    error.statusCode = 404;
    throw error;
  }

  const item = await prisma.CartItem.findUnique({
    where: { id: itemId },
    select: { id: true, cartId: true },
  });

  if (!item || item.cartId !== cart.id) {
    const error = new Error("Item not found in your cart");
    error.statusCode = 404;
    throw error;
  }

  if (quantity < 1 || quantity > MAX_QTY_PER_LINE) {
    const error = new Error(
      `Quantity must be between 1 and ${MAX_QTY_PER_LINE}`
    );
    error.statusCode = 422;
    error.code = "INVALID_QUANTITY";
    throw error;
  }

  const updatedItem = await prisma.CartItem.update({
    where: { id: itemId },
    data: { quantity },
  });

  return updatedItem;
}

// ─────────────────────────────────────────────
// REMOVE ITEM
// ─────────────────────────────────────────────

/**
 * Removes a line from the cart.
 * Idempotent — if the line is already gone, returns quietly (204).
 * @param {string} userId
 * @param {string} itemId
 */
export async function removeItemService(userId, itemId) {
  const cart = await prisma.Cart.findUnique({
    where: { userId },
    select: { id: true },
  });

  // No cart at all — treat as already removed
  if (!cart) return;

  const item = await prisma.CartItem.findUnique({
    where: { id: itemId },
    select: { id: true, cartId: true },
  });

  // Item missing or belongs to another cart — idempotent, do nothing
  if (!item || item.cartId !== cart.id) return;

  await prisma.CartItem.delete({
    where: { id: itemId },
  });

  // Touch cart updatedAt
  await prisma.Cart.update({
    where: { id: cart.id },
    data: { updatedAt: new Date() },
  });
}
