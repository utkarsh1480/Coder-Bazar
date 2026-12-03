import apiClient from "./apiclient.js";

const checkoutService = {
  /**
   * POST /api/checkout/preview
   * Returns a priced summary — subtotal, discount, tax, shipping, grandTotal.
   * No DB writes. Safe to call multiple times.
   *
   * @param {{ addressId?: string, couponCode?: string }} data
   */
  preview: async (data = {}) => {
    const response = await apiClient.post("/checkout/preview", data);
    return response.data;
  },

  /**
   * POST /api/checkout
   * Places the order atomically.
   * Requires a stable idempotency key generated client-side.
   *
   * @param {string} idempotencyKey   UUID kept in sessionStorage
   * @param {{ addressId: string, couponCode?: string, expectedTotalMinor?: number }} data
   */
  confirm: async (idempotencyKey, data) => {
    const response = await apiClient.post("/checkout", data, {
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
    });
    return response.data;
  },
};

export default checkoutService;
