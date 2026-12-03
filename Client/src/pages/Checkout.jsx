import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";

import checkoutService from "../service/checkout.service.js";
import { clearCartCount } from "../stores/slices/cart.slice.js";
import { useToast } from "../context/ToastContext.jsx";

import { Loader, ErrorMessage, Button } from "../components/index.js";
import AddressSelector from "../components/checkout/AddressSelector.jsx";
import CouponInput from "../components/checkout/CouponInput.jsx";

// ─────────────────────────────────────────────
// IDEMPOTENCY KEY HELPERS
// ─────────────────────────────────────────────

const IK_SESSION_KEY = "checkout_idempotency_key";

function getOrCreateIdempotencyKey() {
  const existing = sessionStorage.getItem(IK_SESSION_KEY);
  if (existing) return existing;
  const key = crypto.randomUUID();
  sessionStorage.setItem(IK_SESSION_KEY, key);
  return key;
}

function rotateIdempotencyKey() {
  const key = crypto.randomUUID();
  sessionStorage.setItem(IK_SESSION_KEY, key);
  return key;
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

const formatPrice = (minor) =>
  `₹${(minor / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// ─────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────

const Checkout = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { showToast } = useToast();

  // ── State ─────────────────────────────────────
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null); // { code, discountMinor }
  const [couponError, setCouponError] = useState("");

  const [preview, setPreview] = useState(null);       // priced summary from server
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");

  const [placing, setPlacing] = useState(false);
  const [priceChanged, setPriceChanged] = useState(false); // 409 PRICE_CHANGED flag

  const idempotencyKeyRef = useRef(getOrCreateIdempotencyKey());

  // ── Rotate idempotency key when inputs change ──
  // Per spec: regenerate if address, coupon or cart contents change
  const rotateKey = useCallback(() => {
    idempotencyKeyRef.current = rotateIdempotencyKey();
    setPriceChanged(false);
  }, []);

  // ── Fetch preview ─────────────────────────────
  const fetchPreview = useCallback(
    async (addressId, coupon) => {
      if (!addressId) return;

      try {
        setPreviewLoading(true);
        setPreviewError("");
        setCouponError("");

        const response = await checkoutService.preview({
          addressId,
          couponCode: coupon || undefined,
        });

        setPreview(response?.data ?? null);
      } catch (err) {
        const code = err.response?.data?.code;
        const message = err.response?.data?.message;

        if (code === "COUPON_INVALID") {
          setCouponError(
            `${message} (${err.response?.data?.details?.reason ?? ""})`
          );
          setAppliedCoupon(null);
          setCouponCode("");
          // Refetch without coupon
          fetchPreview(addressId, null);
          return;
        }

        if (code === "CART_EMPTY") {
          setPreviewError("Your cart is empty. Add items before checking out.");
          return;
        }

        setPreviewError(
          message || "Unable to load checkout summary."
        );
      } finally {
        setPreviewLoading(false);
      }
    },
    []
  );

  // ── Re-fetch preview when address or coupon changes ──
  useEffect(() => {
    if (!selectedAddressId) return;
    fetchPreview(selectedAddressId, appliedCoupon?.code ?? null);
    rotateKey();
  }, [selectedAddressId, appliedCoupon?.code]);

  // ── Apply coupon ──────────────────────────────
  const handleApplyCoupon = (code) => {
    setAppliedCoupon({ code, discountMinor: 0 });
    setCouponCode(code);
    rotateKey();
  };

  // ── Remove coupon ─────────────────────────────
  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError("");
    rotateKey();
  };

  // ── Place order ───────────────────────────────
  const handlePlaceOrder = async () => {
    if (!selectedAddressId || !preview || placing) return;

    try {
      setPlacing(true);
      setPriceChanged(false);

      const response = await checkoutService.confirm(
        idempotencyKeyRef.current,
        {
          addressId: selectedAddressId,
          couponCode: appliedCoupon?.code || undefined,
          expectedTotalMinor: preview.grandTotalMinor,
        }
      );

      const { orderId, orderNumber } = response?.data ?? {};

      // Clear cart badge and idempotency key
      dispatch(clearCartCount());
      sessionStorage.removeItem(IK_SESSION_KEY);

      showToast(`Order ${orderNumber} placed successfully!`, "success");
      navigate(`/orders/${orderId}`);
    } catch (err) {
      const code = err.response?.data?.code;
      const message = err.response?.data?.message;

      if (code === "PRICE_CHANGED") {
        // Refresh preview with new prices and require re-confirm
        setPriceChanged(true);
        const newSummary = err.response?.data?.details?.summary;
        if (newSummary) setPreview(newSummary);
        rotateKey();
        showToast(
          "Prices have changed. Please review the updated summary.",
          "warning"
        );
        return;
      }

      if (code === "ITEM_UNAVAILABLE") {
        showToast(
          "One or more items are no longer available.",
          "error"
        );
        navigate("/cart");
        return;
      }

      if (code === "COUPON_INVALID") {
        setCouponError(message || "Coupon is no longer valid.");
        setAppliedCoupon(null);
        fetchPreview(selectedAddressId, null);
        return;
      }

      if (code === "CART_EMPTY") {
        showToast("Your cart is empty.", "error");
        navigate("/cart");
        return;
      }

      showToast(message || "Failed to place order. Please try again.", "error");
    } finally {
      setPlacing(false);
    }
  };

  // ── Group lines by seller for OrderSummary ────
  const sellerGroups = (() => {
    if (!preview?.lines) return [];
    const map = new Map();
    preview.lines.forEach((line) => {
      const sid = line.product?.sellerId ?? "unknown";
      if (!map.has(sid)) map.set(sid, []);
      map.get(sid).push(line);
    });
    return Array.from(map.entries()).map(([sellerId, lines]) => ({
      sellerId,
      lines,
    }));
  })();

  // ─────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────

  return (
    <section className="min-h-screen bg-[#F7F6F2] px-5 py-10 sm:px-6 sm:py-14 md:py-20">
      <div className="mx-auto max-w-7xl">

        {/* Page header */}
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#6B6B63] sm:text-sm">
            Almost there
          </p>

          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight text-[#151515] sm:text-5xl">
            Checkout
          </h1>
        </div>

        <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:items-start">

          {/* ── Left column ─────────────────────── */}
          <div className="space-y-8">

            {/* PRICE_CHANGED banner */}
            {priceChanged && (
              <div className="rounded-2xl border border-amber-300/60 bg-amber-50 px-5 py-4">
                <p className="text-sm font-medium text-amber-800">
                  Prices have changed since you last viewed this page.
                  Please review the updated summary and confirm again.
                </p>
              </div>
            )}

            {/* ── Step 1: Delivery address ───────── */}
            <div className="rounded-[1.75rem] border border-black/[0.06] bg-white p-6 sm:p-8">
              <div className="mb-6 border-b border-black/[0.07] pb-5">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#8B9A72]">
                  Step 1
                </p>
                <h2 className="mt-1 text-xl font-semibold text-[#151515]">
                  Delivery address
                </h2>
              </div>

              <AddressSelector
                selectedId={selectedAddressId}
                onSelect={(id) => setSelectedAddressId(id)}
              />
            </div>

            {/* ── Step 2: Coupon ─────────────────── */}
            <div className="rounded-[1.75rem] border border-black/[0.06] bg-white p-6 sm:p-8">
              <div className="mb-6 border-b border-black/[0.07] pb-5">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#8B9A72]">
                  Step 2
                </p>
                <h2 className="mt-1 text-xl font-semibold text-[#151515]">
                  Coupon code
                </h2>
                <p className="mt-1 text-sm text-[#8A8A82]">
                  Optional — apply a discount code if you have one.
                </p>
              </div>

              <CouponInput
                appliedCode={appliedCoupon?.code ?? null}
                discountMinor={preview?.discountMinor ?? 0}
                loading={previewLoading}
                error={couponError}
                onApply={handleApplyCoupon}
                onRemove={handleRemoveCoupon}
              />
            </div>

            {/* ── Step 3: Review & place ─────────── */}
            <div className="rounded-[1.75rem] border border-black/[0.06] bg-white p-6 sm:p-8">
              <div className="mb-6 border-b border-black/[0.07] pb-5">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#8B9A72]">
                  Step 3
                </p>
                <h2 className="mt-1 text-xl font-semibold text-[#151515]">
                  Review &amp; place order
                </h2>
              </div>

              {/* No address selected yet */}
              {!selectedAddressId && (
                <p className="text-sm text-[#8A8A82]">
                  Select a delivery address above to see your order summary.
                </p>
              )}

              {/* Preview loading */}
              {selectedAddressId && previewLoading && (
                <div className="flex items-center justify-center py-8">
                  <Loader text="Calculating..." />
                </div>
              )}

              {/* Preview error */}
              {selectedAddressId && !previewLoading && previewError && (
                <ErrorMessage message={previewError} />
              )}

              {/* Order summary grouped by seller */}
              {selectedAddressId && !previewLoading && !previewError && preview && (
                <div className="space-y-6">

                  {sellerGroups.map(({ sellerId, lines }) => (
                    <div key={sellerId}>
                      <p className="mb-3 text-xs font-medium uppercase tracking-[0.14em] text-[#8A8A82]">
                        Seller · {sellerId.slice(0, 8)}…
                      </p>

                      <div className="space-y-3">
                        {lines.map((line) => (
                          <div
                            key={line.id ?? line.productId}
                            className="flex items-center justify-between gap-4"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="shrink-0 rounded-lg bg-[#EDECE7] px-2 py-1 text-xs font-medium text-[#6B6B63]">
                                ×{line.quantity}
                              </span>
                              <p className="truncate text-sm text-[#151515]">
                                {line.product?.title ?? "Product"}
                              </p>
                            </div>
                            <p className="shrink-0 text-sm font-medium text-[#151515]">
                              {formatPrice(
                                line.lineSubtotal - line.lineDiscount
                              )}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Warnings */}
                  {preview.warnings?.length > 0 && (
                    <div className="rounded-xl border border-amber-200/70 bg-[#FBF9F3] px-4 py-3">
                      {preview.warnings.map((w, i) => (
                        <p key={i} className="text-xs text-amber-700">
                          {w.reason === "ITEM_UNAVAILABLE"
                            ? "An item was removed because it is no longer available."
                            : w.reason}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Place order button */}
                  <div className="border-t border-black/[0.07] pt-6">
                    <Button
                      type="button"
                      onClick={handlePlaceOrder}
                      loading={placing}
                      disabled={placing || previewLoading || !selectedAddressId}
                      className="w-full rounded-full bg-[#151515] px-6 py-4 text-sm font-medium text-white transition hover:bg-[#292929] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {priceChanged ? "Confirm updated order" : "Place order"}
                    </Button>

                    <p className="mt-3 text-center text-xs text-[#8A8A82]">
                      By placing your order you agree to our terms of service.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── Right column — price breakdown ───── */}
          <div className="lg:sticky lg:top-24">
            <div className="rounded-[1.75rem] border border-black/[0.06] bg-white p-6">
              <h2 className="mb-5 text-lg font-semibold text-[#151515]">
                Price breakdown
              </h2>

              {!preview && !previewLoading && (
                <p className="text-sm text-[#8A8A82]">
                  Select an address to see the full breakdown.
                </p>
              )}

              {previewLoading && (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="flex justify-between"
                    >
                      <div className="h-3 w-24 animate-pulse rounded bg-black/10" />
                      <div className="h-3 w-16 animate-pulse rounded bg-black/10" />
                    </div>
                  ))}
                </div>
              )}

              {preview && !previewLoading && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#6B6B63]">Subtotal</span>
                    <span className="font-medium text-[#151515]">
                      {formatPrice(preview.subtotalMinor)}
                    </span>
                  </div>

                  {preview.discountMinor > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#596444]">
                        Discount
                        {appliedCoupon?.code
                          ? ` (${appliedCoupon.code})`
                          : ""}
                      </span>
                      <span className="font-medium text-[#596444]">
                        − {formatPrice(preview.discountMinor)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#6B6B63]">Shipping</span>
                    <span className="font-medium text-[#151515]">
                      {preview.shippingMinor === 0
                        ? "Free"
                        : formatPrice(preview.shippingMinor)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#6B6B63]">Tax</span>
                    <span className="font-medium text-[#151515]">
                      {formatPrice(preview.taxMinor)}
                    </span>
                  </div>

                  <div className="mt-4 border-t border-black/[0.08] pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-semibold text-[#151515]">
                        Total
                      </span>
                      <span className="text-xl font-semibold text-[#151515]">
                        {formatPrice(preview.grandTotalMinor)}
                      </span>
                    </div>
                    <p className="mt-1 text-right text-xs text-[#8A8A82]">
                      {preview.currency ?? "INR"} · incl. all taxes
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Checkout;
