import type { CropStatus, UserRole } from "@/types/database";

const CROP_STATUS_STYLES: Record<
  CropStatus,
  { label: string; classes: string }
> = {
  approved: {
    label: "Approved",
    classes: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20",
  },
  pending: {
    label: "Pending Review",
    classes: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20",
  },
  rejected: {
    label: "Rejected",
    classes: "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20",
  },
};

const ROLE_STYLES: Record<UserRole, { label: string; classes: string }> = {
  farmer: {
    label: "Farmer",
    classes: "bg-emerald-100 text-emerald-800",
  },
  consumer: {
    label: "Consumer",
    classes: "bg-sky-100 text-sky-800",
  },
  admin: {
    label: "Admin",
    classes: "bg-amber-100 text-amber-800",
  },
};

export function CropStatusBadge({ status }: { status: CropStatus }) {
  const cfg = CROP_STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const cfg = ROLE_STYLES[role];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
