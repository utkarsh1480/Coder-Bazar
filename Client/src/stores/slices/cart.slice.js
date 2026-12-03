import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  // Number of available items in the cart — drives the navbar badge
  count: 0,
};

const cartSlice = createSlice({
  name: "cart",
  initialState,

  reducers: {
    /**
     * Set the cart item count.
     * Called after fetch, add, remove operations in CartDrawer.
     */
    setCartCount: (state, action) => {
      state.count = action.payload;
    },

    /**
     * Reset cart count to 0.
     * Called on logout or after order is placed.
     */
    clearCartCount: (state) => {
      state.count = 0;
    },
  },
});

export const { setCartCount, clearCartCount } = cartSlice.actions;
export default cartSlice.reducer;
