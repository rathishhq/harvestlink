-- Additive migration for FarmConnect public.listings
-- Adds listing-specific display and harvest metadata columns without
-- modifying public.crops, existing records, or RLS policies.

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS listing_name text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS harvest_date date,
  ADD COLUMN IF NOT EXISTS is_organic boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS description text;
