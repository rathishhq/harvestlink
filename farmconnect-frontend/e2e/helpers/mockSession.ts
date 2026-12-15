import type { Page } from "@playwright/test";

export type TestRole = "farmer" | "consumer" | "admin";

const SUPABASE_PROJECT_REF = "acbjdqbiiiiaufgeqdzi";
const STORAGE_KEY = `sb-${SUPABASE_PROJECT_REF}-auth-token`;

export function makeFakeJwt(userId: string, role: TestRole, email: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      email,
      role: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
      user_metadata: {
        role,
        full_name:
          role === "farmer"
            ? "Ramesh Gowda"
            : role === "admin"
              ? "Admin Coordinator"
              : "Ananya Sharma",
      },
    })
  ).toString("base64url");
  return `${header}.${payload}.fakesignature`;
}

export async function seedSupabaseSession(
  page: Page,
  role: TestRole
): Promise<void> {
  const userId = `${role}-test-uid-1`;
  const email = `${role}.qa@farmconnect.test`;
  const accessToken = makeFakeJwt(userId, role, email);
  const session = {
    access_token: accessToken,
    refresh_token: "fake-refresh-token",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: {
      id: userId,
      email,
      aud: "authenticated",
      role: "authenticated",
      user_metadata: {
        role,
        full_name:
          role === "farmer"
            ? "Ramesh Gowda"
            : role === "admin"
              ? "Admin Coordinator"
              : "Ananya Sharma",
        phone: "+91 98450 11223",
        village: "Maddur",
        district: "Mandya",
        address: "Mandya, Karnataka",
      },
    },
  };

  await page.addInitScript(
    ({ key, value }) => {
      window.localStorage.setItem(key, JSON.stringify(value));
    },
    { key: STORAGE_KEY, value: session }
  );

  // Intercept Supabase auth calls so no network request hits live Supabase
  await page.route("**/auth/v1/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/token")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(session),
      });
    }
    if (url.includes("/user")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(session.user),
      });
    }
    if (url.includes("/logout")) {
      return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });
}
