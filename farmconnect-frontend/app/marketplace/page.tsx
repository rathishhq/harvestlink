"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Sprout } from "lucide-react";
import { CropCard } from "@/components/CropCard";
import { BackendNotice, isLiveDataConfigured } from "@/components/BackendNotice";
import { Button, EmptyState, Notice, PageHeader, cx, inputClasses } from "@/components/ui";
import {
  fetchMarketplaceListings,
  getMarketplaceCrops,
  isBackendConfigured,
  mapBackendListingToCrop,
} from "@/services/api";
import type { Crop, CropCategory, MarketplaceFilters } from "@/types/database";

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
  const [loading, setLoading] = useState(isLiveDataConfigured);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CropCategory | "All">("All");
  const [organicOnly, setOrganicOnly] = useState(false);
  const [sortBy, setSortBy] = useState<MarketplaceFilters["sortBy"]>("newest");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadCrops = useCallback(async () => {
    if (!isLiveDataConfigured) return;
    setLoading(true);
    setError(null);
    try {
      if (isBackendConfigured) {
        const res = await fetchMarketplaceListings({
          search: search.trim() || undefined,
          category: category !== "All" ? category : undefined,
          sort_by:
            sortBy === "price_asc" ? "price_low" : sortBy === "price_desc" ? "price_high" : "newest",
          page,
          page_size: 12,
        });
        let mapped: Crop[] = (res.listings ?? []).map((item) => mapBackendListingToCrop(item));
        if (organicOnly) mapped = mapped.filter((c) => c.is_organic);
        setCrops(mapped);
        setTotalPages(Math.max(1, res.total_pages || 1));
      } else {
        const data = await getMarketplaceCrops({ search, category, organicOnly, sortBy });
        setCrops(data);
        setTotalPages(1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load marketplace listings.");
      setCrops([]);
    } finally {
      setLoading(false);
    }
  }, [search, category, organicOnly, sortBy, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCrops();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadCrops]);

  const hasFilters = Boolean(search) || category !== "All" || organicOnly;

  const resetFilters = () => {
    setSearch("");
    setCategory("All");
    setOrganicOnly(false);
    setSortBy("newest");
    setPage(1);
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6">
      <PageHeader
        eyebrow="Marketplace"
        title="Fresh produce from local farms"
        description="Every listing is reviewed before it appears here. Prices and quantities are set by the farmers."
      />

      <BackendNotice />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="market-search" className="sr-only">
              Search produce
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-subtle-foreground"
              aria-hidden="true"
            />
            <input
              id="market-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by crop, farm or place"
              className={cx(inputClasses, "h-10 pl-9")}
              disabled={!isLiveDataConfigured}
            />
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={organicOnly}
                onChange={(e) => setOrganicOnly(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
                disabled={!isLiveDataConfigured}
              />
              Organic only
            </label>
            <label htmlFor="market-sort" className="sr-only">
              Sort listings
            </label>
            <select
              id="market-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as MarketplaceFilters["sortBy"]);
                setPage(1);
              }}
              className={cx(inputClasses, "h-10 w-auto")}
              disabled={!isLiveDataConfigured}
            >
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter by category"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {CATEGORY_FILTERS.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                disabled={!isLiveDataConfigured}
                onClick={() => {
                  setCategory(cat);
                  setPage(1);
                }}
                className={cx(
                  "h-8 shrink-0 rounded-md border px-3 text-sm font-medium transition-colors disabled:opacity-60",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground"
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {isLiveDataConfigured && (
        <div className="flex items-center justify-between text-sm text-muted-foreground" aria-live="polite">
          <p>
            {loading
              ? "Loading listings"
              : `${crops.length} ${crops.length === 1 ? "listing" : "listings"}`}
          </p>
          {hasFilters && (
            <button type="button" onClick={resetFilters} className="font-medium text-primary hover:underline">
              Clear filters
            </button>
          )}
        </div>
      )}

      {error && (
        <Notice tone="error" title="Could not load listings">
          {error}{" "}
          <button type="button" onClick={() => void loadCrops()} className="font-medium underline">
            Try again
          </button>
        </Notice>
      )}

      {!isLiveDataConfigured ? null : loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : crops.length === 0 && !error ? (
        <EmptyState
          icon={Sprout}
          title={hasFilters ? "No listings match your filters" : "No produce listed yet"}
          description={
            hasFilters
              ? "Try a different search term or category."
              : "Approved listings from local farmers will appear here."
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={resetFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {crops.map((crop) => (
              <CropCard key={crop.id} crop={crop} />
            ))}
          </div>
          {totalPages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-4">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground tabular-nums">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
