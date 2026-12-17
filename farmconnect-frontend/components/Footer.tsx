import Link from "next/link";
import { Sprout } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="flex max-w-xs flex-col gap-3">
          <Link href="/" className="flex items-center gap-2 text-primary">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold">FarmConnect</span>
          </Link>
          <p className="text-sm leading-relaxed text-muted-foreground">
            A local farmer market information system. Farmers list what they grow, buyers
            contact them directly.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm">
          <p className="col-span-2 pb-1 text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
            Explore
          </p>
          <Link href="/marketplace" className="text-muted-foreground hover:text-foreground">
            Marketplace
          </Link>
          <Link href="/register" className="text-muted-foreground hover:text-foreground">
            Join as a farmer
          </Link>
          <Link href="/login" className="text-muted-foreground hover:text-foreground">
            Log in
          </Link>
          <Link href="/register" className="text-muted-foreground hover:text-foreground">
            Create account
          </Link>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-subtle-foreground sm:px-6">
          {"FarmConnect connects buyers and farmers. Prices and availability are set by each farmer."}
        </p>
      </div>
    </footer>
  );
}
