"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, MapPin, Phone, ShieldCheck, Sprout, X } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { CropStatusBadge, RoleBadge } from "@/components/StatusBadge";
import {
  Button,
  ButtonLink,
  Dialog,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  Spinner,
  cx,
  formatDate,
  formatPrice,
  inputClasses,
} from "@/components/ui";
import {
  fetchAdminOverview,
  fetchAdminUsers,
  getAdminCrops,
  isBackendConfigured,
  moderateCropListing,
  updateAdminUserRole,
} from "@/services/api";
import type { AdminOverview, AdminUserRecord, Crop, CropStatus, UserRole } from "@/types/database";

const TABS: Array<{ key: CropStatus | "all"; label: string }> = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [section, setSection] = useState<"listings" | "users">("listings");
  const [activeTab, setActiveTab] = useState<CropStatus | "all">("pending");
  const [allCrops, setAllCrops] = useState<Crop[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Crop | null>(null);
  const [rejectionNote, setRejectionNote] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== "admin") return;
    let active = true;
    setLoading(true);
    getAdminCrops("all")
      .then((data) => {
        if (active) setAllCrops(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load listings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    if (isBackendConfigured) {
      fetchAdminOverview()
        .then((res) => active && setOverview(res.overview))
        .catch(() => {});
      fetchAdminUsers()
        .then((res) => active && setUsers(res.users ?? []))
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [user]);

  const crops = useMemo(
    () => (activeTab === "all" ? allCrops : allCrops.filter((c) => c.status === activeTab)),
    [activeTab, allCrops]
  );

  const counts = useMemo(
    () => ({
      pending: overview?.listings.pending ?? allCrops.filter((c) => c.status === "pending").length,
      approved: overview?.listings.approved ?? allCrops.filter((c) => c.status === "approved").length,
      rejected: overview?.listings.rejected ?? allCrops.filter((c) => c.status === "rejected").length,
      all: overview?.listings.total ?? allCrops.length,
    }),
    [overview, allCrops]
  );

  const handleDecision = async (crop: Crop, decision: "approved" | "rejected", reason?: string) => {
    setError(null);
    setFeedback(null);
    setBusyId(crop.id);
    try {
      const updated = await moderateCropListing(crop.id, decision, reason);
      setAllCrops((prev) =>
        prev.map((c) =>
          c.id === crop.id
            ? {
                ...c,
                status: updated.status,
                rejection_reason: decision === "rejected" ? reason?.trim() || null : null,
              }
            : c
        )
      );
      setFeedback(decision === "approved" ? `"${crop.name}" is now live.` : `"${crop.name}" was rejected.`);
      setRejecting(null);
      setRejectionNote("");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not update the listing.";
      if (decision === "rejected") setRejectError(message);
      else setError(message);
    } finally {
      setBusyId(null);
    }
  };

  const submitRejection = () => {
    if (!rejecting) return;
    if (rejectionNote.trim().length < 5) {
      setRejectError("Give the farmer a short reason (at least 5 characters).");
      return;
    }
    void handleDecision(rejecting, "rejected", rejectionNote.trim());
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    setBusyId(userId);
    setError(null);
    try {
      const res = await updateAdminUserRole(userId, role);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: res.user.role } : u)));
      setFeedback("Role updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update role.");
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) return <Spinner label="Loading admin" />;

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <EmptyState
          icon={ShieldCheck}
          title="Admin access required"
          description="Log in with an admin account to review listings."
          action={<ButtonLink href="/login">Log in</ButtonLink>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6">
      <PageHeader
        eyebrow="Admin"
        title="Listing review"
        description="Approve listings so they appear in the marketplace, or reject them with a reason the farmer can act on."
      />

      {isBackendConfigured && (
        <nav aria-label="Admin sections" className="flex gap-6 border-b border-border">
          {(
            [
              { key: "listings", label: "Listings" },
              { key: "users", label: "Users" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key)}
              aria-current={section === item.key ? "page" : undefined}
              className={cx(
                "-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors",
                section === item.key
                  ? "border-accent text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
              {item.key === "listings" && counts.pending > 0 && (
                <span className="ml-1.5 rounded-sm bg-warning-soft px-1.5 py-0.5 text-xs text-warning tabular-nums">
                  {counts.pending}
                </span>
              )}
            </button>
          ))}
        </nav>
      )}

      {feedback && <Notice tone="success">{feedback}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      {section === "users" && isBackendConfigured ? (
        <section aria-label="Users" className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-border bg-muted text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Name</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Phone</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Joined</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{u.full_name || "Unnamed"}</span>
                        <RoleBadge role={u.role} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{u.phone || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(u.created_at) ?? "—"}</td>
                    <td className="px-4 py-3">
                      <label htmlFor={`role-${u.id}`} className="sr-only">
                        Role for {u.full_name || "user"}
                      </label>
                      <select
                        id={`role-${u.id}`}
                        value={u.role}
                        disabled={busyId === u.id || u.id === user.id}
                        onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                        className={cx(inputClasses, "h-8 w-32 py-1")}
                      >
                        <option value="consumer">Buyer</option>
                        <option value="farmer">Farmer</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      ) : (
        <section aria-label="Listings" className="flex flex-col gap-4">
          <div role="tablist" aria-label="Filter by status" className="flex gap-1 self-start rounded-md bg-muted p-1">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={cx(
                  "rounded-sm px-3 py-1 text-sm font-medium transition-colors",
                  activeTab === tab.key
                    ? "bg-surface text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label} <span className="tabular-nums text-subtle-foreground">{counts[tab.key]}</span>
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : crops.length === 0 ? (
            <EmptyState
              icon={Sprout}
              title={activeTab === "pending" ? "Nothing waiting for review" : `No ${activeTab === "all" ? "" : activeTab + " "}listings`}
              description={activeTab === "pending" ? "New listings from farmers will show up here." : undefined}
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
              {crops.map((crop) => {
                const farmer = crop.farmer;
                const busy = busyId === crop.id;
                return (
                  <li key={crop.id} className="flex flex-col gap-4 p-4 md:flex-row md:items-start">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-md bg-muted">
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
                        <h2 className="font-semibold text-foreground">{crop.name}</h2>
                        <CropStatusBadge status={crop.status} />
                        {crop.is_organic && <span className="text-xs text-muted-foreground">Organic</span>}
                      </div>
                      <p className="text-sm tabular-nums">
                        <span className="font-semibold text-primary">{formatPrice(crop.price_per_unit)}</span>
                        <span className="text-muted-foreground"> / {crop.unit} · {crop.quantity_available} {crop.unit} · {crop.category}</span>
                      </p>
                      {crop.description && (
                        <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{crop.description}</p>
                      )}
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {farmer?.farm_name || farmer?.full_name || "Unknown farmer"}
                        </span>
                        {farmer?.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" aria-hidden="true" />
                            {farmer.phone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {crop.location}
                        </span>
                        {formatDate(crop.created_at) && <span>Submitted {formatDate(crop.created_at)}</span>}
                      </p>
                      {crop.status === "rejected" && crop.rejection_reason && (
                        <p className="rounded-sm bg-danger-soft px-2 py-1 text-xs text-danger">
                          Reason: {crop.rejection_reason}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {crop.status !== "approved" && (
                        <Button size="sm" loading={busy && !rejecting} disabled={busy} onClick={() => void handleDecision(crop, "approved")}>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Approve
                        </Button>
                      )}
                      {crop.status !== "rejected" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => {
                            setRejecting(crop);
                            setRejectionNote("");
                            setRejectError(null);
                          }}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Reject
                        </Button>
                      )}
                      {crop.status === "approved" && (
                        <Link href={`/marketplace/${crop.id}`} className="text-sm font-medium text-primary hover:underline">
                          View
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <Dialog
        open={rejecting !== null}
        onClose={() => busyId === null && setRejecting(null)}
        title={`Reject "${rejecting?.name ?? ""}"?`}
        description="The farmer will see this reason on their dashboard."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejecting(null)} disabled={busyId !== null}>
              Cancel
            </Button>
            <Button variant="danger" loading={busyId !== null} onClick={submitRejection}>
              Reject listing
            </Button>
          </>
        }
      >
        <Field label="Reason" htmlFor="reject-reason" error={rejectError ?? undefined}>
          <textarea
            id="reject-reason"
            rows={3}
            value={rejectionNote}
            onChange={(e) => setRejectionNote(e.target.value)}
            placeholder="e.g. Photo is unclear, please upload a photo of the actual produce."
            className={inputClasses}
          />
        </Field>
      </Dialog>
    </div>
  );
}
