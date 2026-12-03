import { useState } from "react";
import { Button } from "../index.js";

/**
 * CouponInput
 * Input field to apply or remove a coupon code.
 * Validation is done server-side via the preview call —
 * this component only manages local input state and
 * communicates up via callbacks.
 *
 * Props:
 *   appliedCode   {string|null}   currently applied coupon code
 *   discountMinor {number}        discount amount in minor units (shown when applied)
 *   loading       {boolean}       true while preview is recalculating
 *   error         {string}        coupon error message from server
 *   onApply       {fn(code)}      called when user submits a code
 *   onRemove      {fn()}          called when user removes the coupon
 */
const CouponInput = ({
  appliedCode,
  discountMinor,
  loading,
  error,
  onApply,
  onRemove,
}) => {
  const [input, setInput] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const code = input.trim().toUpperCase();
    if (!code) return;
    onApply(code);
  };

  const handleRemove = () => {
    setInput("");
    onRemove();
  };

  const formatPrice = (minor) =>
    `₹${(minor / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  // ── Coupon already applied ────────────────────
  if (appliedCode) {
    return (
      <div className="rounded-2xl border border-[#8B9A72]/30 bg-[#F4F6EF] px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#8B9A72] text-sm text-white">
              ✓
            </div>

            <div>
              <p className="text-sm font-semibold text-[#3F4635]">
                {appliedCode}
              </p>
              {discountMinor > 0 && (
                <p className="text-xs text-[#596444]">
                  − {formatPrice(discountMinor)} discount applied
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleRemove}
            disabled={loading}
            className="shrink-0 text-xs font-medium text-[#596444] underline underline-offset-4 transition hover:text-[#3F4635] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      </div>
    );
  }

  // ── Input form ────────────────────────────────
  return (
    <div className="space-y-2">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value.toUpperCase())}
          placeholder="Enter coupon code"
          disabled={loading}
          maxLength={50}
          className="h-11 min-w-0 flex-1 rounded-xl border border-black/[0.1] bg-[#F7F6F2] px-4 text-sm font-medium uppercase tracking-wide outline-none transition placeholder:normal-case placeholder:tracking-normal placeholder:text-[#A0A098] focus:border-black/[0.25] focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
        />

        <Button
          type="submit"
          loading={loading}
          disabled={loading || !input.trim()}
          className="h-11 rounded-xl border border-black/10 bg-white px-5 text-sm font-medium text-[#151515] transition hover:bg-[#F7F6F2] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Apply
        </Button>
      </form>

      {/* Server-side error */}
      {error && (
        <p className="rounded-xl border border-red-200/70 bg-red-50 px-3 py-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
};

export default CouponInput;
