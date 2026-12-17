"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loginUser } from "@/services/api";
import { useAuth } from "@/components/AuthContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { BackendNotice } from "@/components/BackendNotice";
import { Button, Field, Notice, inputClasses } from "@/components/ui";
import type { UserRole } from "@/types/database";

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();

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

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 px-4 py-16 sm:px-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Log in</h1>
        <p className="text-sm text-muted-foreground">
          Farmers, buyers and admins use the same login.
        </p>
      </div>

      <BackendNotice />
      {error && <Notice tone="error">{error}</Notice>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate={false}>
        <Field label="Email" htmlFor="email">
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputClasses}
            disabled={!isSupabaseConfigured}
          />
        </Field>
        <Field label="Password" htmlFor="password">
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClasses}
            disabled={!isSupabaseConfigured}
          />
        </Field>
        <Button
          type="submit"
          size="lg"
          loading={submitting}
          disabled={!isSupabaseConfigured}
          className="mt-2 w-full"
        >
          {submitting ? "Logging in" : "Log in"}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        {"Don't have an account? "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Create one
        </Link>
      </p>
    </div>
  );
}
