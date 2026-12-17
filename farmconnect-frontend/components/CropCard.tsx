import Link from "next/link";
import { Leaf, MapPin, Sprout } from "lucide-react";
import type { Crop } from "@/types/database";
import { formatDate, formatPrice } from "@/components/ui";

export function CropCard({ crop }: { crop: Crop }) {
  const farmerName = crop.farmer?.farm_name || crop.farmer?.full_name || null;
  const harvest = formatDate(crop.harvest_date);
  const unavailable = crop.availability === "unavailable" || crop.quantity_available <= 0;

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-card transition-shadow hover:shadow-raised">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {crop.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={crop.image_url}
            alt={crop.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-subtle-foreground">
            <Sprout className="h-8 w-8" aria-hidden="true" />
            <span className="text-xs">No photo</span>
          </div>
        )}
        {crop.is_organic && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-sm bg-surface px-2 py-0.5 text-xs font-medium text-primary">
            <Leaf className="h-3 w-3 text-accent" aria-hidden="true" />
            Organic
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-0.5">
          <p className="text-xs font-medium text-muted-foreground">{crop.category}</p>
          <h3 className="line-clamp-1 text-base font-semibold text-foreground">
            <Link href={`/marketplace/${crop.id}`} className="after:absolute after:inset-0">
              {crop.name}
            </Link>
          </h3>
        </div>

        <p className="flex items-baseline gap-1">
          <span className="text-xl font-semibold tracking-tight text-primary tabular-nums">
            {formatPrice(crop.price_per_unit)}
          </span>
          <span className="text-sm text-muted-foreground">/ {crop.unit}</span>
        </p>

        <dl className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <dt className="sr-only">Quantity available</dt>
            <dd className={unavailable ? "text-muted-foreground" : "text-foreground"}>
              {unavailable ? "Currently unavailable" : `${crop.quantity_available} ${crop.unit} available`}
            </dd>
            {harvest && (
              <>
                <dt className="sr-only">Harvest date</dt>
                <dd className="text-xs text-muted-foreground">Harvested {harvest}</dd>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <dt className="sr-only">Location</dt>
            <dd className="line-clamp-1">
              {farmerName ? `${farmerName} · ${crop.location}` : crop.location}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
