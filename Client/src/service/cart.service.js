import apiClient from "./apiclient.js";

const cartService = {
  /**
   * GET /api/cart
   * Returns hydrated cart lines with live pricing and availability.
   */
  getCart: async () => {
    const response = await apiClient.get("/cart");
    return response.data;
  },

  /**
   * POST /api/cart/items
   * Adds a product to the cart or increments quantity.
   */
  addItem: async (productId, quantity = 1) => {
    const response = await apiClient.post("/cart/items", {
      productId,
      quantity,
    });
    return response.data;
  },

  /**
   * PATCH /api/cart/items/:itemId
   * Updates the quantity of a cart line.
   */
  updateItem: async (itemId, quantity) => {
    const response = await apiClient.patch(`/cart/items/${itemId}`, {
      quantity,
    });
    return response.data;
  },

  /**
   * DELETE /api/cart/items/:itemId
   * Removes a line from the cart. Always 204.
   */
  removeItem: async (itemId) => {
    await apiClient.delete(`/cart/items/${itemId}`);
  },
};

export default cartService;
