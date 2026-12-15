"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Leaf, Search, SlidersHorizontal, Sprout } from "lucide-react";
import { CropCard } from "@/components/CropCard";
import {
  fetchMarketplaceListings,
  getMarketplaceCrops,
  isBackendConfigured,
  mapBackendListingToCrop,
} from "@/services/api";
import type {
  Crop,
  CropCategory,
  MarketplaceFilters,
} from "@/types/database";

const CATEGORY_FILTERS: Array<CropCategory | "All"> = [
  "All",
  "Vegetables",
  "Fruits",
  "Grains",
  "Pulses",
  "Spices",
  "Dairy & Honey",
];

export default function MarketplacePage() {
  const [crops, setCrops] = useState<Crop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CropCategory | "All">("All");
  const [organicOnly, setOrganicOnly] = useState(false);
  const [sortBy, setSortBy] = useState<MarketplaceFilters["sortBy"]>("newest");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadCrops = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isBackendConfigured) {
        const res = await fetchMarketplaceListings({
          search: search.trim() || undefined,
          category: category !== "All" ? category : undefined,
          sort_by:
            sortBy === "price_asc"
              ? "price_low"
              : sortBy === "price_desc"
                ? "price_high"
                : "newest",
          page,
          page_size: 9,
        });
        let mapped: Crop[] = (res.listings ?? []).map((item) =>
          mapBackendListingToCrop(item)
        );
        if (organicOnly) {
          mapped = mapped.filter((c) => c.is_organic);
        }
        setCrops(mapped);
        setTotalPages(Math.max(1, res.total_pages || 1));
      } else {
        const data = await getMarketplaceCrops({
          search,
          category,
          organicOnly,
          sortBy,
        });
        setCrops(data);
        setTotalPages(1);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load marketplace listings."
      );
      setCrops([]);
    } finally {
      setLoading(false);
    }
  }, [search, category, organicOnly, sortBy, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCrops();
    }, 120);
    return () => clearTimeout(timer);
  }, [loadCrops]);

  const resetFilters = () => {
    setSearch("");
    setCategory("All");
    setOrganicOnly(false);
    setSortBy("newest");
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Page Header */}
      <div className="rounded-3xl border border-emerald-900/10 bg-gradient-to-r from-emerald-900 to-emerald-700 p-6 text-white shadow-sm sm:p-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
          <Sprout className="h-3.5 w-3.5 text-amber-300" />
          Verified Local Harvests
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          Fresh Crop Marketplace
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-emerald-100 sm:text-base">
          Browse admin-verified crops with live availability, transparent
          farm-gate prices, and direct farmer contact details.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search crops, farmers, or districts (e.g., Tomatoes, Mandya)..."
              className="w-full rounded-xl border border-stone-300 py-2.5 pr-4 pl-10 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={organicOnly}
                onChange={(e) => setOrganicOnly(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-emerald-700"
              />
              <Leaf className="h-4 w-4 text-emerald-700" />
              Organic Only
            </label>

            <div className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
              <SlidersHorizontal className="h-4 w-4 text-stone-500" />
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as MarketplaceFilters["sortBy"])
                }
                aria-label="Sort crops"
                className="bg-transparent text-sm font-medium text-stone-700 outline-none"
              >
                <option value="newest">Newest Harvests</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-2">
          {CATEGORY_FILTERS.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-sm text-stone-600">
        <p>
          Showing <span className="font-semibold text-stone-900">{crops.length}</span>{" "}
          available crop {crops.length === 1 ? "listing" : "listings"}
        </p>
        {(search || category !== "All" || organicOnly) && (
          <button
            type="button"
            onClick={resetFilters}
            className="font-semibold text-emerald-700 hover:underline"
          >
            Reset filters
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Crop Grid */}
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-96 animate-pulse rounded-2xl border border-stone-200 bg-white"
            />
          ))}
        </div>
      ) : crops.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <Sprout className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-lg font-semibold text-stone-900">
            No matching crops found
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Try clearing your search or selecting another produce category.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Show All Approved Crops
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {crops.map((crop) => (
              <CropCard key={crop.id} crop={crop} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-sm font-medium text-stone-600">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
