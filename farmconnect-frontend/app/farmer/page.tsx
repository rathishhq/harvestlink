"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, MapPin, Pencil, Phone, Plus, Sprout, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { AvailabilityBadge, CropStatusBadge } from "@/components/StatusBadge";
import {
  Button,
  ButtonLink,
  Dialog,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  Spinner,
  buttonClasses,
  cx,
  formatPrice,
  inputClasses,
} from "@/components/ui";
import {
  deleteCrop,
  getFarmerCrops,
  isBackendConfigured,
  updateCropAvailability,
  updateCropStock,
  updateProfile,
} from "@/services/api";
import type { Crop, CropStatus } from "@/types/database";

type StatusFilter = CropStatus | "all";

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "approved", label: "Approved" },
  { value: "pending", label: "Pending" },
  { value: "rejected", label: "Rejected" },
];

export default function FarmerDashboardPage() {
  const { user, loading: authLoading, setUser } = useAuth();
  const [crops, setCrops] = useState<Crop[]>([]);
  const [loadingCrops, setLoadingCrops] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState("");
  const [farmName, setFarmName] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingCropId, setEditingCropId] = useState<string | null>(null);
  const [stockQty, setStockQty] = useState("");
  const [stockPrice, setStockPrice] = useState("");
  const [stockError, setStockError] = useState<string | null>(null);
  const [busyCropId, setBusyCropId] = useState<string | null>(null);
  const [cropToDelete, setCropToDelete] = useState<Crop | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user || user.role !== "farmer") return;
    let active = true;
    setLoadingCrops(true);
    setError(null);
    getFarmerCrops(user.id)
      .then((list) => {
        if (active) setCrops(list);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : "Unable to load your listings.");
      })
      .finally(() => {
        if (active) setLoadingCrops(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const flash = (message: string) => {
    setError(null);
    setFeedback(message);
  };

  const handleToggleEditProfile = () => {
    if (!editingProfile && user) {
      setFullName(user.full_name);
      setFarmName(user.farm_name ?? "");
      setPhone(user.phone);
      setLocation(user.location);
      setBio(user.bio ?? "");
    }
    setEditingProfile((prev) => !prev);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    setFeedback(null);
    try {
      const updated = await updateProfile(user.id, {
        full_name: fullName,
        farm_name: farmName,
        phone,
        location,
        bio,
      });
      setUser(updated);
      setEditingProfile(false);
      flash("Profile updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleStartEditStock = (crop: Crop) => {
    setEditingCropId(crop.id);
    setStockQty(String(crop.quantity_available));
    setStockPrice(String(crop.price_per_unit));
    setStockError(null);
  };

  const handleSaveStock = async (cropId: string) => {
    const qty = Number(stockQty);
    const price = Number(stockPrice);
    if (stockQty.trim() === "" || Number.isNaN(qty) || qty < 0) {
      setStockError("Quantity must be 0 or more.");
      return;
    }
    if (stockPrice.trim() === "" || Number.isNaN(price) || price <= 0) {
      setStockError("Price must be greater than 0.");
      return;
    }
    setBusyCropId(cropId);
    try {
      const updated = await updateCropStock(cropId, qty, price);
      setCrops((prev) => prev.map((c) => (c.id === cropId ? updated : c)));
      setEditingCropId(null);
      flash("Price and quantity updated.");
    } catch (err) {
      setStockError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setBusyCropId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!cropToDelete) return;
    setDeleting(true);
    try {
      await deleteCrop(cropToDelete.id);
      setCrops((prev) => prev.filter((c) => c.id !== cropToDelete.id));
      flash(`"${cropToDelete.name}" was deleted.`);
      setCropToDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete listing.");
      setCropToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const closeDelete = useCallback(() => {
    if (!deleting) setCropToDelete(null);
  }, [deleting]);

  const handleToggleAvailability = async (crop: Crop) => {
    if (!isBackendConfigured) return;
    const next = crop.availability === "unavailable" ? "available" : "unavailable";
    setBusyCropId(crop.id);
    try {
      await updateCropAvailability(crop.id, next);
      setCrops((prev) => prev.map((c) => (c.id === crop.id ? { ...c, availability: next } : c)));
      flash(`"${crop.name}" marked ${next}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update availability.");
    } finally {
      setBusyCropId(null);
    }
  };

  if (authLoading) return <Spinner label="Loading your dashboard" />;

  if (!user || user.role !== "farmer") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={Sprout}
          title="Log in with a farmer account"
          description="The farmer dashboard is where you add listings and keep prices and stock up to date."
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

  const counts = {
    all: crops.length,
    approved: crops.filter((c) => c.status === "approved").length,
    pending: crops.filter((c) => c.status === "pending").length,
    rejected: crops.filter((c) => c.status === "rejected").length,
  };
  const visibleCrops =
    statusFilter === "all" ? crops : crops.filter((c) => c.status === statusFilter);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6">
      <PageHeader
        eyebrow="Farmer dashboard"
        title={user.farm_name || user.full_name}
        description="Keep prices and quantities current so buyers know what you have."
        actions={
          <ButtonLink href="/farmer/add-crop">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add listing
          </ButtonLink>
        }
      />

      {feedback && <Notice tone="success">{feedback}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid gap-8 lg:grid-cols-12">
        <section aria-labelledby="listings-heading" className="flex flex-col gap-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="listings-heading" className="text-base font-semibold text-foreground">
              Your listings
            </h2>
            <div role="tablist" aria-label="Filter by status" className="flex gap-1 rounded-md bg-muted p-1">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value}
                  role="tab"
                  type="button"
                  aria-selected={statusFilter === tab.value}
                  onClick={() => setStatusFilter(tab.value)}
                  className={cx(
                    "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                    statusFilter === tab.value
                      ? "bg-surface text-foreground shadow-card"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label} <span className="tabular-nums text-subtle-foreground">{counts[tab.value]}</span>
                </button>
              ))}
            </div>
          </div>

          {loadingCrops ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : crops.length === 0 ? (
            <EmptyState
              icon={Sprout}
              title="No listings yet"
              description="Add your first crop. An admin will review it before it appears in the marketplace."
              action={<ButtonLink href="/farmer/add-crop">Add your first listing</ButtonLink>}
            />
          ) : visibleCrops.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong px-4 py-8 text-center text-sm text-muted-foreground">
              No {statusFilter} listings.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
              {visibleCrops.map((crop) => {
                const isEditingThis = editingCropId === crop.id;
                const busy = busyCropId === crop.id;
                return (
                  <li key={crop.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                      {crop.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={crop.image_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-subtle-foreground">
                          <Sprout className="h-5 w-5" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-foreground">{crop.name}</h3>
                        <CropStatusBadge status={crop.status} />
                        {crop.status === "approved" && (
                          <AvailabilityBadge availability={crop.availability} />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {crop.category} · {crop.location}
                      </p>

                      {isEditingThis ? (
                        <form
                          className="flex flex-col gap-2 pt-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveStock(crop.id);
                          }}
                        >
                          <div className="flex flex-wrap items-end gap-2">
                            <div className="flex flex-col gap-1">
                              <label htmlFor={`price-${crop.id}`} className="text-xs text-muted-foreground">
                                {`Price (₹ / ${crop.unit})`}
                              </label>
                              <input
                                id={`price-${crop.id}`}
                                type="number"
                                min={0.01}
                                step="0.01"
                                value={stockPrice}
                                onChange={(e) => setStockPrice(e.target.value)}
                                className={cx(inputClasses, "h-8 w-28 py-1")}
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label htmlFor={`qty-${crop.id}`} className="text-xs text-muted-foreground">
                                Quantity ({crop.unit})
                              </label>
                              <input
                                id={`qty-${crop.id}`}
                                type="number"
                                min={0}
                                step="any"
                                value={stockQty}
                                onChange={(e) => setStockQty(e.target.value)}
                                className={cx(inputClasses, "h-8 w-28 py-1")}
                              />
                            </div>
                            <Button type="submit" size="sm" loading={busy}>
                              Save
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setEditingCropId(null)}>
                              Cancel
                            </Button>
                          </div>
                          {stockError && <p className="text-xs text-danger">{stockError}</p>}
                        </form>
                      ) : (
                        <p className="text-sm text-foreground tabular-nums">
                          <span className="font-semibold text-primary">{formatPrice(crop.price_per_unit)}</span>
                          <span className="text-muted-foreground"> / {crop.unit}</span>
                          <span className="text-subtle-foreground"> · </span>
                          {crop.quantity_available} {crop.unit} left
                        </p>
                      )}

                      {crop.status === "rejected" && crop.rejection_reason && (
                        <p className="rounded-sm bg-danger-soft px-2 py-1 text-xs text-danger">
                          Reason: {crop.rejection_reason}
                        </p>
                      )}
                      {crop.status === "pending" && (
                        <p className="text-xs text-muted-foreground">Waiting for admin review.</p>
                      )}
                    </div>

                    {!isEditingThis && (
                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        {crop.status === "approved" && (
                          <Link
                            href={`/marketplace/${crop.id}`}
                            className={buttonClasses("ghost", "sm")}
                            aria-label={`View ${crop.name} in marketplace`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            View
                          </Link>
                        )}
                        {isBackendConfigured && crop.status === "approved" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleToggleAvailability(crop)}
                          >
                            {crop.availability === "unavailable" ? "Mark available" : "Mark unavailable"}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleStartEditStock(crop)}
                          aria-label={`Edit price and quantity for ${crop.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:bg-danger-soft hover:text-danger"
                          onClick={() => setCropToDelete(crop)}
                          aria-label={`Delete ${crop.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside aria-labelledby="profile-heading" className="flex flex-col gap-4 lg:col-span-4">
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="profile-heading" className="text-base font-semibold text-foreground">
                Contact profile
              </h2>
              <Button variant="ghost" size="sm" onClick={handleToggleEditProfile}>
                {editingProfile ? "Cancel" : "Edit"}
              </Button>
            </div>

            {editingProfile ? (
              <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
                <Field label="Farm name" htmlFor="p-farm">
                  <input id="p-farm" type="text" required value={farmName} onChange={(e) => setFarmName(e.target.value)} className={inputClasses} />
                </Field>
                <Field label="Your name" htmlFor="p-name">
                  <input id="p-name" type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClasses} />
                </Field>
                <Field label="Phone" htmlFor="p-phone">
                  <input id="p-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClasses} />
                </Field>
                <Field label="Location" htmlFor="p-loc">
                  <input id="p-loc" type="text" required value={location} onChange={(e) => setLocation(e.target.value)} className={inputClasses} />
                </Field>
                <Field label="About your farm" htmlFor="p-bio">
                  <textarea id="p-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className={inputClasses} />
                </Field>
                <Button type="submit" loading={savingProfile} className="w-full">
                  Save profile
                </Button>
              </form>
            ) : (
              <dl className="flex flex-col gap-2.5 text-sm">
                <div>
                  <dt className="sr-only">Name</dt>
                  <dd className="font-medium text-foreground">{user.full_name}</dd>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <dt className="sr-only">Phone</dt>
                  <dd>{user.phone || "No phone number"}</dd>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <dt className="sr-only">Location</dt>
                  <dd>{user.location || "No location"}</dd>
                </div>
                {user.bio && (
                  <div className="border-t border-border pt-2.5">
                    <dt className="sr-only">About</dt>
                    <dd className="leading-relaxed text-muted-foreground">{user.bio}</dd>
                  </div>
                )}
              </dl>
            )}
            {!editingProfile && !user.phone && (
              <Notice tone="warning">Add a phone number so buyers can contact you.</Notice>
            )}
          </div>
          <p className="px-1 text-xs leading-relaxed text-subtle-foreground">
            Buyers see these details on each of your listings.
          </p>
        </aside>
      </div>

      <Dialog
        open={cropToDelete !== null}
        onClose={closeDelete}
        title={`Delete "${cropToDelete?.name ?? ""}"?`}
        description="This removes the listing for good. Buyers will no longer see it."
        footer={
          <>
            <Button variant="secondary" onClick={closeDelete} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void handleConfirmDelete()}>
              Delete listing
            </Button>
          </>
        }
      />
    </div>
  );
}
