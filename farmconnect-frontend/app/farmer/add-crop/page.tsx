"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ImagePlus, Sprout } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { BackendNotice } from "@/components/BackendNotice";
import {
  Button,
  ButtonLink,
  EmptyState,
  Field,
  Notice,
  Spinner,
  inputClasses,
} from "@/components/ui";
import {
  createCrop,
  createListing,
  fetchCropCatalog,
  isBackendConfigured,
  uploadListingImage,
} from "@/services/api";
import { isSupabaseConfigured } from "@/lib/supabase";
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
  const { user, loading: authLoading } = useAuth();

  const [name, setName] = useState("");
  const [category, setCategory] = useState<CropCategory>("Vegetables");
  const [catalogCrops, setCatalogCrops] = useState<BackendCropCatalogItem[]>([]);
  const [selectedCropId, setSelectedCropId] = useState<number | "">("");
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [pricePerUnit, setPricePerUnit] = useState("");
  const [unit, setUnit] = useState("kg");
  const [quantityAvailable, setQuantityAvailable] = useState("");
  const [locationInput, setLocationInput] = useState<string | null>(null);
  const [harvestDate, setHarvestDate] = useState("");
  const [isOrganic, setIsOrganic] = useState(false);
  const [description, setDescription] = useState("");

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const location = locationInput ?? user?.location ?? "";
  const canSubmit = isBackendConfigured || isSupabaseConfigured;

  useEffect(() => {
    if (!isBackendConfigured) return;
    let active = true;
    setLoadingCatalog(true);
    fetchCropCatalog()
      .then((res) => {
        if (!active) return;
        const items = res.data ?? [];
        setCatalogCrops(items);
        if (items.length > 0) setSelectedCropId(items[0].id);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load crop catalogue.");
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
      setError("Please choose an image file (PNG, JPG or WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("The photo must be under 5 MB.");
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
    if (!name.trim()) return setError("Enter a name for the listing.");
    if (Number.isNaN(price) || price <= 0) return setError("Price per unit must be greater than 0.");
    if (Number.isNaN(qty) || qty <= 0) return setError("Quantity must be greater than 0.");
    if (!location.trim()) return setError("Enter where the produce is located.");

    setSubmitting(true);
    try {
      if (isBackendConfigured) {
        if (!selectedCropId) {
          setError("Choose a crop from the catalogue.");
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
      setError(err instanceof Error ? err.message : "Could not submit the listing.");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) return <Spinner label="Loading" />;

  if (!user || user.role !== "farmer") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={Sprout}
          title="Farmer account required"
          description="Only registered farmers can add listings."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink href="/login">Log in</ButtonLink>
              <ButtonLink href="/register" variant="secondary">
                Register as a farmer
              </ButtonLink>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10 sm:px-6">
      <Link
        href="/farmer"
        className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Dashboard
      </Link>

      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Add a listing</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          An admin reviews each listing before it appears in the marketplace.
        </p>
      </div>

      <BackendNotice />
      {error && <Notice tone="error">{error}</Notice>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-8">
        <fieldset className="flex flex-col gap-5">
          <legend className="mb-4 text-sm font-semibold text-foreground">Produce</legend>
          <Field label="Listing name" htmlFor="name" required hint="What buyers will see, e.g. Fresh Roma tomatoes.">
            <input id="name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputClasses} />
          </Field>
          {isBackendConfigured ? (
            <Field label="Crop" htmlFor="crop" required>
              <select
                id="crop"
                required
                disabled={loadingCatalog}
                value={selectedCropId}
                onChange={(e) => setSelectedCropId(e.target.value ? Number(e.target.value) : "")}
                className={inputClasses}
              >
                {catalogCrops.length === 0 ? (
                  <option value="">{loadingCatalog ? "Loading crops" : "No crops available"}</option>
                ) : (
                  catalogCrops.map((crop) => (
                    <option key={crop.id} value={crop.id}>
                      {crop.crop_name} ({crop.category})
                    </option>
                  ))
                )}
              </select>
            </Field>
          ) : (
            <Field label="Category" htmlFor="category" required>
              <select id="category" value={category} onChange={(e) => setCategory(e.target.value as CropCategory)} className={inputClasses}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Description" htmlFor="description" hint="Optional. Variety, growing method, pickup notes.">
            <textarea id="description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClasses} />
          </Field>
          <label className="flex items-center gap-2.5 text-sm text-foreground">
            <input type="checkbox" checked={isOrganic} onChange={(e) => setIsOrganic(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
            Grown organically
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-5 border-t border-border pt-6">
          <legend className="mb-4 text-sm font-semibold text-foreground">Price and availability</legend>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Price (₹)" htmlFor="price" required>
              <input id="price" type="number" inputMode="decimal" min={0.01} step="0.01" required value={pricePerUnit} onChange={(e) => setPricePerUnit(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Per unit" htmlFor="unit" required>
              <select id="unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={inputClasses}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quantity" htmlFor="qty" required>
              <input id="qty" type="number" inputMode="decimal" min={0.01} step="any" required value={quantityAvailable} onChange={(e) => setQuantityAvailable(e.target.value)} className={inputClasses} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Location" htmlFor="location" required>
              <input id="location" type="text" required value={location} onChange={(e) => setLocationInput(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Harvest date" htmlFor="harvest">
              <input id="harvest" type="date" value={harvestDate} onChange={(e) => setHarvestDate(e.target.value)} className={inputClasses} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3 border-t border-border pt-6">
          <legend className="mb-4 text-sm font-semibold text-foreground">Photo</legend>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border-strong bg-surface p-6 text-center transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
            {previewUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="Selected crop photo" className="max-h-52 rounded-md object-cover" />
                <span className="text-xs font-medium text-primary">Choose a different photo</span>
              </>
            ) : (
              <>
                <ImagePlus className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                <span className="text-sm font-medium text-foreground">Upload a photo of the produce</span>
                <span className="text-xs text-muted-foreground">PNG, JPG or WebP, up to 5 MB</span>
              </>
            )}
            <input type="file" accept="image/*" onChange={handleImageChange} className="sr-only" />
          </label>
        </fieldset>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-6 sm:flex-row sm:justify-end">
          <ButtonLink href="/farmer" variant="secondary">
            Cancel
          </ButtonLink>
          <Button type="submit" loading={submitting} disabled={!canSubmit}>
            {submitting ? "Submitting" : "Submit for review"}
          </Button>
        </div>
      </form>
    </div>
  );
}
