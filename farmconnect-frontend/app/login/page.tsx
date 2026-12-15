"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  LogIn,
  ShieldCheck,
  ShoppingBag,
  Tractor,
} from "lucide-react";
import { loginUser } from "@/services/api";
import { useAuth } from "@/components/AuthContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import type { UserRole } from "@/types/database";

export default function LoginPage() {
  const router = useRouter();
  const { setUser, demoLogin } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectForRole = (role: UserRole) => {
    if (role === "farmer") return "/farmer";
    if (role === "admin") return "/admin";
    return "/marketplace";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const profile = await loginUser({ email, password });
      setUser(profile);
      router.push(redirectForRole(profile.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setError(null);
    setSubmitting(true);
    try {
      const profile = await demoLogin(role);
      router.push(redirectForRole(profile.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-9">
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <LogIn className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-stone-900">
            Welcome Back
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Sign in to access your Farmer, Consumer, or Admin portal.
          </p>
        </div>

        {error && (
          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {!isSupabaseConfigured && (
          <div className="mt-7 border-t border-stone-200 pt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Quick Demo Sign-In
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Test any role immediately without configuring Supabase:
            </p>

            <div className="mt-3 grid gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin("farmer")}
                className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-left text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100"
              >
                <span className="inline-flex items-center gap-2">
                  <Tractor className="h-4 w-4 text-emerald-700" />
                  Demo Farmer (Ramesh Gowda)
                </span>
                <span>Enter →</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin("consumer")}
                className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-left text-xs font-semibold text-sky-900 transition hover:bg-sky-100"
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-sky-700" />
                  Demo Consumer (Ananya Sharma)
                </span>
                <span>Enter →</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin("admin")}
                className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-700" />
                  Demo Admin (Market Coordinator)
                </span>
                <span>Enter →</span>
              </button>
            </div>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-stone-600">
          New to HarvestLink?{" "}
          <Link
            href="/register"
            className="font-semibold text-emerald-700 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
