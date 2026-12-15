"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  MapPin,
  Phone,
  PlusCircle,
  Save,
  Sprout,
  Trash2,
  Tractor,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { CropStatusBadge } from "@/components/StatusBadge";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  deleteCrop,
  fetchFarmerIncomingOrders,
  getFarmerCrops,
  isBackendConfigured,
  updateCropAvailability,
  updateCropStock,
  updateFarmerOrderItemStatus,
  updateProfile,
} from "@/services/api";
import type {
  Crop,
  FarmerIncomingOrderItem,
  OrderItemStatus,
} from "@/types/database";

export default function FarmerDashboardPage() {
  const { user, loading: authLoading, setUser, demoLogin } = useAuth();
  const [crops, setCrops] = useState<Crop[]>([]);
  const [loadingCrops, setLoadingCrops] = useState(false);

  // Profile edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState("");
  const [farmName, setFarmName] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Quick stock edit state
  const [editingCropId, setEditingCropId] = useState<string | null>(null);
  const [stockQty, setStockQty] = useState("");
  const [stockPrice, setStockPrice] = useState("");

  // Incoming orders state
  const [incomingOrders, setIncomingOrders] = useState<
    FarmerIncomingOrderItem[]
  >([]);
  const [busyOrderItemId, setBusyOrderItemId] = useState<string | null>(null);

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
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your crop listings."
          );
        }
      })
      .finally(() => {
        if (active) setLoadingCrops(false);
      });

    if (isBackendConfigured) {
      fetchFarmerIncomingOrders()
        .then((res) => {
          if (active) setIncomingOrders(res.incoming_orders ?? []);
        })
        .catch(() => {
          // Keep dashboard usable even if orders fail to load
        });
    }
    return () => {
      active = false;
    };
  }, [user]);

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
      setFeedback("Farmer profile updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update farmer profile."
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleStartEditStock = (crop: Crop) => {
    setEditingCropId(crop.id);
    setStockQty(String(crop.quantity_available));
    setStockPrice(String(crop.price_per_unit));
  };

  const handleSaveStock = async (cropId: string) => {
    const qty = Number(stockQty);
    const price = Number(stockPrice);
    if (Number.isNaN(qty) || qty < 0 || Number.isNaN(price) || price <= 0) {
      return;
    }

    const updated = await updateCropStock(cropId, qty, price);
    setCrops((prev) => prev.map((c) => (c.id === cropId ? updated : c)));
    setEditingCropId(null);
    setFeedback("Crop quantity and price updated.");
  };

  const handleDeleteCrop = async (cropId: string) => {
    setError(null);
    try {
      await deleteCrop(cropId);
      setCrops((prev) => prev.filter((c) => c.id !== cropId));
      setFeedback("Crop listing removed.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete crop listing."
      );
    }
  };

  const handleToggleAvailability = async (crop: Crop) => {
    if (!isBackendConfigured) return;
    const nextAvailability =
      crop.availability === "unavailable" ? "available" : "unavailable";
    setError(null);
    try {
      await updateCropAvailability(crop.id, nextAvailability);
      setCrops((prev) =>
        prev.map((c) =>
          c.id === crop.id ? { ...c, availability: nextAvailability } : c
        )
      );
      setFeedback(`Listing marked as ${nextAvailability}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update availability."
      );
    }
  };

  const handleOrderItemStatus = async (
    itemId: string,
    nextStatus: Exclude<OrderItemStatus, "pending">
  ) => {
    setBusyOrderItemId(itemId);
    setError(null);
    setFeedback(null);
    try {
      await updateFarmerOrderItemStatus(itemId, nextStatus);
      setIncomingOrders((prev) =>
        prev.map((item) =>
          item.id === itemId ? { ...item, item_status: nextStatus } : item
        )
      );
      setFeedback(`Order item updated to ${nextStatus}.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update order item status."
      );
    } finally {
      setBusyOrderItemId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-48 animate-pulse rounded-3xl bg-white border border-stone-200" />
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
            Farmer Portal Access Required
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Sign in with a Farmer account to manage your farm profile and
            publish crop listings.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Register as Farmer
            </Link>
            {!isSupabaseConfigured && (
              <button
                type="button"
                onClick={() => void demoLogin("farmer")}
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Use Demo Farmer
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const approvedCount = crops.filter((c) => c.status === "approved").length;
  const pendingCount = crops.filter((c) => c.status === "pending").length;
  const rejectedCount = crops.filter((c) => c.status === "rejected").length;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-stone-900">
            Farmer Dashboard
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Manage your farm contact profile, track listing approvals, and
            update available crop quantities.
          </p>
        </div>

        <Link
          href="/farmer/add-crop"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800"
        >
          <PlusCircle className="h-4 w-4" />
          Add New Crop
        </Link>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-stone-500">
            Total Listings
          </p>
          <p className="mt-2 text-3xl font-bold text-stone-900">
            {crops.length}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">
            Live in Marketplace
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {approvedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-amber-700">
            Pending Review
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-600">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-rose-700">
            Rejected
          </p>
          <p className="mt-2 text-3xl font-bold text-rose-600">
            {rejectedCount}
          </p>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Farmer Profile Card */}
        <section className="lg:col-span-4">
          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Farmer Profile
                </span>
                <h2 className="mt-1 text-xl font-bold text-stone-900">
                  {user.farm_name || user.full_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleToggleEditProfile}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {editingProfile ? "Cancel" : "Edit"}
              </button>
            </div>

            {editingProfile ? (
              <form onSubmit={handleSaveProfile} className="mt-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-600">
                    Farm Name
                  </label>
                  <input
                    type="text"
                    required
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">
                    Farmer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">
                    Location
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600">
                    Farm Bio
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingProfile ? "Saving..." : "Save Profile"}
                </button>
              </form>
            ) : (
              <div className="mt-5 space-y-3 text-sm text-stone-600">
                <p className="font-medium text-stone-900">
                  Grower: {user.full_name}
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-emerald-700" />
                  {user.phone}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-amber-600" />
                  {user.location}
                </p>
                {user.bio && (
                  <p className="rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
                    {user.bio}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Farmer Crop Listings */}
        <section className="lg:col-span-8">
          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">
                Your Crop Listings
              </h2>
              <Link
                href="/farmer/add-crop"
                className="text-sm font-semibold text-emerald-700 hover:underline"
              >
                + Add Crop
              </Link>
            </div>

            {loadingCrops ? (
              <div className="mt-6 space-y-3">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-24 animate-pulse rounded-2xl bg-stone-100"
                  />
                ))}
              </div>
            ) : crops.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-dashed border-stone-300 p-10 text-center">
                <Sprout className="mx-auto h-10 w-10 text-emerald-600" />
                <p className="mt-3 text-base font-semibold text-stone-900">
                  No crops listed yet
                </p>
                <p className="mt-1 text-sm text-stone-500">
                  Publish your first harvest to reach local consumers directly.
                </p>
                <Link
                  href="/farmer/add-crop"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white"
                >
                  <PlusCircle className="h-4 w-4" />
                  Add Your First Crop
                </Link>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {crops.map((crop) => {
                  const isEditingThis = editingCropId === crop.id;
                  return (
                    <div
                      key={crop.id}
                      className="flex flex-col gap-4 rounded-2xl border border-stone-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-4">
                        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                          {crop.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={crop.image_url}
                              alt={crop.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-emerald-700">
                              <Sprout className="h-6 w-6" />
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-stone-900">
                              {crop.name}
                            </h3>
                            <CropStatusBadge status={crop.status} />
                          </div>
                          <p className="mt-1 text-xs text-stone-500">
                            {crop.category} • {crop.location}
                          </p>

                          {isEditingThis ? (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <label className="text-xs text-stone-600">
                                Price (₹):
                                <input
                                  type="number"
                                  min={1}
                                  value={stockPrice}
                                  onChange={(e) =>
                                    setStockPrice(e.target.value)
                                  }
                                  className="ml-1.5 w-20 rounded-lg border border-stone-300 px-2 py-1 text-xs"
                                />
                              </label>
                              <label className="text-xs text-stone-600">
                                Qty ({crop.unit}):
                                <input
                                  type="number"
                                  min={0}
                                  value={stockQty}
                                  onChange={(e) => setStockQty(e.target.value)}
                                  className="ml-1.5 w-20 rounded-lg border border-stone-300 px-2 py-1 text-xs"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => void handleSaveStock(crop.id)}
                                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCropId(null)}
                                className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs text-stone-600"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <p className="mt-1.5 text-sm font-medium text-stone-800">
                              ₹{crop.price_per_unit} / {crop.unit} •{" "}
                              <span className="text-emerald-700">
                                {crop.quantity_available} {crop.unit} left
                              </span>
                            </p>
                          )}

                          {crop.status === "rejected" &&
                            crop.rejection_reason && (
                              <p className="mt-1.5 text-xs text-rose-700">
                                Admin note: {crop.rejection_reason}
                              </p>
                            )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {crop.status === "approved" && (
                          <Link
                            href={`/marketplace/${crop.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            View
                          </Link>
                        )}
                        {isBackendConfigured && (
                          <button
                            type="button"
                            onClick={() => void handleToggleAvailability(crop)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                          >
                            {crop.availability === "unavailable"
                              ? "Mark Available"
                              : "Mark Unavailable"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStartEditStock(crop)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Stock
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCrop(crop.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Incoming Orders & Fulfillment */}
      {isBackendConfigured && (
        <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Incoming Orders
              </h2>
              <p className="text-xs text-stone-500">
                Total items received: {incomingOrders.length} • Active revenue: ₹
                {incomingOrders
                  .filter((o) => o.item_status !== "cancelled")
                  .reduce((acc, o) => acc + Number(o.subtotal || 0), 0)
                  .toFixed(2)}
              </p>
            </div>
          </div>

          {incomingOrders.length === 0 ? (
            <p className="mt-4 text-sm text-stone-500">
              No incoming orders yet.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {incomingOrders.map((item) => {
                const transitions: Record<
                  OrderItemStatus,
                  Array<Exclude<OrderItemStatus, "pending">>
                > = {
                  pending: ["confirmed", "cancelled"],
                  confirmed: ["preparing", "cancelled"],
                  preparing: ["shipped"],
                  shipped: ["delivered"],
                  delivered: [],
                  cancelled: [],
                };
                const nextOptions = transitions[item.item_status] ?? [];

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-stone-900">
                          {item.crop_name}
                        </span>
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-stone-800">
                          {item.item_status}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            item.orders?.payment_status === "success"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          Payment: {item.orders?.payment_status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-600">
                        {item.quantity} {item.unit} • ₹
                        {Number(item.subtotal).toFixed(2)} • Deliver to:{" "}
                        {item.orders?.delivery_address}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {nextOptions.map((nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={busyOrderItemId === item.id}
                          onClick={() =>
                            void handleOrderItemStatus(item.id, nextSt)
                          }
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize ${
                            nextSt === "cancelled"
                              ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              : "bg-emerald-700 text-white hover:bg-emerald-800"
                          } disabled:opacity-60`}
                        >
                          {nextSt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
