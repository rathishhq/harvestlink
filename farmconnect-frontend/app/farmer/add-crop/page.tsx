"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ImagePlus,
  Leaf,
  Tractor,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  createCrop,
  createListing,
  fetchCropCatalog,
  isBackendConfigured,
  uploadListingImage,
} from "@/services/api";
import type { BackendCropCatalogItem, CropCategory } from "@/types/database";

const CATEGORIES: CropCategory[] = [
  "Vegetables",
  "Fruits",
  "Grains",
  "Pulses",
  "Spices",
  "Dairy & Honey",
  "Other",
];

const UNITS = ["kg", "quintal", "crate", "bunch", "dozen", "litre"];

export default function AddCropPage() {
  const router = useRouter();
  const { user, loading: authLoading, demoLogin } = useAuth();

  const [name, setName] = useState("");
  const [category, setCategory] = useState<CropCategory>("Vegetables");
  const [catalogCrops, setCatalogCrops] = useState<BackendCropCatalogItem[]>(
    []
  );
  const [selectedCropId, setSelectedCropId] = useState<number | "">("");
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [pricePerUnit, setPricePerUnit] = useState("");
  const [unit, setUnit] = useState("kg");
  const [quantityAvailable, setQuantityAvailable] = useState("");
  const [locationInput, setLocationInput] = useState<string | null>(null);
  const [harvestDate, setHarvestDate] = useState("");
  const [isOrganic, setIsOrganic] = useState(true);
  const [description, setDescription] = useState("");

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const location = locationInput ?? user?.location ?? "";

  useEffect(() => {
    if (!isBackendConfigured) return;
    let active = true;
    setLoadingCatalog(true);
    fetchCropCatalog()
      .then((res) => {
        if (!active) return;
        const items = res.data ?? [];
        setCatalogCrops(items);
        if (items.length > 0) {
          setSelectedCropId(items[0].id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load crop catalogue."
          );
        }
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (PNG, JPG, WebP).");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be under 5 MB.");
      return;
    }

    setError(null);
    setImageFile(file);

    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const price = Number(pricePerUnit);
    const qty = Number(quantityAvailable);

    if (Number.isNaN(price) || price <= 0) {
      setError("Price per unit must be greater than 0.");
      return;
    }
    if (Number.isNaN(qty) || qty <= 0) {
      setError("Available quantity must be greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      if (isBackendConfigured) {
        if (!selectedCropId) {
          setError("Please select a crop from the catalogue.");
          setSubmitting(false);
          return;
        }

        let uploadedImageUrl: string | null = null;
        if (imageFile) {
          const uploadRes = await uploadListingImage(imageFile);
          uploadedImageUrl = uploadRes.image.image_url;
        }

        await createListing({
          crop_id: Number(selectedCropId),
          listing_name: name.trim(),
          price,
          quantity: qty,
          unit,
          location: location.trim(),
          harvest_date: harvestDate || null,
          is_organic: isOrganic,
          description: description.trim(),
          image_url: uploadedImageUrl,
        });
      } else {
        await createCrop(user.id, {
          name,
          category,
          description,
          price_per_unit: price,
          unit,
          quantity_available: qty,
          location,
          harvest_date: harvestDate || undefined,
          is_organic: isOrganic,
          image_file: imageFile,
        });
      }
      router.push("/farmer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish crop.");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="h-96 animate-pulse rounded-3xl bg-white border border-stone-200" />
      </div>
    );
  }

  if (!user || user.role !== "farmer") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-xs">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <Tractor className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-stone-900">
            Farmer Account Required
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Only registered farmers can submit new crop listings.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Sign In
            </Link>
            {!isSupabaseConfigured && (
              <button
                type="button"
                onClick={() => void demoLogin("farmer")}
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-800"
              >
                Use Demo Farmer
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        href="/farmer"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-emerald-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Farmer Dashboard
      </Link>

      <div className="mt-4 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs sm:p-10">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">
            Add New Crop Listing
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Enter accurate crop details, pricing, and upload a photo. New
            listings are reviewed by an Admin before appearing in the
            Marketplace.
          </p>
        </div>

        {error && (
          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Image Upload */}
          <div>
            <label className="block text-sm font-medium text-stone-700">
              Crop Photo
            </label>
            <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 p-6 text-center transition hover:border-emerald-500 hover:bg-emerald-50/40">
              {previewUrl ? (
                <div className="w-full space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Crop preview"
                    className="mx-auto max-h-56 rounded-xl object-cover shadow-xs"
                  />
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <Upload className="h-3.5 w-3.5" />
                    Click to replace image
                  </p>
                </div>
              ) : (
                <>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <ImagePlus className="h-6 w-6" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-stone-800">
                    Upload a fresh harvest photo
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    PNG, JPG, or WebP up to 5 MB
                  </p>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Crop Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Organic Roma Tomatoes"
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700">
                {isBackendConfigured ? "Crop Catalogue" : "Category"}
              </label>
              {isBackendConfigured ? (
                <select
                  required
                  disabled={loadingCatalog}
                  value={selectedCropId}
                  onChange={(e) =>
                    setSelectedCropId(
                      e.target.value ? Number(e.target.value) : ""
                    )
                  }
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                >
                  {catalogCrops.length === 0 ? (
                    <option value="">
                      {loadingCatalog
                        ? "Loading crops..."
                        : "No crops available"}
                    </option>
                  ) : (
                    catalogCrops.map((crop) => (
                      <option key={crop.id} value={crop.id}>
                        {crop.crop_name} ({crop.category})
                      </option>
                    ))
                  )}
                </select>
              ) : (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CropCategory)}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Price per Unit (₹)
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.5"
                value={pricePerUnit}
                onChange={(e) => setPricePerUnit(e.target.value)}
                placeholder="45"
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700">
                Unit
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700">
                Available Quantity
              </label>
              <input
                type="number"
                required
                min={1}
                value={quantityAvailable}
                onChange={(e) => setQuantityAvailable(e.target.value)}
                placeholder="150"
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Pickup / Farm Location
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="e.g., Mandya, Karnataka"
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700">
                Harvest Date (Optional)
              </label>
              <input
                type="date"
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700">
              Crop Description &amp; Quality Notes
            </label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe variety, freshness, packaging, minimum order or pickup hours..."
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <label className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 cursor-pointer">
            <input
              type="checkbox"
              checked={isOrganic}
              onChange={(e) => setIsOrganic(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-800">
              <Leaf className="h-4 w-4 text-emerald-700" />
              Grown organically / without synthetic pesticides
            </span>
          </label>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {submitting ? "Submitting Listing..." : "Submit Crop for Review"}
            </button>
            <Link
              href="/farmer"
              className="rounded-xl border border-stone-300 px-6 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
