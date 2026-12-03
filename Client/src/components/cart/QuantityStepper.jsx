/**
 * QuantityStepper
 * Inline +/- stepper for a single cart line.
 *
 * Props:
 *   quantity   {number}   current quantity
 *   min        {number}   minimum allowed (default 1)
 *   max        {number}   maximum allowed (default 10)
 *   loading    {boolean}  disables both buttons while an update is in flight
 *   onIncrease {fn}       called when + is clicked
 *   onDecrease {fn}       called when - is clicked
 */
const QuantityStepper = ({
  quantity,
  min = 1,
  max = 10,
  loading = false,
  onIncrease,
  onDecrease,
}) => {
  const canDecrease = !loading && quantity > min;
  const canIncrease = !loading && quantity < max;

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-[#F7F6F2] px-1 py-1">
      {/* Decrease */}
      <button
        type="button"
        onClick={onDecrease}
        disabled={!canDecrease}
        aria-label="Decrease quantity"
        className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium text-[#151515] transition hover:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
      >
        −
      </button>

      {/* Count */}
      <span
        aria-live="polite"
        className="min-w-[1.5rem] text-center text-sm font-medium text-[#151515]"
      >
        {loading ? (
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-[#151515] border-t-transparent" />
        ) : (
          quantity
        )}
      </span>

      {/* Increase */}
      <button
        type="button"
        onClick={onIncrease}
        disabled={!canIncrease}
        aria-label="Increase quantity"
        className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium text-[#151515] transition hover:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
};

export default QuantityStepper;
