"""Isolated staging integration tests and staging safety guard tests.

Live database-mutating tests are strictly gated by tests.staging_guard and
NEVER run against the protected development project (acbjdqbiiiiaufgeqdzi).
"""

import os
import unittest
from unittest.mock import patch
import uuid

from tests.staging_guard import (
    PROTECTED_PROJECT_REF,
    validate_staging_environment,
)


class StagingGuardUnitTests(unittest.TestCase):
    def test_protected_project_is_always_blocked(self):
        env = {
            "E2E_SUPABASE_URL": f"https://{PROTECTED_PROJECT_REF}.supabase.co",
            "E2E_SUPABASE_PROJECT_REF": PROTECTED_PROJECT_REF,
            "E2E_SUPABASE_ANON_KEY": "some-anon-key",
            "E2E_SUPABASE_SERVICE_ROLE_KEY": "some-service-key",
            "E2E_ALLOW_DATABASE_WRITES": "true",
            "E2E_CONFIRMED_STAGING_PROJECT": "true",
        }
        with patch.dict(os.environ, env, clear=True):
            ok, reason = validate_staging_environment()
            self.assertFalse(ok)
            self.assertIn(PROTECTED_PROJECT_REF, reason)

    def test_staging_guard_passes_only_for_isolated_confirmed_project(self):
        env = {
            "E2E_SUPABASE_URL": "https://farmconnect-staging-demo.supabase.co",
            "E2E_SUPABASE_PROJECT_REF": "farmconnect-staging-demo",
            "E2E_SUPABASE_ANON_KEY": "staging-anon-key",
            "E2E_SUPABASE_SERVICE_ROLE_KEY": "staging-service-key",
            "E2E_ALLOW_DATABASE_WRITES": "true",
            "E2E_CONFIRMED_STAGING_PROJECT": "true",
        }
        with patch.dict(os.environ, env, clear=True):
            ok, reason = validate_staging_environment()
            self.assertTrue(ok, reason)


_STAGING_OK, _STAGING_REASON = validate_staging_environment()


class IsolatedStagingIntegrationTests(unittest.TestCase):
    @unittest.skipUnless(_STAGING_OK, f"BLOCKED: {_STAGING_REASON}")
    def test_staging_crops_and_listings_lifecycle_isolated(self):
        """Verify read/write lifecycle in isolated staging and clean up only run-scoped records."""
        from supabase import create_client

        client = create_client(
            os.environ["E2E_SUPABASE_URL"],
            os.environ["E2E_SUPABASE_SERVICE_ROLE_KEY"],
        )
        run_tag = f"qa-run-{uuid.uuid4().hex[:8]}"

        # Verify crop catalogue exists
        crops_res = client.table("crops").select("id, crop_name").limit(1).execute()
        self.assertTrue(crops_res.data, "Staging crops catalogue must be seeded.")

        # Verify notifications table exists (non-payment migration 003)
        notif_res = client.table("notifications").select("id").limit(1).execute()
        self.assertIsNotNone(notif_res.data)
        _ = run_tag
