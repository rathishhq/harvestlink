"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Phone,
  ShieldCheck,
  Sprout,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { CropStatusBadge } from "@/components/StatusBadge";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminUsers,
  getAdminCrops,
  initiateOrderRefund,
  isBackendConfigured,
  moderateCropListing,
  updateAdminUserRole,
} from "@/services/api";
import type {
  AdminOverview,
  AdminUserRecord,
  Crop,
  CropStatus,
  Order,
  UserRole,
} from "@/types/database";

const TABS: Array<{ key: CropStatus | "all"; label: string }> = [
  { key: "pending", label: "Pending Review" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All Listings" },
];

export default function AdminDashboardPage() {
  const { user, loading: authLoading, demoLogin } = useAuth();
  const [activeTab, setActiveTab] = useState<CropStatus | "all">("pending");
  const [section, setSection] = useState<"listings" | "users" | "orders">(
    "listings"
  );
  const [allCrops, setAllCrops] = useState<Crop[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionNote, setRejectionNote] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== "admin") return;
    let active = true;
    setLoading(true);
    setError(null);
    getAdminCrops("all")
      .then((data) => {
        if (active) setAllCrops(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load admin listings."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (isBackendConfigured) {
      fetchAdminOverview()
        .then((res) => {
          if (active) setOverview(res.overview);
        })
        .catch(() => {});
      fetchAdminUsers()
        .then((res) => {
          if (active) setUsers(res.users ?? []);
        })
        .catch(() => {});
      fetchAdminOrders()
        .then((res) => {
          if (active) setOrders(res.orders ?? []);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [user]);

  const crops = useMemo(
    () =>
      activeTab === "all"
        ? allCrops
        : allCrops.filter((item) => item.status === activeTab),
    [activeTab, allCrops]
  );

  const handleDecision = async (
    cropId: string,
    decision: "approved" | "rejected",
    reason?: string
  ) => {
    setError(null);
    try {
      const updated = await moderateCropListing(cropId, decision, reason);
      setAllCrops((prev) =>
        prev.map((c) =>
          c.id === cropId
            ? {
                ...c,
                status: updated.status,
                rejection_reason:
                  decision === "rejected"
                    ? reason?.trim() || updated.rejection_reason || null
                    : null,
              }
            : c
        )
      );
      setRejectingId(null);
      setRejectionNote("");
      const targetCrop = allCrops.find((c) => c.id === cropId);
      const label = targetCrop?.name || updated.name;
      setFeedback(
        decision === "approved"
          ? `"${label}" approved and published to Marketplace.`
          : `"${label}" marked as rejected.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update listing status."
      );
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    setError(null);
    try {
      const res = await updateAdminUserRole(userId, role);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: res.user.role } : u))
      );
      setFeedback("User role updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update user role."
      );
    }
  };

  const handleRefund = async (orderId: string) => {
    setError(null);
    try {
      const res = await initiateOrderRefund(orderId);
      setFeedback(
        `Refund status for order #${orderId.slice(0, 8)}: ${res.refund_status}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to initiate refund."
      );
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-48 animate-pulse rounded-3xl border border-stone-200 bg-white" />
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-xs">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-stone-900">
            Admin Authorization Required
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Sign in with an Admin account to approve or reject farmer crop
            listings.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Sign In
            </Link>
            {!isSupabaseConfigured && (
              <button
                type="button"
                onClick={() => void demoLogin("admin")}
                className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
              >
                Use Demo Admin
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const pendingCount = allCrops.filter((c) => c.status === "pending").length;
  const approvedCount = allCrops.filter((c) => c.status === "approved").length;
  const rejectedCount = allCrops.filter((c) => c.status === "rejected").length;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700">
          <ShieldCheck className="h-4 w-4" />
          Listing Moderation Console
        </span>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900">
          Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Review submitted farmer listings and approve or reject them before
          they appear in the public marketplace.
        </p>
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

      {isBackendConfigured && (
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "listings", label: "Listing Moderation" },
              { key: "users", label: `Users (${overview?.users.total ?? users.length})` },
              { key: "orders", label: `Orders (${overview?.orders.total ?? orders.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                section === item.key
                  ? "bg-stone-900 text-white"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-amber-700">
            Pending Review
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-600">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">
            Approved
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {approvedCount}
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
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-stone-500">
            Total Submissions
          </p>
          <p className="mt-2 text-3xl font-bold text-stone-900">
            {allCrops.length}
          </p>
        </div>
      </div>

      {section === "users" && isBackendConfigured ? (
        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-3">
          <h2 className="text-lg font-bold text-stone-900">
            Platform Users ({users.length})
          </h2>
          <div className="divide-y divide-stone-100">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-stone-900">
                    {u.full_name || "Unnamed User"}
                  </p>
                  <p className="text-xs text-stone-500">
                    {u.phone || "No phone"}
                    {u.farmer
                      ? ` • ${u.farmer.village}, ${u.farmer.district}`
                      : ""}
                  </p>
                </div>
                <select
                  value={u.role}
                  onChange={(e) =>
                    void handleRoleChange(u.id, e.target.value as UserRole)
                  }
                  className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800"
                >
                  <option value="consumer">consumer</option>
                  <option value="farmer">farmer</option>
                  <option value="admin">admin</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      ) : section === "orders" && isBackendConfigured ? (
        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-lg font-bold text-stone-900">
            Platform Orders ({orders.length})
          </h2>
          {orders.length === 0 ? (
            <p className="text-sm text-stone-500">No orders recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 p-4 text-sm"
                >
                  <div>
                    <p className="font-bold text-stone-900">
                      Order #{order.id.slice(0, 8)} • ₹
                      {Number(order.total_amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-stone-500">
                      Status: {order.status} • Payment: {order.payment_status} •{" "}
                      {order.delivery_address}
                    </p>
                  </div>
                  {order.payment_status === "success" &&
                    order.status === "cancelled" && (
                      <button
                        type="button"
                        onClick={() => void handleRefund(order.id)}
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        Queue Refund
                      </button>
                    )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-4">
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-50"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Moderation List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-2xl border border-stone-200 bg-white"
            />
          ))}
        </div>
      ) : crops.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <Sprout className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-lg font-semibold text-stone-900">
            No listings in this queue
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Switch tabs above to inspect other submissions.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {crops.map((crop) => (
            <div
              key={crop.id}
              className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="h-28 w-36 shrink-0 overflow-hidden rounded-2xl bg-stone-100">
                    {crop.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={crop.image_url}
                        alt={crop.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-emerald-700">
                        <Sprout className="h-8 w-8" />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-stone-900">
                        {crop.name}
                      </h2>
                      <CropStatusBadge status={crop.status} />
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
                        {crop.category}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-emerald-800">
                      ₹{crop.price_per_unit} / {crop.unit} •{" "}
                      {crop.quantity_available} {crop.unit} available
                    </p>

                    <p className="max-w-2xl text-sm text-stone-600">
                      {crop.description}
                    </p>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-stone-500">
                      <span className="font-medium text-stone-700">
                        Farmer: {crop.farmer?.full_name || "Unknown"} (
                        {crop.farmer?.farm_name || "Local Farm"})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" />
                        {crop.farmer?.phone || "N/A"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {crop.location}
                      </span>
                    </div>

                    {crop.status === "rejected" && crop.rejection_reason && (
                      <p className="text-xs font-medium text-rose-700">
                        Rejection reason: {crop.rejection_reason}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  {crop.status !== "approved" && (
                    <button
                      type="button"
                      onClick={() => void handleDecision(crop.id, "approved")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve
                    </button>
                  )}

                  {crop.status !== "rejected" && (
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(
                          rejectingId === crop.id ? null : crop.id
                        );
                        setRejectionNote("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </button>
                  )}
                </div>
              </div>

              {rejectingId === crop.id && (
                <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={rejectionNote}
                    onChange={(e) => setRejectionNote(e.target.value)}
                    placeholder="Optional reason for rejection (e.g., unclear price or missing harvest details)..."
                    className="flex-1 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-rose-500"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleDecision(crop.id, "rejected", rejectionNote)
                      }
                      className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800"
                    >
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectingId(null)}
                      className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
