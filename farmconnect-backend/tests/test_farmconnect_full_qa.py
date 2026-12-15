"""Expanded backend QA test suite (mocked Supabase; PayU held)."""

from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.services import notification_service
from tests.test_farmconnect_api import FakeResponse, FakeSupabaseClient, make_user


class FarmConnectFullQATests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    # --- Authentication & Profiles ---
    def test_auth_profile_and_farmer_setup(self):
        farmer = make_user("farmer-u1", "farmer@example.com")

        def admin_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data=[{"id": "farmer-u1", "full_name": "Ramesh", "phone": "9999999999", "role": "farmer", "created_at": "2026-12-01T00:00:00Z"}])
            if table == "farmers":
                return FakeResponse(data=[{"id": "f-1", "user_id": "farmer-u1", "village": "Maddur", "district": "Mandya", "address": "Main Rd"}])
            return FakeResponse(data=[])

        def user_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data=[{"id": "farmer-u1", "role": "farmer"}])
            if table == "farmers" and op == "select":
                return FakeResponse(data=[])
            if table == "farmers" and op == "insert":
                return FakeResponse(data=[{"id": "f-1", **payload}])
            return FakeResponse(data=[])

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=farmer)),
            patch("app.routes.auth_routes.supabase_admin", FakeSupabaseClient(admin_handler)),
            patch("app.routes.auth_routes.get_user_supabase", return_value=FakeSupabaseClient(user_handler)),
            patch("app.routes.auth_routes.create_notification", return_value=None),
        ):
            prof_res = self.client.get("/api/auth/profile", headers={"Authorization": "Bearer tok"})
            self.assertEqual(prof_res.status_code, 200)
            self.assertEqual(prof_res.json()["profile"]["role"], "farmer")
            self.assertEqual(prof_res.json()["farmer"]["village"], "Maddur")

            setup_res = self.client.post(
                "/api/auth/setup-farmer-profile",
                headers={"Authorization": "Bearer tok"},
                json={"full_name": "Ramesh", "phone": "9999999999", "village": "Maddur", "district": "Mandya", "address": "Main Rd"},
            )
            self.assertEqual(setup_res.status_code, 200)
            self.assertTrue(setup_res.json()["success"])

    # --- Farmer Listings Validation, Ownership, Update & Delete ---
    def test_listing_validation_and_substantive_edit_resets_approval(self):
        farmer = make_user("farmer-u1")
        captured_updates = []

        def db_handler(table, op, payload, filters):
            if table == "farmers":
                return FakeResponse(data=[{"id": "f-1"}])
            if table == "listings" and op == "update":
                captured_updates.append(payload)
                return FakeResponse(data=[{"id": "list-1", **payload}])
            if table == "listings" and op == "delete":
                return FakeResponse(data=[{"id": "list-1"}])
            return FakeResponse(data=[])

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=farmer)),
            patch("app.routes.listing_routes.get_user_supabase", return_value=FakeSupabaseClient(db_handler)),
        ):
            # Validation errors (invalid crop_id, price, quantity)
            bad = self.client.post(
                "/api/listings/",
                headers={"Authorization": "Bearer tok"},
                json={"crop_id": 0, "price": -5, "quantity": -1},
            )
            self.assertEqual(bad.status_code, 422)

            # Substantive update resets approval_status to pending
            upd = self.client.put(
                "/api/listings/list-1",
                headers={"Authorization": "Bearer tok"},
                json={"listing_name": "Updated Organic Tomatoes"},
            )
            self.assertEqual(upd.status_code, 200)
            self.assertEqual(captured_updates[0]["approval_status"], "pending")

            # Delete own listing
            dele = self.client.delete("/api/listings/list-1", headers={"Authorization": "Bearer tok"})
            self.assertEqual(dele.status_code, 200)

    # --- Image Upload Validation ---
    def test_image_upload_validation_cases(self):
        farmer = make_user("farmer-u1")
        consumer = make_user("consumer-u1")

        def admin_role(role):
            return FakeSupabaseClient(lambda t, o, p, f: FakeResponse(data=[{"role": role}]))

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=consumer)),
            patch("app.routes.image_routes.supabase_admin", admin_role("consumer")),
        ):
            res_403 = self.client.post(
                "/api/images/upload",
                headers={"Authorization": "Bearer tok"},
                files={"file": ("a.png", b"\x89PNG\r\n\x1a\n123", "image/png")},
            )
            self.assertEqual(res_403.status_code, 403)

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=farmer)),
            patch("app.routes.image_routes.supabase_admin", admin_role("farmer")),
        ):
            # Unsupported MIME
            res_mime = self.client.post(
                "/api/images/upload",
                headers={"Authorization": "Bearer tok"},
                files={"file": ("a.gif", b"GIF89a", "image/gif")},
            )
            self.assertEqual(res_mime.status_code, 400)

            # Oversized (> 5 MB)
            big = b"\xff\xd8\xff" + (b"0" * (5 * 1024 * 1024 + 10))
            res_big = self.client.post(
                "/api/images/upload",
                headers={"Authorization": "Bearer tok"},
                files={"file": ("big.jpg", big, "image/jpeg")},
            )
            self.assertEqual(res_big.status_code, 413)

    # --- Marketplace ---
    def test_marketplace_detail_404_and_invalid_price_range(self):
        fake_public = FakeSupabaseClient(lambda t, o, p, f: FakeResponse(data=[]))
        with patch("app.routes.marketplace_routes.supabase", fake_public):
            bad_price = self.client.get("/api/marketplace/?min_price=100&max_price=50")
            self.assertEqual(bad_price.status_code, 422)

            not_found = self.client.get("/api/marketplace/non-existent-id")
            self.assertEqual(not_found.status_code, 404)

    # --- Consumer Cart, Checkout & Order Cancellation ---
    def test_consumer_checkout_and_cancel_restores_stock_once(self):
        consumer = make_user("consumer-1")
        order_uuid = "33333333-3333-3333-3333-333333333333"
        state = {"order_status": "pending", "item_status": "pending", "listing_qty": 10.0}

        def user_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data=[{"role": "consumer"}])
            return FakeResponse(data=[])

        def rpc_handler(fn_name, params):
            return FakeResponse(data={"success": True, "order_id": order_uuid, "total_amount": 100})

        def admin_handler(table, op, payload, filters):
            if table == "orders" and op == "select":
                return FakeResponse(data=[{"id": order_uuid, "consumer_id": "consumer-1", "status": state["order_status"], "payment_status": "pending"}])
            if table == "orders" and op == "update":
                state["order_status"] = payload["status"]
                return FakeResponse(data=[{"id": order_uuid}])
            if table == "order_items" and op == "select":
                return FakeResponse(data=[{"id": "oi-1", "listing_id": "l-1", "farmer_id": "f-1", "quantity": 4, "item_status": state["item_status"]}])
            if table == "order_items" and op == "update":
                state["item_status"] = "cancelled"
                return FakeResponse(data=[{"id": "oi-1"}])
            if table == "listings" and op == "select":
                return FakeResponse(data=[{"id": "l-1", "quantity": state["listing_qty"], "availability": "available"}])
            if table == "listings" and op == "update":
                state["listing_qty"] = payload["quantity"]
                return FakeResponse(data=[{"id": "l-1"}])
            return FakeResponse(data=[])

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=consumer)),
            patch("app.routes.order_routes.get_user_supabase", return_value=FakeSupabaseClient(user_handler, rpc_handler)),
            patch("app.routes.order_routes.supabase_admin", FakeSupabaseClient(admin_handler)),
            patch("app.routes.order_routes.create_notification", return_value=None),
        ):
            bad_chk = self.client.post(
                "/api/orders/checkout",
                headers={"Authorization": "Bearer tok"},
                json={"delivery_address": "123"},
            )
            self.assertEqual(bad_chk.status_code, 422)

            chk = self.client.post(
                "/api/orders/checkout",
                headers={"Authorization": "Bearer tok"},
                json={"delivery_address": "42 MG Road, Bengaluru"},
            )
            self.assertEqual(chk.status_code, 200)
            self.assertEqual(chk.json()["order_id"], order_uuid)

            c1 = self.client.post(f"/api/orders/{order_uuid}/cancel", headers={"Authorization": "Bearer tok"})
            self.assertEqual(c1.status_code, 200)
            self.assertEqual(state["listing_qty"], 14.0)

            # Duplicate cancel blocked (stock not restored twice)
            c2 = self.client.post(f"/api/orders/{order_uuid}/cancel", headers={"Authorization": "Bearer tok"})
            self.assertEqual(c2.status_code, 409)
            self.assertEqual(state["listing_qty"], 14.0)

    # --- Admin Moderation, Users & Overview ---
    def test_admin_overview_moderation_and_user_role_guard(self):
        admin = make_user("admin-1")

        def user_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data={"role": "admin"})
            if table == "listings" and op == "update":
                return FakeResponse(data=[{"id": "list-1", "approval_status": payload["approval_status"], "rejection_reason": payload.get("rejection_reason")}])
            return FakeResponse(data=[])

        def admin_handler(table, op, payload, filters):
            if table == "listings":
                return FakeResponse(data=[{"approval_status": "pending"}, {"approval_status": "approved"}])
            if table == "profiles":
                return FakeResponse(data=[{"role": "admin"}, {"role": "farmer"}, {"role": "consumer"}])
            if table == "orders":
                return FakeResponse(data=[{"status": "pending", "payment_status": "pending", "total_amount": 100}])
            return FakeResponse(data=[])

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=admin)),
            patch("app.routes.admin_routes.get_user_supabase", return_value=FakeSupabaseClient(user_handler)),
            patch("app.routes.admin_routes.supabase_admin", FakeSupabaseClient(admin_handler)),
            patch("app.routes.admin_routes._notify_listing_farmer", return_value=None),
        ):
            ov = self.client.get("/api/admin/overview", headers={"Authorization": "Bearer tok"})
            self.assertEqual(ov.status_code, 200)
            self.assertEqual(ov.json()["overview"]["listings"]["pending"], 1)

            rej = self.client.patch(
                "/api/admin/listings/list-1/reject",
                headers={"Authorization": "Bearer tok"},
                json={"rejection_reason": "Unclear crop image"},
            )
            self.assertEqual(rej.status_code, 200)
            self.assertEqual(rej.json()["listing"]["rejection_reason"], "Unclear crop image")

            # Cannot demote self
            demote = self.client.patch(
                "/api/admin/users/admin-1/role",
                headers={"Authorization": "Bearer tok"},
                json={"role": "consumer"},
            )
            self.assertEqual(demote.status_code, 400)

    # --- Notifications Deduplication ---
    def test_notification_dedupe_prevents_duplicates(self):
        inserts = []

        def admin_handler(table, op, payload, filters):
            if table == "notifications" and op == "select":
                return FakeResponse(data=[{"id": "existing-n1"}] if inserts else [])
            if table == "notifications" and op == "insert":
                inserts.append(payload)
                return FakeResponse(data=[{"id": "existing-n1", **payload}])
            return FakeResponse(data=[])

        with patch("app.services.notification_service.supabase_admin", FakeSupabaseClient(admin_handler)):
            first = notification_service.create_notification(
                user_id="u-1",
                event_type="order_created",
                title="Order placed",
                message="Placed",
                dedupe_key="order_created:123",
            )
            second = notification_service.create_notification(
                user_id="u-1",
                event_type="order_created",
                title="Order placed",
                message="Placed",
                dedupe_key="order_created:123",
            )
            self.assertIsNotNone(first)
            self.assertEqual(len(inserts), 1)
            self.assertEqual(second["id"], "existing-n1")


if __name__ == "__main__":
    unittest.main()
