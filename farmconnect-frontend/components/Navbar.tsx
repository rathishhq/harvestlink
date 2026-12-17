"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LogOut, Menu, Sprout, X } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { RoleBadge } from "@/components/StatusBadge";
import { buttonClasses, cx } from "@/components/ui";
import { fetchNotifications, isBackendConfigured } from "@/services/api";
import type { UserRole } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  exact?: boolean;
}

function navItemsFor(role?: UserRole): NavItem[] {
  const items: NavItem[] = [
    { href: "/", label: "Home", exact: true },
    { href: "/marketplace", label: "Marketplace" },
  ];
  if (role === "farmer") {
    items.push({ href: "/farmer", label: "Dashboard", exact: true });
    items.push({ href: "/farmer/add-crop", label: "Add listing" });
  }
  if (role === "admin") {
    items.push({ href: "/admin", label: "Admin" });
  }
  return items;
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user || !isBackendConfigured) return;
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

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.push("/");
  };

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const items = navItemsFor(user?.role);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-primary">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Sprout className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-base font-semibold tracking-tight">FarmConnect</span>
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item) ? "page" : undefined}
              className={cx(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive(item)
                  ? "text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <span
                className={cx(
                  "border-b-2 pb-0.5",
                  isActive(item) ? "border-accent" : "border-transparent"
                )}
              >
                {item.label}
              </span>
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {loading ? (
            <div className="h-8 w-28 animate-pulse rounded-md bg-muted" />
          ) : user ? (
            <>
              {isBackendConfigured && (
                <Link
                  href="/notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label={
                    unreadCount > 0
                      ? `Notifications, ${unreadCount} unread`
                      : "Notifications"
                  }
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent" />
                  )}
                </Link>
              )}
              <div className="flex items-center gap-2 pl-2">
                <span className="max-w-40 truncate text-sm font-medium text-foreground">
                  {user.full_name || user.email}
                </span>
                <RoleBadge role={user.role} />
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className={buttonClasses("ghost", "sm", "ml-1")}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonClasses("ghost", "md")}>
                Log in
              </Link>
              <Link href="/register" className={buttonClasses("primary", "md")}>
                Join as a farmer
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded-md text-foreground hover:bg-muted md:hidden"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div id="mobile-nav" className="border-t border-border bg-surface md:hidden">
          <nav aria-label="Mobile" className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item) ? "page" : undefined}
                className={cx(
                  "rounded-md px-3 py-2.5 text-sm font-medium",
                  isActive(item) ? "bg-muted text-primary" : "text-foreground hover:bg-muted"
                )}
              >
                {item.label}
              </Link>
            ))}
            {user && isBackendConfigured && (
              <Link
                href="/notifications"
                className="rounded-md px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
              >
                Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}
              </Link>
            )}
            <div className="mt-2 flex flex-col gap-3 border-t border-border pt-3">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {user.full_name || user.email}
                    </span>
                    <RoleBadge role={user.role} />
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={buttonClasses("secondary", "sm")}
                  >
                    Log out
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link href="/login" className={buttonClasses("secondary", "md")}>
                    Log in
                  </Link>
                  <Link href="/register" className={buttonClasses("primary", "md")}>
                    Register
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
