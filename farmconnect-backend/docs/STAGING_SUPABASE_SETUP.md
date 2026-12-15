# FarmConnect — Isolated Staging Supabase Setup Guide

> **CRITICAL PROTECTION RULE:** The existing development Supabase project `acbjdqbiiiiaufgeqdzi` MUST NEVER be used for automated database writes, test account creation, or E2E cleanup.

---

## 1. Create an Isolated Hosted Staging Project

1. Sign in to [Supabase Dashboard](https://supabase.com/dashboard).
2. Click **New Project** and name it `farmconnect-staging`.
3. Choose a new database password and region. Note the new project reference (it must **not** be `acbjdqbiiiiaufgeqdzi`).
4. Under **Project Settings → API**, copy:
   - Project URL (`https://<staging-ref>.supabase.co`)
   - `anon` / publishable key
   - `service_role` key (backend-only — never place in `NEXT_PUBLIC_*`)

## 2. Configure Local Staging Environment File

1. Copy `.env.e2e.example` to `.env.e2e.local` (already ignored by `.gitignore`).
2. Fill in:
   - `E2E_SUPABASE_URL`
   - `E2E_SUPABASE_PROJECT_REF`
   - `E2E_SUPABASE_ANON_KEY`
   - `E2E_SUPABASE_SERVICE_ROLE_KEY`
   - `E2E_ALLOW_DATABASE_WRITES=true`
   - `E2E_CONFIRMED_STAGING_PROJECT=true`
3. Never commit `.env.e2e.local` or print its keys.

## 3. Staging Schema Inventory & Missing Baseline

The repository contains additive migrations (`migrations/001_add_listing_details.sql` and `migrations/003_staging_non_payment_only.sql`), while the base tables, RPCs, triggers, and RLS policies were created manually in `acbjdqbiiiiaufgeqdzi`:

- **Base Tables:** `profiles`, `farmers`, `crops`, `listings`, `carts`, `cart_items`, `orders`, `order_items`, `payments` (payments on hold).
- **Database Functions / Triggers / RPCs:** `on_auth_user_created` trigger on `auth.users`, `checkout_cart(p_delivery_address text)` RPC.
- **Storage Bucket & Policies:** `crop-images` (public read, authenticated farmer upload to `{uid}/*`).

### Read-Only Export Queries (Run on `acbjdqbiiiiaufgeqdzi` SQL Editor to Capture Base DDL)

```sql
-- 1. List tables and columns
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

-- 2. List RLS policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
ORDER BY schemaname, tablename;

-- 3. Inspect checkout_cart & on_auth_user_created definitions
SELECT proname, pg_get_functiondef(oid)
FROM pg_proc
WHERE proname IN ('checkout_cart', 'on_auth_user_created');
```

## 4. Apply Staging Migrations (In Order)

Once the base schema, `checkout_cart`, `on_auth_user_created`, and `crop-images` bucket are replicated in `farmconnect-staging`, run in the **staging** SQL Editor:
1. `migrations/001_add_listing_details.sql`
2. `migrations/003_staging_non_payment_only.sql` *(non-payment only; PayU is on hold)*

## 5. Validate Staging

Run:
```powershell
.\scripts\run-all-tests.ps1 -Mode Staging
```
