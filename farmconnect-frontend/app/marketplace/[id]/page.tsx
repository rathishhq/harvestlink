"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Copy,
  Leaf,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Sprout,
} from "lucide-react";
import { AvailabilityBadge } from "@/components/StatusBadge";
import { BackendNotice, isLiveDataConfigured } from "@/components/BackendNotice";
import {
  ButtonLink,
  EmptyState,
  buttonClasses,
  cx,
  formatDate,
  formatPrice,
  inputClasses,
} from "@/components/ui";
import { getCropById } from "@/services/api";
import type { Crop } from "@/types/database";

function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export default function CropDetailsPage() {
  const params = useParams<{ id: string }>();
  const cropId = params?.id;

  const [crop, setCrop] = useState<Crop | null>(null);
  const [loading, setLoading] = useState(isLiveDataConfigured);
  const [desiredQty, setDesiredQty] = useState(5);
  const [copiedPhone, setCopiedPhone] = useState(false);

  useEffect(() => {
    if (!cropId || !isLiveDataConfigured) return;
    let active = true;
    getCropById(cropId)
      .then((data) => {
        if (!active) return;
        setCrop(data);
        if (data && data.quantity_available < 5) {
          setDesiredQty(Math.max(1, data.quantity_available));
        }
      })
      .catch(() => {
        if (active) setCrop(null);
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
      // Clipboard API unavailable in this context
    }
  };

  const backLink = (
    <Link
      href="/marketplace"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Marketplace
    </Link>
  );

  if (!isLiveDataConfigured) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6">
        {backLink}
        <BackendNotice />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12">
        <div className="aspect-[4/3] animate-pulse rounded-lg bg-muted lg:col-span-7" />
        <div className="h-80 animate-pulse rounded-lg bg-muted lg:col-span-5" />
      </div>
    );
  }

  if (!crop) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-16 sm:px-6">
        <EmptyState
          icon={Sprout}
          title="Listing not found"
          description="This listing may have been removed, or it is no longer available."
          action={<ButtonLink href="/marketplace">Back to marketplace</ButtonLink>}
        />
      </div>
    );
  }

  const farmer = crop.farmer;
  const farmerName = farmer?.full_name || null;
  const farmName = farmer?.farm_name || null;
  const farmerPhone = farmer?.phone?.trim() || "";
  const validFarmerEmail =
    farmer?.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(farmer.email.trim())
      ? farmer.email.trim()
      : null;
  const harvest = formatDate(crop.harvest_date);
  const unavailable = crop.availability === "unavailable" || crop.quantity_available <= 0;
  const qtyValid =
    Number.isFinite(desiredQty) && desiredQty > 0 && desiredQty <= crop.quantity_available;
  const estimatedTotal = qtyValid ? desiredQty * crop.price_per_unit : 0;
  const inquiry = `Hello${farmerName ? ` ${farmerName}` : ""}, I saw your ${crop.name} listing on FarmConnect. Is it still available?`;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6">
      {backLink}

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
            {crop.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={crop.image_url} alt={crop.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-subtle-foreground">
                <Sprout className="h-10 w-10" aria-hidden="true" />
                <span className="text-sm">No photo provided</span>
              </div>
            )}
          </div>

          {crop.description && (
            <section aria-labelledby="desc-heading" className="flex flex-col gap-2">
              <h2 id="desc-heading" className="text-sm font-semibold text-foreground">
                About this produce
              </h2>
              <p className="leading-relaxed text-muted-foreground text-pretty">{crop.description}</p>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-6 lg:col-span-5">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">{crop.category}</span>
              <AvailabilityBadge availability={unavailable ? "unavailable" : "available"} />
              {crop.is_organic && (
                <span className="inline-flex items-center gap-1 rounded-sm bg-accent-soft px-2 py-0.5 text-xs font-medium text-primary">
                  <Leaf className="h-3 w-3" aria-hidden="true" />
                  Organic
                </span>
              )}
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground text-balance">
              {crop.name}
            </h1>
            <p className="flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tracking-tight text-primary tabular-nums">
                {formatPrice(crop.price_per_unit)}
              </span>
              <span className="text-muted-foreground">per {crop.unit}</span>
            </p>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border text-sm">
              <div className="flex flex-col gap-0.5 bg-surface p-3">
                <dt className="text-xs text-muted-foreground">Available</dt>
                <dd className="font-medium tabular-nums">
                  {unavailable ? "None" : `${crop.quantity_available} ${crop.unit}`}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 bg-surface p-3">
                <dt className="text-xs text-muted-foreground">Harvested</dt>
                <dd className="font-medium">{harvest ?? "Not specified"}</dd>
              </div>
              <div className="col-span-2 flex flex-col gap-0.5 bg-surface p-3">
                <dt className="text-xs text-muted-foreground">Location</dt>
                <dd className="flex items-center gap-1.5 font-medium">
                  <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {farmer?.location || crop.location}
                </dd>
              </div>
            </dl>
          </div>

          <section
            aria-labelledby="farmer-heading"
            className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-card"
          >
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                Contact the farmer
              </p>
              <h2 id="farmer-heading" className="text-lg font-semibold text-foreground">
                {farmName || farmerName || "Farmer"}
              </h2>
              {farmName && farmerName && (
                <p className="text-sm text-muted-foreground">{farmerName}</p>
              )}
            </div>
            {farmer?.bio && (
              <p className="text-sm leading-relaxed text-muted-foreground">{farmer.bio}</p>
            )}

            {farmerPhone ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
                  <span className="font-mono text-sm tabular-nums text-foreground">{farmerPhone}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPhone(farmerPhone)}
                    className={buttonClasses("ghost", "sm")}
                    aria-label={copiedPhone ? "Phone number copied" : "Copy phone number"}
                  >
                    {copiedPhone ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copiedPhone ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`tel:${farmerPhone.replace(/\s+/g, "")}`}
                    className={buttonClasses("primary", "lg")}
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    Call
                  </a>
                  <a
                    href={`https://wa.me/${whatsappNumber(farmerPhone)}?text=${encodeURIComponent(inquiry)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses("secondary", "lg")}
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                This farmer has not shared a phone number.
              </p>
            )}

            {validFarmerEmail && (
              <a
                href={`mailto:${validFarmerEmail}?subject=${encodeURIComponent(
                  `Inquiry about ${crop.name}`
                )}&body=${encodeURIComponent(inquiry)}`}
                className={buttonClasses("secondary", "md")}
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Email {validFarmerEmail}
              </a>
            )}
          </section>

          {!unavailable && (
            <section aria-labelledby="estimate-heading" className="flex flex-col gap-3 border-t border-border pt-5">
              <h2 id="estimate-heading" className="text-sm font-semibold text-foreground">
                Estimate cost
              </h2>
              <div className="flex items-end justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="qty" className="text-xs text-muted-foreground">
                    Quantity ({crop.unit})
                  </label>
                  <input
                    id="qty"
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={crop.quantity_available}
                    value={Number.isNaN(desiredQty) ? "" : desiredQty}
                    onChange={(e) => setDesiredQty(e.target.valueAsNumber)}
                    aria-invalid={!qtyValid}
                    className={cx(inputClasses, "w-28 tabular-nums")}
                  />
                </div>
                <p className="text-right">
                  <span className="block text-xs text-muted-foreground">Estimated total</span>
                  <span className="text-xl font-semibold text-primary tabular-nums">
                    {formatPrice(estimatedTotal)}
                  </span>
                </p>
              </div>
              {!qtyValid && (
                <p className="text-xs text-danger">
                  Enter a quantity between 1 and {crop.quantity_available}.
                </p>
              )}
              <p className="text-xs leading-relaxed text-subtle-foreground">
                Final price and pickup are agreed directly with the farmer.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
