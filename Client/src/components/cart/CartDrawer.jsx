import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import cartService from "../../service/cart.service.js";
import { setCartCount } from "../../stores/slices/cart.slice.js";
import { useToast } from "../../context/ToastContext.jsx";
import { resolveImageUrl } from "../../utils/imageUrl.js";

import QuantityStepper from "./QuantityStepper.jsx";

/**
 * CartDrawer
 * Slide-in panel from the right showing the current cart.
 *
 * Props:
 *   isOpen   {boolean}
 *   onClose  {fn}
 */
const CartDrawer = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const { isAuthenticated } = useSelector((state) => state.auth);

  const [items, setItems] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [error, setError] = useState("");

  // ── Fetch cart when drawer opens ──────────────
  useEffect(() => {
    if (!isOpen || !isAuthenticated) return;

    const fetchCart = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await cartService.getCart();
        const cartItems = response?.data?.items ?? [];
        const cartWarnings = response?.data?.warnings ?? [];

        setItems(cartItems);
        setWarnings(cartWarnings);
        dispatch(setCartCount(cartItems.filter((i) => i.available).length));
      } catch {
        setError("Unable to load your cart.");
      } finally {
        setLoading(false);
      }
    };

    fetchCart();
  }, [isOpen, isAuthenticated, dispatch]);

  // ── Lock body scroll when open ────────────────
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // ── Quantity update ───────────────────────────
  const handleQuantityChange = async (item, newQty) => {
    if (updatingId) return;

    try {
      setUpdatingId(item.id);
      await cartService.updateItem(item.id, newQty);
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, quantity: newQty } : i))
      );
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update quantity.",
        "error"
      );
    } finally {
      setUpdatingId(null);
    }
  };

  // ── Remove item ───────────────────────────────
  const handleRemove = async (itemId) => {
    if (removingId) return;

    try {
      setRemovingId(itemId);
      await cartService.removeItem(itemId);
      setItems((prev) => {
        const updated = prev.filter((i) => i.id !== itemId);
        dispatch(setCartCount(updated.filter((i) => i.available).length));
        return updated;
      });
      showToast("Item removed from cart.", "success");
    } catch {
      showToast("Failed to remove item.", "error");
    } finally {
      setRemovingId(null);
    }
  };

  // ── Totals (client-side display only) ─────────
  const subtotalMinor = items.reduce((sum, item) => {
    if (!item.available) return sum;
    return sum + item.unitPriceMinor * item.quantity;
  }, 0);

  const formatPrice = (minor) =>
    `₹${(minor / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const hasUnavailable = items.some((i) => !i.available);
  const availableItems = items.filter((i) => i.available);

  const handleCheckout = () => {
    onClose();
    navigate("/checkout");
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close cart"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
      />

      {/* Drawer panel */}
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.08] px-6 py-5">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#8A8A82]">
              Ecoloom
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#151515]">
              Your Cart
              {items.length > 0 && (
                <span className="ml-2 text-sm font-normal text-[#8A8A82]">
                  ({items.length})
                </span>
              )}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 text-xl text-[#6B6B63] transition hover:border-black/20 hover:text-[#151515]"
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">

          {/* Loading skeleton */}
          {loading && (
            <div className="space-y-4 pt-2">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="flex gap-4 rounded-2xl border border-black/[0.06] bg-[#F7F6F2] p-4"
                >
                  <div className="h-16 w-16 animate-pulse rounded-xl bg-black/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-3/4 animate-pulse rounded bg-black/10" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-black/10" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Error */}
          {!loading && error && (
            <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* Empty cart */}
          {!loading && !error && items.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EDECE7] text-3xl">
                🛒
              </div>
              <h3 className="mt-5 text-lg font-medium text-[#151515]">
                Your cart is empty
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#8A8A82]">
                Add items from listings to get started.
              </p>
              <button
                type="button"
                onClick={() => { onClose(); navigate("/listings"); }}
                className="mt-6 rounded-full bg-[#151515] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#333]"
              >
                Explore listings
              </button>
            </div>
          )}

          {/* Unavailable warning banner */}
          {!loading && hasUnavailable && (
            <div className="mb-4 rounded-2xl border border-amber-200/70 bg-[#FBF9F3] px-4 py-3">
              <p className="text-sm leading-6 text-[#6B6B63]">
                Some items in your cart are no longer available and will
                be excluded from checkout.
              </p>
            </div>
          )}

          {/* Cart lines */}
          {!loading && items.length > 0 && (
            <div className="space-y-3">
              {items.map((item) => {
                const isUpdating = updatingId === item.id;
                const isRemoving = removingId === item.id;
                const lineTotal = item.available
                  ? item.unitPriceMinor * item.quantity
                  : null;

                // Per-line warnings from server
                const lineWarning = warnings.find(
                  (w) => w.itemId === item.id
                );

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 transition ${
                      !item.available
                        ? "border-black/[0.06] bg-[#F7F6F2] opacity-60"
                        : "border-black/[0.06] bg-white"
                    } ${isRemoving ? "pointer-events-none opacity-40" : ""}`}
                  >
                    <div className="flex gap-3">
                      {/* Image */}
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#EDECE7]">
                        {item.product?.image ? (
                          <img
                            src={resolveImageUrl(item.product.image)}
                            alt={item.product?.title ?? "Product"}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xl text-[#8A8A82]">
                            📦
                          </div>
                        )}
                      </div>

                      {/* Details */}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#151515]">
                          {item.product?.title ?? "Unknown product"}
                        </p>

                        <p className="mt-0.5 text-xs text-[#8A8A82]">
                          {item.product?.category?.name ?? ""}
                          {item.product?.city
                            ? ` · ${item.product.city}`
                            : ""}
                        </p>

                        {item.available && (
                          <p className="mt-1 text-sm font-semibold text-[#151515]">
                            {formatPrice(lineTotal)}
                          </p>
                        )}

                        {!item.available && (
                          <p className="mt-1 text-xs font-medium text-red-500">
                            Unavailable
                          </p>
                        )}

                        {/* Quantity capped warning */}
                        {lineWarning?.reason === "QUANTITY_CAPPED" && (
                          <p className="mt-1 text-xs text-amber-600">
                            Quantity reduced to {lineWarning.cappedTo}
                          </p>
                        )}
                      </div>

                      {/* Remove button */}
                      <button
                        type="button"
                        onClick={() => handleRemove(item.id)}
                        disabled={!!removingId || !!updatingId}
                        aria-label="Remove item"
                        className="shrink-0 self-start text-sm text-[#8A8A82] transition hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        ×
                      </button>
                    </div>

                    {/* Stepper — only for available items */}
                    {item.available && (
                      <div className="mt-3 flex items-center justify-between">
                        <QuantityStepper
                          quantity={item.quantity}
                          min={1}
                          max={item.maxQty ?? 10}
                          loading={isUpdating}
                          onDecrease={() =>
                            handleQuantityChange(item, item.quantity - 1)
                          }
                          onIncrease={() =>
                            handleQuantityChange(item, item.quantity + 1)
                          }
                        />

                        <p className="text-xs text-[#8A8A82]">
                          {formatPrice(item.unitPriceMinor)} each
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer — only shown when there are available items */}
        {!loading && availableItems.length > 0 && (
          <div className="border-t border-black/[0.08] bg-[#FBFAF7] px-6 py-5">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm text-[#6B6B63]">
                Subtotal
                <span className="ml-1 text-xs text-[#8A8A82]">
                  (excl. tax & shipping)
                </span>
              </p>
              <p className="text-base font-semibold text-[#151515]">
                {formatPrice(subtotalMinor)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              className="w-full rounded-full bg-[#151515] px-6 py-4 text-sm font-medium text-white transition hover:bg-[#292929] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Proceed to Checkout
            </button>

            <p className="mt-3 text-center text-xs text-[#8A8A82]">
              Taxes and shipping calculated at checkout.
            </p>
          </div>
        )}
      </div>
    </>
  );
};

export default CartDrawer;
