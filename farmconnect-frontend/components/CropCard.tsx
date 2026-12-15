import Link from "next/link";
import { Leaf, MapPin, Package, ArrowRight } from "lucide-react";
import type { Crop } from "@/types/database";

export function CropCard({ crop }: { crop: Crop }) {
  const farmerLabel =
    crop.farmer?.farm_name || crop.farmer?.full_name || "Local Farm";

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100">
        {crop.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={crop.image_url}
            alt={crop.name}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-emerald-50 text-emerald-700">
            <Leaf className="h-10 w-10" />
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium text-stone-700 shadow-xs backdrop-blur-xs">
            {crop.category}
          </span>
          {crop.is_organic && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white shadow-xs">
              <Leaf className="h-3 w-3" />
              Organic
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-stone-900 line-clamp-1">
              {crop.name}
            </h3>
            <p className="mt-0.5 text-sm font-medium text-emerald-700">
              {farmerLabel}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-lg font-bold text-stone-900">
              ₹{crop.price_per_unit}
            </p>
            <p className="text-xs text-stone-500">per {crop.unit}</p>
          </div>
        </div>

        <p className="mt-3 text-sm text-stone-600 line-clamp-2">
          {crop.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-stone-100 pt-3 text-xs text-stone-500">
          <span className="inline-flex items-center gap-1">
            <Package className="h-3.5 w-3.5 text-emerald-600" />
            {crop.quantity_available} {crop.unit} available
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-amber-600" />
            {crop.location}
          </span>
        </div>

        <Link
          href={`/marketplace/${crop.id}`}
          className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          View Crop &amp; Farmer Info
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </article>
  );
}
