"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBasket, Tractor } from "lucide-react";
import { registerUser } from "@/services/api";
import { useAuth } from "@/components/AuthContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { BackendNotice } from "@/components/BackendNotice";
import { Button, Field, Notice, cx, inputClasses } from "@/components/ui";

type Role = "farmer" | "consumer";

const ROLE_OPTIONS: Array<{ value: Role; label: string; body: string; icon: typeof Tractor }> = [
  { value: "farmer", label: "I'm a farmer", body: "List crops and get contacted by buyers", icon: Tractor },
  { value: "consumer", label: "I'm a buyer", body: "Find produce and contact farmers", icon: ShoppingBasket },
];

export default function RegisterPage() {
  const router = useRouter();
  const { setUser } = useAuth();

  const [role, setRole] = useState<Role>("farmer");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [village, setVillage] = useState("");
  const [district, setDistrict] = useState("");
  const [farmName, setFarmName] = useState("");
  const [bio, setBio] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setVerificationNotice(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (role === "farmer" && !farmName.trim()) {
      setError("Please enter your farm or grower name.");
      return;
    }
    if (role === "farmer" && (!village.trim() || !district.trim())) {
      setError("Please enter both your village and district.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerUser({
        full_name: fullName,
        email,
        password,
        phone,
        role,
        farm_name: role === "farmer" ? farmName : undefined,
        location,
        village: role === "farmer" ? village : undefined,
        district: role === "farmer" ? district : undefined,
        bio,
      });
      if (result.emailConfirmationRequired || !result.profile) {
        setVerificationNotice(result.message);
        return;
      }
      setUser(result.profile);
      router.push(result.profile.role === "farmer" ? "/farmer" : "/marketplace");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = !isSupabaseConfigured;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-14 sm:px-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Create an account</h1>
        <p className="text-sm text-muted-foreground">
          It takes a minute. Farmer listings are reviewed before they appear in the marketplace.
        </p>
      </div>

      <BackendNotice />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-foreground">Account type</legend>
        <div className="grid grid-cols-2 gap-3">
          {ROLE_OPTIONS.map((opt) => {
            const active = role === opt.value;
            return (
              <label
                key={opt.value}
                className={cx(
                  "flex cursor-pointer flex-col gap-2 rounded-md border p-4 transition-colors",
                  active
                    ? "border-primary bg-accent-soft"
                    : "border-border bg-surface hover:border-border-strong"
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={opt.value}
                  checked={active}
                  onChange={() => setRole(opt.value)}
                  className="sr-only"
                />
                <opt.icon className={cx("h-5 w-5", active ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
                <span className="text-sm font-semibold text-foreground">{opt.label}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">{opt.body}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {error && <Notice tone="error">{error}</Notice>}
      {verificationNotice && (
        <Notice tone="success" title="Check your email to continue">
          {verificationNotice}{" "}
          <Link href="/login" className="font-medium underline">
            Go to log in
          </Link>
        </Notice>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" htmlFor="full_name" required>
            <input id="full_name" type="text" autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClasses} disabled={disabled} />
          </Field>
          <Field label="Phone number" htmlFor="phone" required hint={role === "farmer" ? "Buyers will use this to call or WhatsApp you." : undefined}>
            <input id="phone" type="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98450 11223" className={inputClasses} disabled={disabled} />
          </Field>
          <Field label="Email" htmlFor="email" required>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClasses} disabled={disabled} />
          </Field>
          <Field label="Password" htmlFor="password" required hint="At least 6 characters.">
            <input id="password" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClasses} disabled={disabled} />
          </Field>
        </div>

        <Field label="Town or city" htmlFor="location" required>
          <input id="location" type="text" autoComplete="address-level2" required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Mandya, Karnataka" className={inputClasses} disabled={disabled} />
        </Field>

        {role === "farmer" && (
          <div className="flex flex-col gap-5 border-t border-border pt-5">
            <Field label="Farm name" htmlFor="farm_name" required>
              <input id="farm_name" type="text" required value={farmName} onChange={(e) => setFarmName(e.target.value)} className={inputClasses} disabled={disabled} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Village" htmlFor="village" required>
                <input id="village" type="text" required value={village} onChange={(e) => setVillage(e.target.value)} className={inputClasses} disabled={disabled} />
              </Field>
              <Field label="District" htmlFor="district" required>
                <input id="district" type="text" required value={district} onChange={(e) => setDistrict(e.target.value)} className={inputClasses} disabled={disabled} />
              </Field>
            </div>
            <Field label="About your farm" htmlFor="bio" hint="Optional. Growing practices, pickup times, anything buyers should know.">
              <textarea id="bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className={inputClasses} disabled={disabled} />
            </Field>
          </div>
        )}

        <Button type="submit" size="lg" loading={submitting} disabled={disabled} className="w-full">
          {submitting ? "Creating account" : role === "farmer" ? "Create farmer account" : "Create buyer account"}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
