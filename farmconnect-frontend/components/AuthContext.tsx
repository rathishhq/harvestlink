"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  getCurrentProfile,
  loginDemoRole,
  logoutUser,
} from "@/services/api";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { Profile, UserRole } from "@/types/database";

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<Profile | null>>;
  logout: () => Promise<void>;
  demoLogin: (role: UserRole) => Promise<Profile>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const profile = await getCurrentProfile();
      setUser(profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getCurrentProfile()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (!isSupabaseConfigured || !supabase) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        return;
      }
      if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
        getCurrentProfile()
          .then((profile) => {
            if (active) setUser(profile);
          })
          .catch(() => {
            if (active) setUser(null);
          });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
  }, []);

  const demoLogin = useCallback(async (role: UserRole) => {
    const profile = await loginDemoRole(role);
    setUser(profile);
    return profile;
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, setUser, logout, demoLogin }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
