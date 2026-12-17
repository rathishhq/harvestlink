import { Notice } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isBackendConfigured } from "@/services/api";

export const isLiveDataConfigured = isBackendConfigured && isSupabaseConfigured;

export function BackendNotice({ className }: { className?: string }) {
  if (isLiveDataConfigured) return null;
  const missing = [
    !isBackendConfigured && "NEXT_PUBLIC_API_URL",
    !isSupabaseConfigured && "NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ].filter(Boolean);
  return (
    <Notice tone="warning" title="Backend not connected" className={className}>
      FarmConnect shows only real data from its FastAPI backend and Supabase. Set{" "}
      <code className="font-mono text-xs">{missing.join(" and ")}</code> to load listings
      and enable sign-in.
    </Notice>
  );
}
