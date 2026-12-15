"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import {
  fetchNotifications,
  isBackendConfigured,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/api";
import type { NotificationItem } from "@/types/database";

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user || !isBackendConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchNotifications(unreadOnly);
      setNotifications(res.notifications ?? []);
      setUnreadCount(res.unread_count ?? 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load notifications."
      );
    } finally {
      setLoading(false);
    }
  }, [user, unreadOnly]);

  useEffect(() => {
    if (!authLoading) {
      void load();
    }
  }, [authLoading, load]);

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      await load();
    } catch {
      // Ignore individual error
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead();
      await load();
    } catch {
      // Ignore error
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-48 animate-pulse rounded-3xl border border-stone-200 bg-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-xs">
          <Bell className="mx-auto h-10 w-10 text-emerald-700" />
          <h1 className="mt-4 text-2xl font-bold text-stone-900">
            Sign In for Notifications
          </h1>
          <Link
            href="/login"
            className="mt-5 inline-block rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-stone-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {unreadCount} unread {unreadCount === 1 ? "alert" : "alerts"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly((prev) => !prev)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              unreadOnly
                ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                : "border-stone-200 bg-white text-stone-700"
            }`}
          >
            {unreadOnly ? "Showing Unread" : "Show All"}
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-48 animate-pulse rounded-3xl border border-stone-200 bg-white" />
      ) : notifications.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <Bell className="mx-auto h-10 w-10 text-stone-400" />
          <p className="mt-3 text-base font-semibold text-stone-900">
            No notifications yet
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                n.is_read
                  ? "border-stone-200 bg-white"
                  : "border-emerald-200 bg-emerald-50/50"
              }`}
            >
              <div>
                <p className="text-sm font-bold text-stone-900">{n.title}</p>
                <p className="mt-1 text-sm text-stone-600">{n.message}</p>
                <p className="mt-1.5 text-xs text-stone-400">
                  {new Date(n.created_at).toLocaleString()}
                </p>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  onClick={() => void handleMarkRead(n.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
