import { z } from "zod";

const addressFields = {
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),

  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),

  line1: z
    .string()
    .trim()
    .min(3, "Address line 1 is required")
    .max(200, "Address line 1 is too long"),

  line2: z
    .string()
    .trim()
    .max(200, "Address line 2 is too long")
    .optional(),

  city: z
    .string()
    .trim()
    .min(2, "City is required")
    .max(100, "City is too long"),

  state: z
    .string()
    .trim()
    .min(2, "State is required")
    .max(100, "State is too long"),

  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Pincode must be a 6-digit number"),

  country: z
    .string()
    .trim()
    .length(2, "Country must be a 2-letter ISO code")
    .toUpperCase()
    .default("IN"),

  isDefault: z
    .boolean()
    .default(false),
};

/**
 * POST /api/addresses
 * Create a new address.
 */
export const createAddressSchema = z
  .object(addressFields)
  .strict();

/**
 * PATCH /api/addresses/:addressId
 * Update an existing address — all fields optional.
 */
export const updateAddressSchema = z
  .object({
    name: addressFields.name.optional(),
    phone: addressFields.phone.optional(),
    line1: addressFields.line1.optional(),
    line2: addressFields.line2,
    city: addressFields.city.optional(),
    state: addressFields.state.optional(),
    pincode: addressFields.pincode.optional(),
    country: z
      .string()
      .trim()
      .length(2, "Country must be a 2-letter ISO code")
      .toUpperCase()
      .optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).some((k) => data[k] !== undefined),
    { message: "At least one field is required" }
  );
