# Known Problems

## Server

### 1. `deleteFavouriteService` — Prisma model case mismatch
**File:** `Server/src/favorites/favorites.service.js`  
**Problem:** `prisma.favorite.delete(...)` uses lowercase `favorite`, while every other call in the codebase uses `prisma.Favorite`. Prisma 7 is case-sensitive on the client accessor, so this will throw a runtime error when a user tries to remove a favourite.  
**Fix:** Change `prisma.favorite.delete` → `prisma.Favorite.delete`. ✅ FIXED. Also found and fixed the same casing bug elsewhere: `prisma.category` (listing.service), `prisma.user` (auth.service, user.service), `prisma.storedImage` (database storage provider, 3 sites).

---

### 2. `updateListingService` — `AppError` is not defined
**File:** `Server/src/listings/listing.service.js`  
**Problem:** Two `throw` statements use `new AppError(...)` but `AppError` is never imported or defined. This will crash with `ReferenceError: AppError is not defined` when a category is not found during update, or when a listing is not found during delete.  
**Fix:** Replace `new AppError(...)` with `new Error(...)` and set `.statusCode` as done elsewhere. ✅ FIXED (also corrected the category-not-found status from 403 to 404).

---

### 3. `getCurrentUserService` — typo `resizeBy` instead of `res`
**File:** `Server/src/auth/auth.service.js`  
**Problem:** The guard block reads `resizeBy.status().json(...)` which is a typo for `res`. However, `res` is not passed into this service function at all — the response object is not available here. The check is also redundant since `requireAuth` middleware guarantees `req.user.sub` exists before this function is called.  
**Fix:** Remove the dead guard block entirely, or throw an error instead of trying to send a response from the service layer. ✅ FIXED — guard removed (requireAuth already guarantees `req.user.sub`).

---

### 4. `filterListingService` — `page` and `limit` passed as strings
**File:** `Server/src/listings/listing.controller.js` → `listing.service.js`  
**Problem:** `page` and `limit` are read from `req.query` as strings and passed directly to `filterListingService`. Inside the service, `skip = (page - 1) * limit` does string arithmetic. JavaScript coerces this, so it usually works, but `take: limit` passes a string to Prisma which expects a number and may throw.  
**Fix:** Use the already-parsed `paginationresult.data.page` and `paginationresult.data.limit` values (which Zod coerces to numbers) instead of the raw `req.query` values. ✅ FIXED — controller now uses the Zod-coerced values, and the service wraps `page`/`limit` in `Number()` before computing `skip`/`take`. **Additional bug found during live testing:** `filterListingSchema` is `.strict()`, so any request carrying `?page=&limit=` failed with "Please enter correct Filter". The controller now strips `page`/`limit` from the query before parsing the filter. Verified live: `GET /api/listing/filter?page=1&limit=2` returns listings.

### 5. Verified at runtime (2026-12-03, Neon DB)
All fixes above were exercised against the running server: register/login, `get-Me` (removed guard, `prisma.User`), favorite add → delete (200, no crash), add-to-cart (201), and filter+pagination. Note: auth is cookie-based (`token` cookie), not `Authorization: Bearer`. Smoke-test user and its data were deleted afterwards.

---

## Client

### 7. `Login.jsx` — `useState` not imported ✅ FIXED
**File:** `Client/src/pages/Login.jsx`  
**Problem:** `useState` was used but never imported from React, causing a runtime crash before any network request was made.  
**Fix:** Added `import { useState } from "react"` to the top of the file.
**File:** `Client/src/service/auth.service.js`  
**Fix applied:** Changed `apiClient.post("/auth/logout")` → `apiClient.get("/auth/logout")` to match the backend `GET /api/auth/logout` route.

---

### 6. `ListingDetails` — owner check uses wrong user id path
**File:** `Client/src/pages/ListingDetails.jsx`  
**Problem:** `userId` is derived as `user?.user?.id` (double `.user`), but the Redux auth slice stores the user object directly as `state.auth.user`, so the correct path is `user?.id`. As a result `isOwner` is always `false` and owners never see Edit/Delete controls.  
**Fix:** Change `const userId = user?.user?.id` → `const userId = user?.id`. ✅ FIXED (fixed while adding the add-to-cart button, since the button must not render for owners).
