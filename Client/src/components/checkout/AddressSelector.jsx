import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import addressService from "../../service/address.service.js";
import { useToast } from "../../context/ToastContext.jsx";
import { Input, Button, Loader } from "../index.js";

// ── Address form schema (mirrors server validation) ──
const addressSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  line1: z.string().trim().min(3, "Address line 1 is required"),
  line2: z.string().trim().optional(),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  country: z.string().default("IN"),
  isDefault: z.boolean().default(false),
});

/**
 * AddressSelector
 * Shows saved addresses as selectable cards.
 * Allows adding a new address inline.
 *
 * Props:
 *   selectedId   {string|null}   currently selected address id
 *   onSelect     {fn(addressId)} called when user picks an address
 */
const AddressSelector = ({ selectedId, onSelect }) => {
  const { showToast } = useToast();

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      name: "",
      phone: "",
      line1: "",
      line2: "",
      city: "",
      state: "",
      pincode: "",
      country: "IN",
      isDefault: false,
    },
  });

  // ── Fetch saved addresses ─────────────────────
  useEffect(() => {
    const fetchAddresses = async () => {
      try {
        setLoading(true);
        const response = await addressService.getAddresses();
        const list = response?.data?.addresses ?? [];
        setAddresses(list);

        // Auto-select default address if nothing selected yet
        if (!selectedId) {
          const def = list.find((a) => a.isDefault);
          if (def) onSelect(def.id);
        }
      } catch {
        setError("Unable to load saved addresses.");
      } finally {
        setLoading(false);
      }
    };

    fetchAddresses();
  }, []);

  // ── Save new address ──────────────────────────
  const onSubmit = async (data) => {
    try {
      setSaving(true);
      const response = await addressService.createAddress(data);
      const newAddress = response?.data?.address;

      if (newAddress) {
        setAddresses((prev) => {
          // If new address is default, demote others in local state
          const updated = data.isDefault
            ? prev.map((a) => ({ ...a, isDefault: false }))
            : prev;
          return [...updated, newAddress];
        });

        onSelect(newAddress.id);
        showToast("Address saved.", "success");
        setShowForm(false);
        reset();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to save address.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    reset();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader text="Loading addresses..." />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {/* Saved address cards */}
      {addresses.map((address) => (
        <button
          key={address.id}
          type="button"
          onClick={() => onSelect(address.id)}
          className={`w-full rounded-2xl border p-4 text-left transition ${
            selectedId === address.id
              ? "border-[#151515] bg-white shadow-sm"
              : "border-black/[0.08] bg-[#F7F6F2] hover:border-black/20"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-[#151515]">
                  {address.name}
                </p>
                {address.isDefault && (
                  <span className="rounded-full bg-[#EDECE7] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#6B6B63]">
                    Default
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs leading-5 text-[#6B6B63]">
                {address.line1}
                {address.line2 ? `, ${address.line2}` : ""}
              </p>

              <p className="text-xs leading-5 text-[#6B6B63]">
                {address.city}, {address.state} — {address.pincode}
              </p>

              <p className="text-xs text-[#8A8A82]">{address.phone}</p>
            </div>

            {/* Selection indicator */}
            <div
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                selectedId === address.id
                  ? "border-[#151515] bg-[#151515]"
                  : "border-black/20 bg-white"
              }`}
            >
              {selectedId === address.id && (
                <div className="h-2 w-2 rounded-full bg-white" />
              )}
            </div>
          </div>
        </button>
      ))}

      {/* Add new address — toggle form */}
      {!showForm ? (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-black/15 bg-[#F7F6F2] px-4 py-4 text-sm font-medium text-[#6B6B63] transition hover:border-black/25 hover:text-[#151515]"
        >
          <span className="text-lg leading-none">+</span>
          Add new address
        </button>
      ) : (
        <div className="rounded-2xl border border-black/[0.08] bg-white p-5">
          <p className="mb-5 text-sm font-semibold text-[#151515]">
            New address
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                placeholder="Your name"
                {...register("name")}
                error={errors.name?.message}
                className="mt-1 w-full rounded-xl border border-black/10 bg-[#F7F6F2] px-4 py-3 text-sm outline-none transition focus:border-black/30 focus:bg-white"
              />
              <Input
                label="Phone"
                type="tel"
                placeholder="10-digit mobile number"
                {...register("phone")}
                error={errors.phone?.message}
                className="mt-1 w-full rounded-xl border border-black/10 bg-[#F7F6F2] px-4 py-3 text-sm outline-none transition focus:border-black/30 focus:bg-white"
              />
            </div>

            <Input
              label="Address line 1"
              placeholder="House / Flat / Street"
              {...register("line1")}
              error={errors.line1?.message}
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#F7F6F2] px-4 py-3 text-sm outline-none transition focus:border-black/30 focus:bg-white"
            />

            <Input
              label="Address line 2 (optional)"
              placeholder="Area / Landmark"
              {...register("line2")}
              error={errors.line2?.message}
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#F7F6F2] px-4 py-3 text-sm outline-none transition focus:border-black/30 focus:bg-white"
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="City"
                placeholder="City"
                {...register("city")}
                error={errors.city?.message}
                className="mt-1 w-full rounded-xl border border-black/10 bg-[#F7F6F2] px-4 py-3 text-sm outline-none transition focus:border-black/30 focus:bg-white"
              />
              <Input
                label="State"
                placeholder="State"
                {...register("state")}
                error={errors.state?.message}
                className="mt-1 w-full rounded-xl border border-black/10 bg-[#F7F6F2] px-4 py-3 text-sm outline-none transition focus:border-black/30 focus:bg-white"
              />
              <Input
                label="Pincode"
                placeholder="6-digit pincode"
                {...register("pincode")}
                error={errors.pincode?.message}
                className="mt-1 w-full rounded-xl border border-black/10 bg-[#F7F6F2] px-4 py-3 text-sm outline-none transition focus:border-black/30 focus:bg-white"
              />
            </div>

            {/* Set as default */}
            <label className="flex cursor-pointer items-center gap-3 text-sm text-[#6B6B63]">
              <input
                type="checkbox"
                {...register("isDefault")}
                className="h-4 w-4 rounded border-black/20 accent-[#151515]"
              />
              Set as default address
            </label>

            <div className="flex gap-3 pt-2">
              <Button
                type="submit"
                loading={saving}
                disabled={saving}
                className="flex-1 rounded-full bg-[#151515] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#292929] disabled:opacity-50"
              >
                Save address
              </Button>

              <Button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="flex-1 rounded-full border border-black/10 bg-[#F7F6F2] px-5 py-3 text-sm font-medium text-[#151515] transition hover:bg-[#EDECE7] disabled:opacity-50"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AddressSelector;
