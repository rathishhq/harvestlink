import type { CropStatus, ListingAvailability, UserRole } from "@/types/database";

const BASE =
  "inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const CROP_STATUS_STYLES: Record<CropStatus, { label: string; classes: string; dot: string }> = {
  approved: { label: "Approved", classes: "bg-accent-soft text-primary", dot: "bg-accent" },
  pending: { label: "Pending review", classes: "bg-warning-soft text-warning", dot: "bg-warning" },
  rejected: { label: "Rejected", classes: "bg-danger-soft text-danger", dot: "bg-danger" },
};

const ROLE_LABELS: Record<UserRole, string> = {
  farmer: "Farmer",
  consumer: "Consumer",
  admin: "Admin",
};

export function CropStatusBadge({ status }: { status: CropStatus }) {
  const cfg = CROP_STATUS_STYLES[status] ?? CROP_STATUS_STYLES.pending;
  return (
    <span className={`${BASE} ${cfg.classes}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

export function AvailabilityBadge({ availability }: { availability?: ListingAvailability }) {
  const available = availability !== "unavailable";
  return (
    <span
      className={`${BASE} ${
        available ? "bg-muted text-foreground" : "bg-muted text-muted-foreground"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${available ? "bg-accent" : "bg-subtle-foreground"}`}
        aria-hidden="true"
      />
      {available ? "Available" : "Unavailable"}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span className={`${BASE} border border-border bg-surface text-muted-foreground`}>
      {ROLE_LABELS[role]}
    </span>
  );
}
