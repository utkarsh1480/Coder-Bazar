import prisma from "../lib/prisma.js";

// ─────────────────────────────────────────────
// GET ALL ADDRESSES
// ─────────────────────────────────────────────

/**
 * Returns all saved addresses for a user.
 * Default address is listed first.
 * @param {string} userId
 */
export async function getAddressesService(userId) {
  const addresses = await prisma.Address.findMany({
    where: { userId },
    orderBy: [
      { isDefault: "desc" },
      { createdAt: "asc" },
    ],
    select: {
      id: true,
      name: true,
      phone: true,
      line1: true,
      line2: true,
      city: true,
      state: true,
      pincode: true,
      country: true,
      isDefault: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return addresses;
}

// ─────────────────────────────────────────────
// GET SINGLE ADDRESS
// ─────────────────────────────────────────────

/**
 * Returns a single address that belongs to the user.
 * @param {string} userId
 * @param {string} addressId
 */
export async function getAddressByIdService(userId, addressId) {
  const address = await prisma.Address.findFirst({
    where: { id: addressId, userId },
    select: {
      id: true,
      name: true,
      phone: true,
      line1: true,
      line2: true,
      city: true,
      state: true,
      pincode: true,
      country: true,
      isDefault: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!address) {
    const error = new Error("Address not found");
    error.statusCode = 404;
    throw error;
  }

  return address;
}

// ─────────────────────────────────────────────
// CREATE ADDRESS
// ─────────────────────────────────────────────

/**
 * Creates a new address for the user.
 * If isDefault is true, demotes all other addresses first.
 * If this is the user's first address it becomes the default automatically.
 * @param {string} userId
 * @param {object} data  validated address fields
 */
export async function createAddressService(userId, data) {
  const existingCount = await prisma.Address.count({
    where: { userId },
  });

  // First address always becomes the default
  const shouldBeDefault = data.isDefault || existingCount === 0;

  return prisma.$transaction(async (tx) => {
    if (shouldBeDefault) {
      // Demote any existing default
      await tx.Address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const address = await tx.Address.create({
      data: {
        userId,
        name: data.name,
        phone: data.phone,
        line1: data.line1,
        line2: data.line2 ?? null,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        country: data.country ?? "IN",
        isDefault: shouldBeDefault,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        line1: true,
        line2: true,
        city: true,
        state: true,
        pincode: true,
        country: true,
        isDefault: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return address;
  });
}

// ─────────────────────────────────────────────
// UPDATE ADDRESS
// ─────────────────────────────────────────────

/**
 * Updates an existing address.
 * If isDefault is set to true, demotes all other addresses first.
 * @param {string} userId
 * @param {string} addressId
 * @param {object} data  validated partial address fields
 */
export async function updateAddressService(userId, addressId, data) {
  const existing = await prisma.Address.findFirst({
    where: { id: addressId, userId },
    select: { id: true },
  });

  if (!existing) {
    const error = new Error("Address not found");
    error.statusCode = 404;
    throw error;
  }

  return prisma.$transaction(async (tx) => {
    if (data.isDefault === true) {
      await tx.Address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const updated = await tx.Address.update({
      where: { id: addressId },
      data,
      select: {
        id: true,
        name: true,
        phone: true,
        line1: true,
        line2: true,
        city: true,
        state: true,
        pincode: true,
        country: true,
        isDefault: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return updated;
  });
}

// ─────────────────────────────────────────────
// DELETE ADDRESS
// ─────────────────────────────────────────────

/**
 * Deletes an address.
 * If the deleted address was the default, promotes the oldest
 * remaining address to default automatically.
 * @param {string} userId
 * @param {string} addressId
 */
export async function deleteAddressService(userId, addressId) {
  const address = await prisma.Address.findFirst({
    where: { id: addressId, userId },
    select: { id: true, isDefault: true },
  });

  if (!address) {
    const error = new Error("Address not found");
    error.statusCode = 404;
    throw error;
  }

  await prisma.$transaction(async (tx) => {
    await tx.Address.delete({ where: { id: addressId } });

    // If we deleted the default, promote the next oldest
    if (address.isDefault) {
      const next = await tx.Address.findFirst({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });

      if (next) {
        await tx.Address.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }
  });

  return { message: "Address deleted successfully" };
}

// ─────────────────────────────────────────────
// ADDRESS SNAPSHOT  (used by checkout)
// ─────────────────────────────────────────────

/**
 * Produces an immutable address snapshot for order storage.
 * Verifies the address belongs to the user before snapshotting.
 * @param {string} userId
 * @param {string} addressId
 * @returns {object} plain snapshot — safe to store in Order.addressSnapshot
 */
export async function getAddressSnapshotService(userId, addressId) {
  const address = await prisma.Address.findFirst({
    where: { id: addressId, userId },
    select: {
      id: true,
      name: true,
      phone: true,
      line1: true,
      line2: true,
      city: true,
      state: true,
      pincode: true,
      country: true,
    },
  });

  if (!address) {
    const error = new Error("Address not found");
    error.statusCode = 404;
    throw error;
  }

  // Return a plain object — no Prisma metadata, safe to freeze in JSON
  return { ...address };
}
