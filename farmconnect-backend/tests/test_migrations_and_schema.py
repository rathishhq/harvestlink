"""Schema and SQL migration verification tests (read-only)."""

import os
from pathlib import Path
import unittest


MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"


class MigrationAndSchemaTests(unittest.TestCase):
    def test_migration_files_exist_and_are_additive_only(self):
        m1 = MIGRATIONS_DIR / "001_add_listing_details.sql"
        m2 = MIGRATIONS_DIR / "002_moderation_orders_payments_notifications.sql"

        self.assertTrue(m1.exists(), "Missing 001_add_listing_details.sql")
        self.assertTrue(m2.exists(), "Missing 002_moderation_orders_payments_notifications.sql")

        sql1 = m1.read_text(encoding="utf-8")
        sql2 = m2.read_text(encoding="utf-8")
        combined = f"{sql1}\n{sql2}".lower()

        # Verify additive-only safety: no destructive statements
        for forbidden in ("drop table", "truncate ", "delete from", "drop column"):
            self.assertNotIn(forbidden, combined)

        # Verify required columns and tables are declared
        for expected in (
            "listing_name",
            "location",
            "harvest_date",
            "is_organic",
            "description",
            "rejection_reason",
            "payment_method",
            "create table if not exists public.notifications",
            "dedupe_key",
            "enable row level security",
        ):
            self.assertIn(expected, combined)

    @unittest.skipUnless(
        os.getenv("E2E_TEST_ENABLED", "").lower() == "true",
        "BLOCKED: Isolated staging/local Supabase environment not configured (E2E_TEST_ENABLED != true).",
    )
    def test_live_isolated_database_schema_read_only(self):
        from app.database import supabase_admin

        for table_name, cols in (
            ("listings", "id, listing_name, location, harvest_date, is_organic, description, rejection_reason"),
            ("orders", "id, payment_method, status, payment_status"),
            ("notifications", "id, user_id, event_type, is_read"),
        ):
            res = supabase_admin.table(table_name).select(cols).limit(1).execute()
            self.assertIsNotNone(res.data)
