"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Sprout,
  Store,
  Tractor,
  Users,
} from "lucide-react";
import { CropCard } from "@/components/CropCard";
import { getMarketplaceCrops } from "@/services/api";
import type { Crop } from "@/types/database";

export default function HomePage() {
  const [featuredCrops, setFeaturedCrops] = useState<Crop[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getMarketplaceCrops()
      .then((crops) => {
        if (active) setFeaturedCrops(crops.slice(0, 3));
      })
      .catch(() => {
        if (active) setFeaturedCrops([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-emerald-900/10 bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 text-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-12 lg:items-center lg:px-8">
          <div className="space-y-6 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-800/80 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-emerald-100 ring-1 ring-emerald-500/30">
              <Sprout className="h-3.5 w-3.5 text-amber-300" />
              Local Farmer Market Information System
            </span>

            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
              Fresh Harvests Straight From{" "}
              <span className="text-amber-300">Local Farmers</span> to Your
              Table
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-emerald-100/90 sm:text-lg">
              HarvestLink connects farmers directly with consumers by providing
              real-time crop availability, transparent farm-gate prices, and
              direct farmer contact information — eliminating middlemen and
              supporting local agriculture.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/marketplace"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-bold text-stone-950 shadow-sm transition hover:bg-amber-300"
              >
                <Store className="h-4 w-4" />
                Browse Marketplace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-800/40 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Join as Farmer or Consumer
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-emerald-700/60 pt-6 text-sm">
              <div>
                <p className="text-2xl font-bold text-white">100%</p>
                <p className="text-xs text-emerald-200">
                  Direct Farmer Contact
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold text-white">0%</p>
                <p className="text-xs text-emerald-200">Broker Commission</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-white">Verified</p>
                <p className="text-xs text-emerald-200">
                  Admin-Approved Listings
                </p>
              </div>
            </div>
          </div>

          {/* Quick Role Navigation Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-emerald-700/60 bg-white/95 p-6 text-stone-900 shadow-2xl backdrop-blur-xs">
              <h2 className="text-lg font-bold text-stone-900">
                Platform Portals
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Jump directly to any role workflow in the system:
              </p>

              <div className="mt-5 space-y-3">
                <Link
                  href="/marketplace"
                  className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4 transition hover:border-emerald-500 hover:bg-emerald-50/50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                      <Store className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        Consumer Marketplace
                      </p>
                      <p className="text-xs text-stone-500">
                        Explore crops, prices &amp; farmer contacts
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-stone-400" />
                </Link>

                <Link
                  href="/farmer"
                  className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4 transition hover:border-emerald-500 hover:bg-emerald-50/50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                      <Tractor className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        Farmer Dashboard
                      </p>
                      <p className="text-xs text-stone-500">
                        Manage farm profile, stock &amp; add crops
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-stone-400" />
                </Link>

                <Link
                  href="/admin"
                  className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4 transition hover:border-emerald-500 hover:bg-emerald-50/50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                      <ShieldCheck className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        Admin Moderation
                      </p>
                      <p className="text-xs text-stone-500">
                        Approve or reject submitted crop listings
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-stone-400" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            How the Local Farmer Market Works
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-stone-600 sm:text-base">
            A simple, transparent three-step workflow designed for rural growers
            and local buyers.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-stone-900">
              1. Farmers List Fresh Crops
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              Registered farmers upload crop photos, available quantity, harvest
              date, and fair per-unit pricing from their dashboard.
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-stone-900">
              2. Admin Verifies Listings
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              Market administrators review every submitted crop listing to
              ensure accurate descriptions, clear pricing, and valid farmer
              contacts.
            </p>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <PhoneCall className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-stone-900">
              3. Consumers Connect Directly
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              Buyers browse approved listings by category or location and call
              or email farmers directly to arrange pickup or delivery.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Approved Crops */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700">
              <MapPin className="h-3.5 w-3.5" />
              Freshly Approved Produce
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
              Featured Marketplace Listings
            </h2>
          </div>

          <Link
            href="/marketplace"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            View all crops
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-96 animate-pulse rounded-2xl border border-stone-200 bg-white"
              />
            ))}
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredCrops.map((crop) => (
              <CropCard key={crop.id} crop={crop} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
