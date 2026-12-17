"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight, ClipboardCheck, PhoneCall, Search, Sprout } from "lucide-react";
import { CropCard } from "@/components/CropCard";
import { BackendNotice, isLiveDataConfigured } from "@/components/BackendNotice";
import { ButtonLink, EmptyState, Notice } from "@/components/ui";
import { getMarketplaceCrops } from "@/services/api";
import type { Crop } from "@/types/database";

const STEPS = [
  {
    icon: Sprout,
    title: "Farmers list their harvest",
    body: "Crop, price per unit, quantity on hand and a photo. Listings are reviewed before they go live.",
  },
  {
    icon: Search,
    title: "Buyers browse nearby produce",
    body: "Search by crop or category and compare prices set by the farmers themselves.",
  },
  {
    icon: PhoneCall,
    title: "Contact the farmer directly",
    body: "Call, message on WhatsApp or email. You agree on pickup or delivery with the farmer.",
  },
];

export default function HomePage() {
  const [featured, setFeatured] = useState<Crop[]>([]);
  const [loading, setLoading] = useState(isLiveDataConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLiveDataConfigured) return;
    let active = true;
    getMarketplaceCrops({ sortBy: "newest" })
      .then((data) => {
        if (active) setFeatured(data.slice(0, 4));
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load listings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col">
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 md:py-20">
          <div className="flex flex-col gap-6 fc-rise">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Local farmer market
            </p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight text-primary text-balance sm:text-5xl">
              Buy fresh produce directly from local farmers.
            </h1>
            <p className="max-w-md text-base leading-relaxed text-muted-foreground text-pretty">
              See what nearby farms have harvested, what it costs, and how much is left. Then
              get in touch with the grower yourself. No middlemen, no checkout.
            </p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/marketplace" size="lg">
                Browse produce
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </ButtonLink>
              <ButtonLink href="/register" size="lg" variant="secondary">
                Join as a farmer
              </ButtonLink>
            </div>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted fc-rise [animation-delay:120ms]">
            <Image
              src="/images/hero-farm.png"
              alt="A farmer holding a basket of freshly harvested tomatoes, okra and chillies beside a vegetable field"
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="how-heading" className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 sm:px-6">
          <h2 id="how-heading" className="text-xl font-semibold tracking-tight text-foreground">
            How FarmConnect works
          </h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.title} className="flex flex-col gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-soft text-primary">
                  <step.icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-base font-semibold text-foreground">{step.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="fresh-heading" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-6">
          <div className="flex items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="fresh-heading" className="text-xl font-semibold tracking-tight text-foreground">
                Recently listed
              </h2>
              <p className="text-sm text-muted-foreground">Approved listings from local farms.</p>
            </div>
            <ButtonLink href="/marketplace" variant="ghost" size="sm">
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </ButtonLink>
          </div>

          <BackendNotice />
          {error && <Notice tone="error">{error}</Notice>}

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="h-80 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : featured.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((crop) => (
                <CropCard key={crop.id} crop={crop} />
              ))}
            </div>
          ) : (
            isLiveDataConfigured &&
            !error && (
              <EmptyState
                icon={Sprout}
                title="No produce listed yet"
                description="Approved listings from local farmers will appear here."
                action={<ButtonLink href="/register">List your harvest</ButtonLink>}
              />
            )
          )}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col items-start gap-6 rounded-lg bg-primary px-6 py-10 text-primary-foreground sm:px-10 md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-lg flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance">
              Grow it? List it.
            </h2>
            <p className="text-sm leading-relaxed text-primary-foreground/80">
              Create a free farmer account, post your crop with a price and quantity, and buyers
              in your area will contact you directly.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ClipboardCheck className="hidden h-5 w-5 text-accent sm:block" aria-hidden="true" />
            

<ButtonLink
  href="/register"
  size="lg"
  className="group inline-flex h-12 items-center gap-3 rounded-full border border-white/20 bg-[#F3F8EF] px-7 font-semibold text-[#174B3B] shadow-lg transition-all duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-xl"
>
  Join as a Farmer
  <span className="text-lg transition-transform duration-300 group-hover:translate-x-1">
    →
  </span>
</ButtonLink>


          </div>
        </div>
      </section>
    </div>
  );
}
