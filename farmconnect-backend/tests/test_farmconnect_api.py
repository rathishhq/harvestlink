"""Automated API & security tests for FarmConnect FastAPI backend (mocked Supabase)."""

from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.main import app


class FakeResponse:
    def __init__(self, data=None, count=None):
        self.data = data if data is not None else []
        self.count = count


class FakeQuery:
    def __init__(self, table_name: str, handler):
        self.table_name = table_name
        self.handler = handler
        self.op = "select"
        self.payload = None
        self.filters = []

    def select(self, *args, **kwargs):
        if self.op == "select":
            self.op = "select"
        return self

    def insert(self, payload):
        self.op = "insert"
        self.payload = payload
        return self

    def update(self, payload):
        self.op = "update"
        self.payload = payload
        return self

    def delete(self):
        self.op = "delete"
        return self

    def eq(self, col, val):
        self.filters.append(("eq", col, val))
        return self

    def neq(self, col, val):
        self.filters.append(("neq", col, val))
        return self

    def ilike(self, col, val):
        self.filters.append(("ilike", col, val))
        return self

    def gte(self, col, val):
        self.filters.append(("gte", col, val))
        return self

    def lte(self, col, val):
        self.filters.append(("lte", col, val))
        return self

    def order(self, *args, **kwargs):
        return self

    def limit(self, *args, **kwargs):
        return self

    def range(self, *args, **kwargs):
        return self

    def single(self):
        return self

    def execute(self):
        return self.handler(self.table_name, self.op, self.payload, self.filters)


class FakeSupabaseClient:
    def __init__(self, handler, rpc_handler=None):
        self.handler = handler
        self.rpc_handler = rpc_handler

    def table(self, name: str):
        return FakeQuery(name, self.handler)

    def rpc(self, fn_name: str, params=None):
        def _exec():
            if self.rpc_handler:
                return self.rpc_handler(fn_name, params)
            return FakeResponse(data={"success": True})

        return SimpleNamespace(execute=_exec)


def make_user(user_id: str, email: str = "user@example.com"):
    return SimpleNamespace(id=user_id, email=email)


class FarmConnectApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_and_auth_required(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["status"], "healthy")

        unauth = self.client.get("/api/listings/my-listings")
        self.assertEqual(unauth.status_code, 401)

    def test_invalid_token_rejected(self):
        with patch("app.routes.auth_routes.supabase.auth.get_user", side_effect=Exception("bad jwt")):
            res = self.client.get(
                "/api/auth/me",
                headers={"Authorization": "Bearer invalid-token"},
            )
            self.assertEqual(res.status_code, 401)

    def test_consumer_cannot_access_admin_or_farmer_listings(self):
        consumer = make_user("consumer-1", "c@example.com")

        def db_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data={"role": "consumer"})
            if table == "farmers":
                return FakeResponse(data=[])
            return FakeResponse(data=[])

        fake_db = FakeSupabaseClient(db_handler)
        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=consumer)),
            patch("app.routes.admin_routes.get_user_supabase", return_value=fake_db),
            patch("app.routes.listing_routes.get_user_supabase", return_value=fake_db),
        ):
            admin_res = self.client.get(
                "/api/admin/listings",
                headers={"Authorization": "Bearer tok"},
            )
            self.assertEqual(admin_res.status_code, 403)

            listing_res = self.client.get(
                "/api/listings/my-listings",
                headers={"Authorization": "Bearer tok"},
            )
            self.assertEqual(listing_res.status_code, 404)

    def test_farmer_create_listing_enforces_pending_and_ownership(self):
        farmer_user = make_user("farmer-uid-1", "f@example.com")
        inserted_rows = []

        def db_handler(table, op, payload, filters):
            if table == "farmers":
                return FakeResponse(data=[{"id": "farmer-row-1"}])
            if table == "listings" and op == "insert":
                row = {"id": "listing-1", **payload}
                inserted_rows.append(row)
                return FakeResponse(data=[row])
            return FakeResponse(data=[])

        fake_db = FakeSupabaseClient(db_handler)
        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=farmer_user)),
            patch("app.routes.listing_routes.get_user_supabase", return_value=fake_db),
            patch("app.routes.listing_routes.create_notification", return_value=None),
        ):
            res = self.client.post(
                "/api/listings/",
                headers={"Authorization": "Bearer tok"},
                json={
                    "crop_id": 1,
                    "listing_name": "Fresh Roma Tomatoes",
                    "price": 45.0,
                    "quantity": 100.0,
                    "unit": "kg",
                    "farmer_id": "attacker-id",
                    "approval_status": "approved",
                },
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(inserted_rows[0]["farmer_id"], "farmer-row-1")
            self.assertEqual(inserted_rows[0]["approval_status"], "pending")

    def test_image_upload_rejects_invalid_magic_bytes(self):
        farmer_user = make_user("farmer-uid-1")
        fake_admin = FakeSupabaseClient(
            lambda t, o, p, f: FakeResponse(data=[{"role": "farmer"}])
        )
        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=farmer_user)),
            patch("app.routes.image_routes.supabase_admin", fake_admin),
        ):
            res = self.client.post(
                "/api/images/upload",
                headers={"Authorization": "Bearer tok"},
                files={"file": ("fake.jpg", b"NOT_A_JPEG_FILE", "image/jpeg")},
            )
            self.assertEqual(res.status_code, 400)

    def test_marketplace_returns_paginated_approved_listings(self):
        sample = [
            {
                "id": "list-1",
                "listing_name": "Organic Tomatoes",
                "price": 40,
                "quantity": 20,
                "unit": "kg",
                "availability": "available",
                "created_at": "2026-12-01T00:00:00Z",
                "crops": {"crop_name": "Tomato", "category": "Vegetables", "description": "Fresh"},
                "farmers": {"village": "Maddur", "district": "Mandya"},
            }
        ]
        fake_public = FakeSupabaseClient(
            lambda t, o, p, f: FakeResponse(data=sample, count=1)
        )
        with patch("app.routes.marketplace_routes.supabase", fake_public):
            res = self.client.get("/api/marketplace/?page=1&page_size=10")
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertEqual(body["total"], 1)
            self.assertEqual(body["listings"][0]["listing_name"], "Organic Tomatoes")

    def test_obsolete_ecommerce_routes_removed(self):
        self.assertEqual(self.client.get("/api/cart/").status_code, 404)
        self.assertEqual(self.client.get("/api/orders/my-orders").status_code, 404)
        self.assertEqual(self.client.post("/api/payments/initiate/order-1").status_code, 404)

    def test_admin_approve_and_reject_listing(self):
        admin_user = make_user("admin-1", "admin@example.com")
        state = {"approval_status": "pending", "rejection_reason": None}

        def db_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data={"role": "admin"})
            if table == "listings" and op == "select":
                return FakeResponse(
                    data=[{
                        "id": "listing-1",
                        "farmer_id": "farmer-1",
                        "listing_name": "Fresh Tomatoes",
                        "approval_status": state["approval_status"],
                        "crops": {"crop_name": "Tomato"},
                    }]
                )
            if table == "listings" and op == "update":
                state["approval_status"] = payload["approval_status"]
                state["rejection_reason"] = payload.get("rejection_reason")
                return FakeResponse(
                    data=[{
                        "id": "listing-1",
                        "approval_status": state["approval_status"],
                        "rejection_reason": state["rejection_reason"],
                    }]
                )
            if table == "farmers":
                return FakeResponse(data=[{"user_id": "farmer-uid-1"}])
            return FakeResponse(data=[])

        fake_db = FakeSupabaseClient(db_handler)
        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=admin_user)),
            patch("app.routes.admin_routes.get_user_supabase", return_value=fake_db),
            patch("app.routes.admin_routes.supabase_admin", fake_db),
            patch("app.routes.admin_routes.create_notification", return_value=None),
        ):
            approve_res = self.client.patch(
                "/api/admin/listings/listing-1/approve",
                headers={"Authorization": "Bearer tok"},
            )
            self.assertEqual(approve_res.status_code, 200)
            self.assertEqual(state["approval_status"], "approved")

            reject_res = self.client.patch(
                "/api/admin/listings/listing-1/reject",
                headers={"Authorization": "Bearer tok"},
                json={"rejection_reason": "Blurry photo"},
            )
            self.assertEqual(reject_res.status_code, 200)
            self.assertEqual(state["approval_status"], "rejected")
            self.assertEqual(state["rejection_reason"], "Blurry photo")

            # Re-approve a previously rejected listing and clear rejection_reason
            reapprove_res = self.client.patch(
                "/api/admin/listings/listing-1/approve",
                headers={"Authorization": "Bearer tok"},
            )
            self.assertEqual(reapprove_res.status_code, 200)
            self.assertEqual(state["approval_status"], "approved")
            self.assertIsNone(state["rejection_reason"])

            # Reject a previously approved listing with a new reason
            rereject_res = self.client.patch(
                "/api/admin/listings/listing-1/reject",
                headers={"Authorization": "Bearer tok"},
                json={"rejection_reason": "Price out of date"},
            )
            self.assertEqual(rereject_res.status_code, 200)
            self.assertEqual(state["approval_status"], "rejected")
            self.assertEqual(state["rejection_reason"], "Price out of date")

    def test_admin_moderation_returns_404_for_missing_listing(self):
        admin_user = make_user("admin-1", "admin@example.com")

        def db_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data={"role": "admin"})
            return FakeResponse(data=[])

        fake_db = FakeSupabaseClient(db_handler)
        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=admin_user)),
            patch("app.routes.admin_routes.get_user_supabase", return_value=fake_db),
        ):
            res = self.client.patch(
                "/api/admin/listings/missing-id/approve",
                headers={"Authorization": "Bearer tok"},
            )
            self.assertEqual(res.status_code, 404)

    def test_notifications_list_and_mark_read(self):
        user = make_user("consumer-1")

        def db_handler(table, op, payload, filters):
            if table == "notifications" and op == "select":
                return FakeResponse(
                    data=[{"id": "n-1", "user_id": "consumer-1", "event_type": "order_created", "title": "Order placed", "message": "Placed", "is_read": False, "created_at": "2026-12-13T00:00:00Z"}],
                    count=1,
                )
            if table == "notifications" and op == "update":
                return FakeResponse(data=[{"id": "n-1", "is_read": True, "read_at": "2026-12-13T00:01:00Z"}])
            return FakeResponse(data=[])

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=user)),
            patch("app.routes.notification_routes.get_user_supabase", return_value=FakeSupabaseClient(db_handler)),
        ):
            list_res = self.client.get("/api/notifications/", headers={"Authorization": "Bearer tok"})
            self.assertEqual(list_res.status_code, 200)
            self.assertEqual(list_res.json()["unread_count"], 1)

            read_res = self.client.patch("/api/notifications/n-1/read", headers={"Authorization": "Bearer tok"})
            self.assertEqual(read_res.status_code, 200)
            self.assertTrue(read_res.json()["notification"]["is_read"])


if __name__ == "__main__":
    unittest.main()
