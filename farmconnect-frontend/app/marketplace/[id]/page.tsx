"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  Leaf,
  Mail,
  MapPin,
  Package,
  Phone,
  Sprout,
  Tractor,
} from "lucide-react";
import { CropStatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/components/AuthContext";
import { addToCart, getCropById, isBackendConfigured } from "@/services/api";
import type { Crop } from "@/types/database";

export default function CropDetailsPage() {
  const params = useParams<{ id: string }>();
  const cropId = params?.id;
  const { user } = useAuth();

  const [crop, setCrop] = useState<Crop | null>(null);
  const [loading, setLoading] = useState(true);
  const [desiredQty, setDesiredQty] = useState(5);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);

  useEffect(() => {
    if (!cropId) return;
    let active = true;
    getCropById(cropId)
      .then((data) => {
        if (active) {
          setCrop(data);
          if (data && data.quantity_available < 5) {
            setDesiredQty(Math.max(1, data.quantity_available));
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cropId]);

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-[460px] animate-pulse rounded-3xl border border-stone-200 bg-white" />
      </div>
    );
  }

  if (!crop) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-xs">
          <Sprout className="mx-auto h-10 w-10 text-stone-400" />
          <h1 className="mt-4 text-2xl font-bold text-stone-900">
            Crop Listing Not Found
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            This listing may have been removed or is no longer available.
          </p>
          <Link
            href="/marketplace"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

  const farmer = crop.farmer;
  const farmerPhone = farmer?.phone?.trim() || "";
  const validFarmerEmail =
    farmer?.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(farmer.email.trim())
      ? farmer.email.trim()
      : null;
  const estimatedTotal = Math.max(0, desiredQty) * crop.price_per_unit;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/marketplace"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-emerald-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Marketplace
      </Link>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Crop Image & Description */}
        <div className="space-y-6 lg:col-span-7">
          <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xs">
            <div className="relative aspect-[16/10] w-full bg-stone-100">
              {crop.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={crop.image_url}
                  alt={crop.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-emerald-50 text-emerald-700">
                  <Sprout className="h-14 w-14" />
                </div>
              )}

              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-stone-800 shadow-xs">
                  {crop.category}
                </span>
                {crop.is_organic && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-semibold text-white shadow-xs">
                    <Leaf className="h-3.5 w-3.5" />
                    Organic Produce
                  </span>
                )}
              </div>
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">
                      {crop.name}
                    </h1>
                    <CropStatusBadge status={crop.status} />
                  </div>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-stone-600">
                    <MapPin className="h-4 w-4 text-amber-600" />
                    Grown in {crop.location}
                  </p>
                </div>

                <div className="rounded-2xl bg-emerald-50 px-4 py-2.5 text-right">
                  <p className="text-2xl font-bold text-emerald-800">
                    ₹{crop.price_per_unit}
                  </p>
                  <p className="text-xs font-medium text-emerald-700">
                    per {crop.unit}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-xs">
                    <Package className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs text-stone-500">Available Stock</p>
                    <p className="text-sm font-bold text-stone-900">
                      {crop.quantity_available} {crop.unit}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-amber-600 shadow-xs">
                    <Calendar className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs text-stone-500">Harvest Date</p>
                    <p className="text-sm font-bold text-stone-900">
                      {crop.harvest_date || "Fresh This Week"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-stone-500">
                  Crop Description
                </h2>
                <p className="mt-2 leading-relaxed text-stone-700">
                  {crop.description}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Price Calculator + Farmer Information */}
        <div className="space-y-6 lg:col-span-5">
          {/* Cost Estimator */}
          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-bold text-stone-900">
              Estimate Purchase Value
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Calculate estimated cost before contacting the farmer directly.
            </p>

            <div className="mt-4 flex items-center justify-between gap-4">
              <label className="text-sm font-medium text-stone-700">
                Quantity ({crop.unit})
              </label>
              <input
                type="number"
                min={1}
                max={crop.quantity_available}
                value={desiredQty}
                onChange={(e) => setDesiredQty(Number(e.target.value))}
                className="w-28 rounded-xl border border-stone-300 px-3 py-2 text-right text-sm font-semibold outline-none focus:border-emerald-600"
              />
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-4">
              <span className="text-sm font-medium text-stone-600">
                Estimated Direct Price
              </span>
              <span className="text-2xl font-bold text-emerald-800">
                ₹{estimatedTotal.toLocaleString("en-IN")}
              </span>
            </div>

            {isBackendConfigured && (
              <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
                {cartMessage && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    {cartMessage}{" "}
                    <Link href="/cart" className="font-bold underline">
                      View Cart →
                    </Link>
                  </div>
                )}
                {cartError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                    {cartError}
                  </div>
                )}

                {crop.quantity_available <= 0 ||
                crop.availability === "unavailable" ? (
                  <p className="rounded-xl bg-stone-100 px-4 py-2.5 text-center text-xs font-semibold text-stone-600">
                    Currently out of stock
                  </p>
                ) : user?.role === "consumer" ? (
                  <button
                    type="button"
                    disabled={addingToCart}
                    onClick={async () => {
                      setCartMessage(null);
                      setCartError(null);
                      if (
                        Number.isNaN(desiredQty) ||
                        desiredQty <= 0 ||
                        desiredQty > crop.quantity_available
                      ) {
                        setCartError(
                          `Please enter a quantity between 1 and ${crop.quantity_available}.`
                        );
                        return;
                      }
                      setAddingToCart(true);
                      try {
                        await addToCart(crop.id, desiredQty);
                        setCartMessage(
                          `Added ${desiredQty} ${crop.unit} to your cart.`
                        );
                      } catch (err) {
                        setCartError(
                          err instanceof Error
                            ? err.message
                            : "Unable to add item to cart."
                        );
                      } finally {
                        setAddingToCart(false);
                      }
                    }}
                    className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {addingToCart ? "Adding to Cart..." : "Add to Cart"}
                  </button>
                ) : !user ? (
                  <Link
                    href="/login"
                    className="block w-full rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-center text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Sign in as a Consumer to add to cart
                  </Link>
                ) : null}
              </div>
            )}
          </div>

          {/* Farmer Contact Card */}
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white">
                <Tractor className="h-6 w-6" />
              </span>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  Direct Farmer Contact
                </span>
                <h2 className="text-xl font-bold text-stone-900">
                  {farmer?.farm_name || farmer?.full_name || "Local Farm"}
                </h2>
              </div>
            </div>

            <div className="mt-5 space-y-3 rounded-2xl bg-white p-4 text-sm text-stone-700 border border-emerald-100">
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">Farmer Name</span>
                <span className="font-semibold text-stone-900">
                  {farmer?.full_name || "Verified Grower"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">Location</span>
                <span className="font-medium text-stone-900">
                  {farmer?.location || crop.location}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">Phone</span>
                <span className="font-semibold text-emerald-800">
                  {farmerPhone || "Not provided"}
                </span>
              </div>
              {validFarmerEmail && (
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500">Email</span>
                  <span className="font-medium text-stone-900 truncate">
                    {validFarmerEmail}
                  </span>
                </div>
              )}
              {farmer?.bio && (
                <p className="border-t border-stone-100 pt-3 text-xs leading-relaxed text-stone-600">
                  {farmer.bio}
                </p>
              )}
            </div>

            <div className="mt-5 grid gap-2.5">
              {farmerPhone ? (
                <div className="flex gap-2">
                  <a
                    href={`tel:${farmerPhone.replace(/\s+/g, "")}`}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800"
                  >
                    <Phone className="h-4 w-4" />
                    Call Farmer
                  </a>
                  <button
                    type="button"
                    aria-label="Copy phone number"
                    onClick={() => void handleCopyPhone(farmerPhone)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-3 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50"
                  >
                    {copiedPhone ? (
                      <>
                        <Check className="h-4 w-4" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <p className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-center text-xs font-medium text-stone-500">
                  Phone number not provided by farmer.
                </p>
              )}

              {validFarmerEmail && (
                <a
                  href={`mailto:${validFarmerEmail}?subject=${encodeURIComponent(
                    `Inquiry about ${crop.name}`
                  )}`}
                  className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
                >
                  <Mail className="h-4 w-4" />
                  Email Farmer
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
