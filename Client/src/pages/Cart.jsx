import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";

import cartService from "../service/cart.service.js";
import { setCartCount } from "../stores/slices/cart.slice.js";
import { useToast } from "../context/ToastContext.jsx";
import { resolveImageUrl } from "../utils/imageUrl.js";

import { Loader, ErrorMessage, Button } from "../components/index.js";
import QuantityStepper from "../components/cart/QuantityStepper.jsx";

const Cart = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [removingId, setRemovingId] = useState(null);

  // ── Fetch cart ────────────────────────────────
  useEffect(() => {
    const fetchCart = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await cartService.getCart();
        const cartItems = response?.data?.items ?? [];
        const cartWarnings = response?.data?.warnings ?? [];

        setItems(cartItems);
        setWarnings(cartWarnings);
        dispatch(
          setCartCount(cartItems.filter((i) => i.available).length)
        );
      } catch {
        setError("Unable to load your cart. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchCart();
  }, [dispatch]);

  // ── Update quantity ───────────────────────────
  const handleQuantityChange = async (item, newQty) => {
    if (updatingId) return;

    try {
      setUpdatingId(item.id);
      await cartService.updateItem(item.id, newQty);
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, quantity: newQty } : i
        )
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
        dispatch(
          setCartCount(updated.filter((i) => i.available).length)
        );
        return updated;
      });
      showToast("Item removed from cart.", "success");
    } catch {
      showToast("Failed to remove item.", "error");
    } finally {
      setRemovingId(null);
    }
  };

  // ── Helpers ───────────────────────────────────
  const formatPrice = (minor) =>
    `₹${(minor / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const availableItems = items.filter((i) => i.available);
  const hasUnavailable = items.some((i) => !i.available);

  const subtotalMinor = availableItems.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0
  );

  // ── Loading ───────────────────────────────────
  if (loading) {
    return (
      <section className="min-h-[70vh] bg-[#F7F6F2] px-5 py-16 sm:px-6 md:py-24">
        <div className="mx-auto flex min-h-[50vh] max-w-7xl items-center justify-center">
          <Loader text="Loading your cart..." />
        </div>
      </section>
    );
  }

  // ── Error ─────────────────────────────────────
  if (error) {
    return (
      <section className="min-h-[70vh] bg-[#F7F6F2] px-5 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-7xl">
          <ErrorMessage message={error} />
        </div>
      </section>
    );
  }

  // ── Empty ─────────────────────────────────────
  if (items.length === 0) {
    return (
      <section className="min-h-[70vh] bg-[#F7F6F2] px-5 py-16 sm:px-6 md:py-24">
        <div className="mx-auto flex min-h-[50vh] max-w-7xl flex-col items-center justify-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EDECE7] text-3xl">
            🛒
          </div>

          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-[#151515] sm:text-3xl">
            Your cart is empty
          </h1>

          <p className="mt-3 max-w-md text-sm leading-6 text-[#6B6B63]">
            Browse listings and add something you love.
          </p>

          <Link
            to="/listings"
            className="mt-7 inline-flex rounded-full bg-[#151515] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#333]"
          >
            Explore listings
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-screen bg-[#F7F6F2] px-5 py-10 sm:px-6 sm:py-14 md:py-20">
      <div className="mx-auto max-w-7xl">

        {/* Page header */}
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#6B6B63] sm:text-sm">
            Shopping
          </p>

          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight text-[#151515] sm:text-5xl md:text-6xl">
            Your Cart
          </h1>

          <p className="mt-4 text-sm leading-6 text-[#6B6B63]">
            {availableItems.length}{" "}
            {availableItems.length === 1 ? "item" : "items"} ready for
            checkout.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">

          {/* ── Cart lines ──────────────────────── */}
          <div className="space-y-4">

            {/* Unavailable banner */}
            {hasUnavailable && (
              <div className="rounded-2xl border border-amber-200/70 bg-[#FBF9F3] px-5 py-4">
                <p className="text-sm leading-6 text-[#6B6B63]">
                  Some items are no longer available and have been
                  excluded from your checkout total.
                </p>
              </div>
            )}

            {items.map((item) => {
              const isUpdating = updatingId === item.id;
              const isRemoving = removingId === item.id;
              const lineTotal = item.available
                ? item.unitPriceMinor * item.quantity
                : null;
              const lineWarning = warnings.find(
                (w) => w.itemId === item.id
              );

              return (
                <div
                  key={item.id}
                  className={`rounded-[1.5rem] border border-black/[0.06] bg-white p-5 transition sm:p-6 ${
                    !item.available ? "opacity-60" : ""
                  } ${
                    isRemoving
                      ? "pointer-events-none opacity-40"
                      : ""
                  }`}
                >
                  <div className="flex gap-4">
                    {/* Image */}
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#EDECE7] sm:h-24 sm:w-24">
                      {item.product?.image ? (
                        <img
                          src={resolveImageUrl(item.product.image)}
                          alt={item.product?.title ?? "Product"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-2xl text-[#8A8A82]">
                          📦
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            to={`/listings/${item.productId}`}
                            className="line-clamp-2 text-sm font-medium text-[#151515] transition hover:text-[#6B6B63] sm:text-base"
                          >
                            {item.product?.title ?? "Unknown product"}
                          </Link>

                          <p className="mt-1 text-xs text-[#8A8A82]">
                            {item.product?.category?.name ?? ""}
                            {item.product?.city
                              ? ` · ${item.product.city}`
                              : ""}
                          </p>
                        </div>

                        {/* Remove */}
                        <button
                          type="button"
                          onClick={() => handleRemove(item.id)}
                          disabled={!!removingId || !!updatingId}
                          aria-label="Remove item"
                          className="shrink-0 text-sm text-[#8A8A82] transition hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>

                      {/* Price */}
                      {item.available ? (
                        <p className="mt-2 text-base font-semibold text-[#151515]">
                          {formatPrice(lineTotal)}
                        </p>
                      ) : (
                        <p className="mt-2 text-sm font-medium text-red-500">
                          No longer available
                        </p>
                      )}

                      {/* Warnings */}
                      {lineWarning?.reason === "QUANTITY_CAPPED" && (
                        <p className="mt-1 text-xs text-amber-600">
                          Quantity reduced to {lineWarning.cappedTo}
                        </p>
                      )}

                      {/* Stepper */}
                      {item.available && (
                        <div className="mt-3 flex items-center justify-between">
                          <QuantityStepper
                            quantity={item.quantity}
                            min={1}
                            max={item.maxQty ?? 10}
                            loading={isUpdating}
                            onDecrease={() =>
                              handleQuantityChange(
                                item,
                                item.quantity - 1
                              )
                            }
                            onIncrease={() =>
                              handleQuantityChange(
                                item,
                                item.quantity + 1
                              )
                            }
                          />

                          <p className="text-xs text-[#8A8A82]">
                            {formatPrice(item.unitPriceMinor)} each
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Order summary sidebar ────────────── */}
          <div className="lg:sticky lg:top-24">
            <div className="rounded-[1.5rem] border border-black/[0.06] bg-white p-6">
              <h2 className="mb-5 text-lg font-semibold text-[#151515]">
                Order summary
              </h2>

              <div className="space-y-3 border-b border-black/[0.07] pb-5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6B6B63]">
                    Subtotal ({availableItems.length}{" "}
                    {availableItems.length === 1 ? "item" : "items"})
                  </span>
                  <span className="font-medium text-[#151515]">
                    {formatPrice(subtotalMinor)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6B6B63]">Shipping</span>
                  <span className="text-[#8A8A82]">
                    Calculated at checkout
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6B6B63]">Tax</span>
                  <span className="text-[#8A8A82]">
                    Calculated at checkout
                  </span>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between">
                <span className="text-sm font-semibold text-[#151515]">
                  Estimated total
                </span>
                <span className="text-lg font-semibold text-[#151515]">
                  {formatPrice(subtotalMinor)}
                </span>
              </div>

              <p className="mt-1 text-right text-xs text-[#8A8A82]">
                Before tax & shipping
              </p>

              <Button
                type="button"
                onClick={() => navigate("/checkout")}
                disabled={availableItems.length === 0}
                className="mt-6 w-full rounded-full bg-[#151515] px-6 py-4 text-sm font-medium text-white transition hover:bg-[#292929] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Proceed to Checkout
              </Button>

              <Link
                to="/listings"
                className="mt-4 block text-center text-sm text-[#6B6B63] underline underline-offset-4 transition hover:text-[#151515]"
              >
                Continue shopping
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Cart;
