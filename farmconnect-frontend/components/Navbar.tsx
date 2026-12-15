"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Sprout,
  Menu,
  X,
  LogOut,
  Package,
  PlusCircle,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tractor,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { RoleBadge } from "@/components/StatusBadge";
import { isSupabaseConfigured } from "@/lib/supabase";
import { fetchNotifications, isBackendConfigured } from "@/services/api";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user || !isBackendConfigured) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    fetchNotifications(true)
      .then((res) => {
        if (active) setUnreadCount(res.unread_count ?? 0);
      })
      .catch(() => {
        if (active) setUnreadCount(0);
      });
    return () => {
      active = false;
    };
  }, [user, pathname]);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.push("/");
  };

  const navLinkClass = (href: string) => {
    const active =
      href === "/" ? pathname === "/" : pathname.startsWith(href);
    return `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      active
        ? "bg-emerald-50 text-emerald-800"
        : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
    }`;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
      {!isSupabaseConfigured && (
        <div className="bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900 border-b border-amber-200">
          Demo Mode active (no Supabase keys in <code>.env.local</code>) — sample
          crops &amp; local persistence enabled.
        </div>
      )}

      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-stone-900"
          onClick={() => setMobileOpen(false)}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
            <Sprout className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight">
              HarvestLink
            </span>
            <span className="block text-[11px] font-medium text-stone-500">
              Local Farmer Market
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-1 md:flex">
          <Link href="/" className={navLinkClass("/")}>
            Home
          </Link>
          <Link href="/marketplace" className={navLinkClass("/marketplace")}>
            <Store className="h-4 w-4" />
            Marketplace
          </Link>

          {user?.role === "farmer" && (
            <>
              <Link href="/farmer" className={navLinkClass("/farmer")}>
                <Tractor className="h-4 w-4" />
                Farmer Dashboard
              </Link>
              <Link
                href="/farmer/add-crop"
                className={navLinkClass("/farmer/add-crop")}
              >
                <PlusCircle className="h-4 w-4" />
                Add Crop
              </Link>
            </>
          )}

          {user?.role === "consumer" && (
            <>
              <Link href="/cart" className={navLinkClass("/cart")}>
                <ShoppingCart className="h-4 w-4" />
                Cart
              </Link>
              <Link href="/orders" className={navLinkClass("/orders")}>
                <Package className="h-4 w-4" />
                My Orders
              </Link>
            </>
          )}

          {user?.role === "admin" && (
            <Link href="/admin" className={navLinkClass("/admin")}>
              <ShieldCheck className="h-4 w-4" />
              Admin Dashboard
            </Link>
          )}
        </nav>

        {/* Right Auth Controls */}
        <div className="hidden items-center gap-3 md:flex">
          {loading ? (
            <div className="h-8 w-24 animate-pulse rounded-lg bg-stone-100" />
          ) : user ? (
            <div className="flex items-center gap-3">
              {isBackendConfigured && (
                <Link
                  href="/notifications"
                  className="relative rounded-lg border border-stone-200 p-2 text-stone-700 transition hover:bg-stone-100"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-700 px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Link>
              )}
              <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5">
                <span className="text-sm font-medium text-stone-800">
                  {user.full_name}
                </span>
                <RoleBadge role={user.role} />
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-100"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-100"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800"
              >
                Register
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 md:hidden"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-stone-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1.5">
            <Link
              href="/"
              className={navLinkClass("/")}
              onClick={() => setMobileOpen(false)}
            >
              Home
            </Link>
            <Link
              href="/marketplace"
              className={navLinkClass("/marketplace")}
              onClick={() => setMobileOpen(false)}
            >
              Marketplace
            </Link>

            {user?.role === "farmer" && (
              <>
                <Link
                  href="/farmer"
                  className={navLinkClass("/farmer")}
                  onClick={() => setMobileOpen(false)}
                >
                  Farmer Dashboard
                </Link>
                <Link
                  href="/farmer/add-crop"
                  className={navLinkClass("/farmer/add-crop")}
                  onClick={() => setMobileOpen(false)}
                >
                  Add Crop
                </Link>
              </>
            )}

            {user?.role === "consumer" && (
              <>
                <Link
                  href="/cart"
                  className={navLinkClass("/cart")}
                  onClick={() => setMobileOpen(false)}
                >
                  <ShoppingCart className="h-4 w-4" />
                  Cart
                </Link>
                <Link
                  href="/orders"
                  className={navLinkClass("/orders")}
                  onClick={() => setMobileOpen(false)}
                >
                  <Package className="h-4 w-4" />
                  My Orders
                </Link>
              </>
            )}

            {user && isBackendConfigured && (
              <Link
                href="/notifications"
                className={navLinkClass("/notifications")}
                onClick={() => setMobileOpen(false)}
              >
                <Bell className="h-4 w-4" />
                Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
              </Link>
            )}

          {user?.role === "admin" && (
              <Link
                href="/admin"
                className={navLinkClass("/admin")}
                onClick={() => setMobileOpen(false)}
              >
                Admin Dashboard
              </Link>
            )}

            <div className="mt-3 border-t border-stone-200 pt-3">
              {user ? (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-stone-800">
                      {user.full_name}
                    </span>
                    <RoleBadge role={user.role} />
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-700"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-xl border border-stone-200 py-2 text-center text-sm font-semibold text-stone-700"
                  >
                    Login
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-xl bg-emerald-700 py-2 text-center text-sm font-semibold text-white"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
