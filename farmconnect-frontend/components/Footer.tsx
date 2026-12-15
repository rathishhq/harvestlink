import Link from "next/link";
import { Sprout } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white">
            <Sprout className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-stone-900">
              HarvestLink — Local Farmer Market Information System
            </p>
            <p className="text-xs text-stone-500">
              Connecting local farmers directly with consumers with transparent
              crop availability, prices, and contact info.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-sm font-medium text-stone-600">
          <Link href="/" className="hover:text-emerald-700">
            Home
          </Link>
          <Link href="/marketplace" className="hover:text-emerald-700">
            Marketplace
          </Link>
          <Link href="/register" className="hover:text-emerald-700">
            Register
          </Link>
          <Link href="/farmer" className="hover:text-emerald-700">
            Farmer Portal
          </Link>
          <Link href="/admin" className="hover:text-emerald-700">
            Admin
          </Link>
        </div>
      </div>
    </footer>
  );
}
