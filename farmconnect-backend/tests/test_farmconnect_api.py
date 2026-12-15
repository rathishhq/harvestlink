"""Automated API & security tests for FarmConnect FastAPI backend (mocked Supabase)."""

from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.main import app
from app.routes import payment_routes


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

    def test_cart_rejects_quantity_exceeding_stock(self):
        consumer = make_user("consumer-1")

        def db_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data=[{"role": "consumer"}])
            if table == "listings":
                return FakeResponse(
                    data=[{
                        "id": "11111111-1111-1111-1111-111111111111",
                        "price": 50,
                        "quantity": 5,
                        "unit": "kg",
                        "availability": "available",
                        "approval_status": "approved",
                    }]
                )
            if table == "carts":
                return FakeResponse(data=[{"id": "cart-1"}])
            return FakeResponse(data=[])

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=consumer)),
            patch("app.routes.cart_routes.get_user_supabase", return_value=FakeSupabaseClient(db_handler)),
        ):
            res = self.client.post(
                "/api/cart/add",
                headers={"Authorization": "Bearer tok"},
                json={
                    "listing_id": "11111111-1111-1111-1111-111111111111",
                    "quantity": 10,
                },
            )
            self.assertEqual(res.status_code, 400)
            self.assertIn("exceeds", res.json()["detail"].lower())

    def test_farmer_fulfillment_blocked_until_paid_and_cancel_restores_stock(self):
        farmer_user = make_user("farmer-uid-1")
        state = {"item_status": "pending", "listing_qty": 10.0, "payment_status": "pending"}

        def user_db_handler(table, op, payload, filters):
            if table == "profiles":
                return FakeResponse(data=[{"role": "farmer"}])
            if table == "farmers":
                return FakeResponse(data=[{"id": "farmer-1"}])
            if table == "order_items" and op == "select":
                return FakeResponse(
                    data=[{
                        "id": "item-1",
                        "order_id": "order-1",
                        "listing_id": "listing-1",
                        "quantity": 3,
                        "item_status": state["item_status"],
                        "crop_name": "Tomato",
                    }]
                )
            if table == "order_items" and op == "update":
                state["item_status"] = payload["item_status"]
                return FakeResponse(data=[{"id": "item-1", "order_id": "order-1", "item_status": state["item_status"]}])
            return FakeResponse(data=[])

        def admin_db_handler(table, op, payload, filters):
            if table == "orders" and op == "select":
                return FakeResponse(data=[{"id": "order-1", "consumer_id": "c-1", "payment_status": state["payment_status"], "payment_method": "payu", "status": "pending"}])
            if table == "listings" and op == "select":
                return FakeResponse(data=[{"id": "listing-1", "quantity": state["listing_qty"], "availability": "available"}])
            if table == "listings" and op == "update":
                state["listing_qty"] = payload["quantity"]
                return FakeResponse(data=[{"id": "listing-1", "quantity": state["listing_qty"]}])
            if table == "order_items" and op == "select":
                return FakeResponse(data=[{"item_status": state["item_status"]}])
            return FakeResponse(data=[])

        with (
            patch("app.routes.auth_routes.supabase.auth.get_user", return_value=SimpleNamespace(user=farmer_user)),
            patch("app.routes.order_routes.get_user_supabase", return_value=FakeSupabaseClient(user_db_handler)),
            patch("app.routes.order_routes.supabase_admin", FakeSupabaseClient(admin_db_handler)),
            patch("app.routes.order_routes.create_notification", return_value=None),
        ):
            # Confirm blocked while payment_status == "pending"
            blocked = self.client.patch(
                "/api/orders/farmer/items/item-1/status",
                headers={"Authorization": "Bearer tok"},
                json={"item_status": "confirmed"},
            )
            self.assertEqual(blocked.status_code, 409)

            # Cancel allowed and restores stock (+3 -> 13.0)
            cancelled = self.client.patch(
                "/api/orders/farmer/items/item-1/status",
                headers={"Authorization": "Bearer tok"},
                json={"item_status": "cancelled"},
            )
            self.assertEqual(cancelled.status_code, 200)
            self.assertEqual(state["listing_qty"], 13.0)

    def test_payu_callback_signature_verification_and_idempotency(self):
        test_key = "test_merchant_key"
        test_salt = "test_merchant_salt"
        order_uuid = "22222222-2222-2222-2222-222222222222"
        payment_state = {"status": "initiated", "order_payment_status": "pending", "order_status": "pending"}

        fields = {
            "key": test_key,
            "txnid": "FC1234567890",
            "amount": "150.00",
            "productinfo": "FarmConnect Order 22222222",
            "firstname": "Ananya",
            "email": "ananya@example.com",
            "status": "success",
            "mihpayid": "PAYU999",
            "mode": "UPI",
        }
        fields["hash"] = payment_routes.compute_payu_response_hash(fields, test_salt)

        def admin_handler(table, op, payload, filters):
            if table == "payments" and op == "select":
                return FakeResponse(data=[{
                    "id": "pay-1",
                    "order_id": order_uuid,
                    "consumer_id": "consumer-1",
                    "amount": "150.00",
                    "status": payment_state["status"],
                }])
            if table == "payments" and op == "update":
                payment_state["status"] = payload["status"]
                return FakeResponse(data=[{"id": "pay-1", "status": payment_state["status"]}])
            if table == "orders" and op == "select":
                return FakeResponse(data=[{"status": payment_state["order_status"]}])
            if table == "orders" and op == "update":
                payment_state["order_payment_status"] = payload.get("payment_status", payment_state["order_payment_status"])
                payment_state["order_status"] = payload.get("status", payment_state["order_status"])
                return FakeResponse(data=[{"id": order_uuid}])
            return FakeResponse(data=[])

        with (
            patch.object(payment_routes, "PAYU_KEY", test_key),
            patch.object(payment_routes, "PAYU_SALT", test_salt),
            patch("app.routes.payment_routes.supabase_admin", FakeSupabaseClient(admin_handler)),
            patch("app.routes.payment_routes.create_notification", return_value=None),
        ):
            # 1. Tampered hash rejected
            bad_fields = {**fields, "hash": "0" * 128}
            bad_res = self.client.post("/api/payments/payu/callback", data=bad_fields)
            self.assertEqual(bad_res.status_code, 400)
            self.assertEqual(payment_state["status"], "initiated")

            # 2. Tampered amount rejected
            bad_amt = {**fields, "amount": "1.00"}
            bad_amt["hash"] = payment_routes.compute_payu_response_hash(bad_amt, test_salt)
            amt_res = self.client.post("/api/payments/payu/callback", data=bad_amt)
            self.assertEqual(amt_res.status_code, 400)

            # 3. Valid callback succeeds
            ok_res = self.client.post("/api/payments/payu/callback", data=fields)
            self.assertEqual(ok_res.status_code, 200)
            self.assertEqual(ok_res.json()["payment_status"], "success")
            self.assertFalse(ok_res.json()["duplicate"])
            self.assertEqual(payment_state["order_payment_status"], "success")
            self.assertEqual(payment_state["order_status"], "confirmed")

            # 4. Duplicate callback is idempotent
            dup_res = self.client.post("/api/payments/payu/callback", data=fields)
            self.assertEqual(dup_res.status_code, 200)
            self.assertTrue(dup_res.json()["duplicate"])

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
