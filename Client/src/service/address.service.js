import apiClient from "./apiclient.js";

const addressService = {
  /**
   * GET /api/addresses
   * Returns all saved addresses for the current user.
   */
  getAddresses: async () => {
    const response = await apiClient.get("/addresses");
    return response.data;
  },

  /**
   * GET /api/addresses/:addressId
   * Returns a single address by ID.
   */
  getAddressById: async (addressId) => {
    const response = await apiClient.get(`/addresses/${addressId}`);
    return response.data;
  },

  /**
   * POST /api/addresses
   * Creates a new address.
   */
  createAddress: async (data) => {
    const response = await apiClient.post("/addresses", data);
    return response.data;
  },

  /**
   * PATCH /api/addresses/:addressId
   * Updates an existing address.
   */
  updateAddress: async (addressId, data) => {
    const response = await apiClient.patch(`/addresses/${addressId}`, data);
    return response.data;
  },

  /**
   * DELETE /api/addresses/:addressId
   * Deletes an address.
   */
  deleteAddress: async (addressId) => {
    const response = await apiClient.delete(`/addresses/${addressId}`);
    return response.data;
  },
};

export default addressService;
