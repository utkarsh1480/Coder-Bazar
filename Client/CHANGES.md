# Frontend Changes

## TS-FR-01 — Cart & Checkout
**Date:** 2025-07-14

---

### New Services (`src/service/`)

| File | Description |
|---|---|
| `cart.service.js` | 4 methods — `getCart`, `addItem`, `updateItem`, `removeItem` |
| `address.service.js` | 5 methods — `getAddresses`, `getAddressById`, `createAddress`, `updateAddress`, `deleteAddress` |
| `checkout.service.js` | 2 methods — `preview`, `confirm` (passes `Idempotency-Key` header) |

---

### New Components (`src/components/`)

| File | Description |
|---|---|
| `cart/QuantityStepper.jsx` | +/− stepper with loading spinner, min/max enforcement |
| `cart/CartDrawer.jsx` | Slide-in cart panel — hydrated lines, quantity update, remove, subtotal, proceed to checkout |
| `checkout/AddressSelector.jsx` | Selectable saved address cards + inline new address form (React Hook Form + Zod) |
| `checkout/CouponInput.jsx` | Apply/remove coupon code, server-side error display, auto-uppercase input |

---

### New Pages (`src/pages/`)

| File | Description |
|---|---|
| `Cart.jsx` | Full cart page — line items with stepper, remove, unavailable warnings, order summary sidebar |
| `Checkout.jsx` | Two-step checkout — address selection → coupon → review & place order. Handles `PRICE_CHANGED` (409), `ITEM_UNAVAILABLE`, `COUPON_INVALID` |

---

### New Store Slice (`src/stores/slices/`)

| File | Description |
|---|---|
| `cart.slice.js` | `setCartCount(n)` and `clearCartCount()` — drives the navbar cart badge |

---

### Modified Files

| File | What changed |
|---|---|
| `stores/store.js` | Registered `cartReducer` from `cart.slice.js` |
| `routes/AppRoutes.jsx` | Added `/cart` and `/checkout` as protected routes |
| `components/Navbar.jsx` | Added cart icon (SVG) with badge count on desktop; cart link with badge in mobile menu; `clearCartCount` dispatched on logout; `cartCount` read from Redux |

---

### Spec behaviours implemented

- Prices never stored client-side — cart always fetched fresh from server
- Idempotency key generated with `crypto.randomUUID()`, stored in `sessionStorage`, rotated on address/coupon/cart change
- `PRICE_CHANGED` (409) → banner shown, button changes to "Confirm updated order", new summary displayed
- Order summary grouped by seller on checkout page
- `clearCartCount` dispatched after successful order placement
- Unavailable items shown with warning banner, excluded from subtotal
- `QUANTITY_CAPPED` warning shown inline per line
- Loading skeletons on cart drawer and checkout price breakdown
