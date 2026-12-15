"""Mocked unit tests for public marketplace farmer contact & search."""

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app


class FakeResponse:
    def __init__(self, data=None, count=None):
        self.data = data if data is not None else []
        self.count = count


class FakeMarketplaceQuery:
    def __init__(self, table_name: str, db):
        self.table_name = table_name
        self.db = db
        self.filters = []
        self.order_col = None
        self.order_desc = False
        self.range_bounds = None
        self.limit_n = None

    def select(self, *args, **kwargs):
        return self

    def eq(self, col, val):
        self.filters.append(("eq", col, val))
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

    def in_(self, col, vals):
        self.filters.append(("in_", col, list(vals)))
        return self

    def order(self, col, desc=False):
        self.order_col = col
        self.order_desc = desc
        return self

    def limit(self, n):
        self.limit_n = n
        return self

    def range(self, start, end):
        self.range_bounds = (start, end)
        return self

    def execute(self):
        return self.db.execute(
            self.table_name,
            self.filters,
            self.order_col,
            self.order_desc,
            self.range_bounds,
            self.limit_n,
        )


def _get_nested(row, dotted_key):
    cur = row
    for part in dotted_key.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(part)
    return cur


class FakeMarketplaceDb:
    def __init__(self, listings, farmers, profiles):
        self.tables = {
            "listings": listings,
            "farmers": farmers,
            "profiles": profiles,
        }

    def table(self, name: str):
        return FakeMarketplaceQuery(name, self)

    def execute(self, table_name, filters, order_col, order_desc, range_bounds, limit_n):
        rows = [dict(r) for r in self.tables.get(table_name, [])]

        for op, col, val in filters:
            if op == "eq":
                rows = [r for r in rows if _get_nested(r, col) == val]
            elif op == "ilike":
                needle = str(val).strip("%").lower()
                rows = [
                    r
                    for r in rows
                    if isinstance(_get_nested(r, col), str)
                    and needle in _get_nested(r, col).lower()
                ]
            elif op == "gte":
                rows = [r for r in rows if _get_nested(r, col) is not None and _get_nested(r, col) >= val]
            elif op == "lte":
                rows = [r for r in rows if _get_nested(r, col) is not None and _get_nested(r, col) <= val]
            elif op == "in_":
                rows = [r for r in rows if _get_nested(r, col) in val]

        if order_col:
            rows.sort(key=lambda r: r.get(order_col, ""), reverse=order_desc)

        total = len(rows)

        if range_bounds is not None:
            start, end = range_bounds
            rows = rows[start : end + 1]
        elif limit_n is not None:
            rows = rows[:limit_n]

        return FakeResponse(data=rows, count=total)


class MarketplaceContactTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.listings = [
            {
                "id": "list-1",
                "farmer_id": "farmer-1",
                "listing_name": "Organic Roma Tomatoes",
                "price": 45.0,
                "quantity": 50,
                "unit": "kg",
                "location": "Maddur, Mandya",
                "harvest_date": "2026-12-01",
                "is_organic": True,
                "description": "Freshly harvested organic Roma tomatoes.",
                "image_url": None,
                "availability": "available",
                "approval_status": "approved",
                "created_at": "2026-12-02T10:00:00Z",
                "crops": {
                    "crop_name": "Tomato",
                    "category": "Vegetables",
                    "description": "Fresh red tomatoes",
                },
                "farmers": {"village": "Maddur", "district": "Mandya"},
            },
            {
                "id": "list-2",
                "farmer_id": "farmer-2",
                "listing_name": "Basmati Harvest Pack",
                "price": 120.0,
                "quantity": 100,
                "unit": "kg",
                "location": "Devanahalli, Bengaluru Rural",
                "harvest_date": "2026-12-02",
                "is_organic": False,
                "description": "Aromatic aged rice.",
                "image_url": None,
                "availability": "available",
                "approval_status": "approved",
                "created_at": "2026-12-03T10:00:00Z",
                "crops": {
                    "crop_name": "Rice",
                    "category": "Grains",
                    "description": "Long grain rice",
                },
                "farmers": {"village": "Devanahalli", "district": "Bengaluru Rural"},
            },
            {
                "id": "list-3",
                "farmer_id": "farmer-3",
                "listing_name": "Wildflower Honey Jar",
                "price": 320.0,
                "quantity": 20,
                "unit": "jar",
                "location": "Madikeri, Kodagu",
                "harvest_date": "2026-12-01",
                "is_organic": True,
                "description": "Raw forest honey.",
                "image_url": None,
                "availability": "available",
                "approval_status": "approved",
                "created_at": "2026-12-01T10:00:00Z",
                "crops": {
                    "crop_name": "Honey",
                    "category": "Dairy & Honey",
                    "description": "Pure honey",
                },
                "farmers": {"village": "Madikeri", "district": "Kodagu"},
            },
        ]
        self.farmers = [
            {
                "id": "farmer-1",
                "user_id": "user-1",
                "village": "Maddur",
                "district": "Mandya",
                "address": "Plot 12, River Road, Maddur",
            },
            {
                "id": "farmer-2",
                "user_id": "user-2",
                "village": "Devanahalli",
                "district": "Bengaluru Rural",
                "address": "Survey 44, Devanahalli",
            },
            {
                "id": "farmer-3",
                "user_id": "user-3",
                "village": "Madikeri",
                "district": "Kodagu",
                "address": None,
            },
        ]
        self.profiles = [
            {
                "id": "user-1",
                "full_name": "Ramesh Gowda",
                "phone": "+91 9876543210",
                "role": "farmer",
                "created_at": "2026-01-01T00:00:00Z",
            },
            {
                "id": "user-2",
                "full_name": "Suresh Kumar",
                "phone": "+91 9123456789",
                "role": "farmer",
                "created_at": "2026-01-02T00:00:00Z",
            },
            {
                "id": "user-3",
                "full_name": "Kavitha B",
                "phone": None,
                "role": "farmer",
                "created_at": "2026-01-03T00:00:00Z",
            },
        ]

    def _run_with_db(self):
        fake_db = FakeMarketplaceDb(self.listings, self.farmers, self.profiles)
        return (
            patch("app.routes.marketplace_routes.supabase", fake_db),
            patch("app.routes.marketplace_routes.supabase_admin", fake_db),
        )

    def test_marketplace_list_returns_distinct_farmer_contacts_without_private_fields(self):
        p1, p2 = self._run_with_db()
        with p1, p2:
            res = self.client.get("/api/marketplace/")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["success"])
        self.assertEqual(body["total"], 3)

        by_id = {item["id"]: item for item in body["listings"]}
        f1 = by_id["list-1"]["farmers"]
        f2 = by_id["list-2"]["farmers"]
        f3 = by_id["list-3"]["farmers"]

        self.assertEqual(f1["full_name"], "Ramesh Gowda")
        self.assertEqual(f1["phone"], "+91 9876543210")
        self.assertEqual(f1["village"], "Maddur")
        self.assertEqual(f1["district"], "Mandya")
        self.assertEqual(f1["address"], "Plot 12, River Road, Maddur")

        self.assertEqual(f2["full_name"], "Suresh Kumar")
        self.assertEqual(f2["phone"], "+91 9123456789")
        self.assertNotEqual(f1["full_name"], f2["full_name"])
        self.assertNotEqual(f1["phone"], f2["phone"])

        # Missing phone & address handled gracefully
        self.assertEqual(f3["full_name"], "Kavitha B")
        self.assertIsNone(f3["phone"])
        self.assertIsNone(f3["address"])

        # No private profile fields exposed
        for farmer_obj in (f1, f2, f3):
            self.assertNotIn("user_id", farmer_obj)
            self.assertNotIn("role", farmer_obj)
            self.assertNotIn("created_at", farmer_obj)

    def test_marketplace_detail_returns_correct_farmer_contact(self):
        p1, p2 = self._run_with_db()
        with p1, p2:
            res1 = self.client.get("/api/marketplace/list-1")
            res2 = self.client.get("/api/marketplace/list-2")
            res3 = self.client.get("/api/marketplace/list-3")

        self.assertEqual(res1.status_code, 200)
        self.assertEqual(res1.json()["listing"]["farmers"]["full_name"], "Ramesh Gowda")
        self.assertEqual(res1.json()["listing"]["farmers"]["phone"], "+91 9876543210")

        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res2.json()["listing"]["farmers"]["full_name"], "Suresh Kumar")
        self.assertEqual(res2.json()["listing"]["farmers"]["phone"], "+91 9123456789")

        self.assertEqual(res3.status_code, 200)
        self.assertEqual(res3.json()["listing"]["farmers"]["full_name"], "Kavitha B")
        self.assertIsNone(res3.json()["listing"]["farmers"]["phone"])

    def test_search_supports_crop_listing_village_and_district(self):
        p1, p2 = self._run_with_db()
        with p1, p2:
            by_crop = self.client.get("/api/marketplace/?search=Tomato")
            by_listing = self.client.get("/api/marketplace/?search=Basmati")
            by_village = self.client.get("/api/marketplace/?search=Madikeri")
            by_district = self.client.get("/api/marketplace/?search=Mandya")

        self.assertEqual([x["id"] for x in by_crop.json()["listings"]], ["list-1"])
        self.assertEqual([x["id"] for x in by_listing.json()["listings"]], ["list-2"])
        self.assertEqual([x["id"] for x in by_village.json()["listings"]], ["list-3"])
        self.assertEqual([x["id"] for x in by_district.json()["listings"]], ["list-1"])

    def test_filters_sorting_and_pagination_preserved(self):
        p1, p2 = self._run_with_db()
        with p1, p2:
            cat_res = self.client.get("/api/marketplace/?category=Grains")
            price_res = self.client.get("/api/marketplace/?min_price=50&max_price=200")
            sort_asc = self.client.get("/api/marketplace/?sort_by=price_low")
            sort_desc = self.client.get("/api/marketplace/?sort_by=price_high")
            page_res = self.client.get("/api/marketplace/?sort_by=price_low&page=2&page_size=2")

        self.assertEqual([x["id"] for x in cat_res.json()["listings"]], ["list-2"])
        self.assertEqual([x["id"] for x in price_res.json()["listings"]], ["list-2"])
        self.assertEqual(
            [x["id"] for x in sort_asc.json()["listings"]],
            ["list-1", "list-2", "list-3"],
        )
        self.assertEqual(
            [x["id"] for x in sort_desc.json()["listings"]],
            ["list-3", "list-2", "list-1"],
        )
        self.assertEqual(page_res.json()["total"], 3)
        self.assertEqual(page_res.json()["total_pages"], 2)
        self.assertEqual([x["id"] for x in page_res.json()["listings"]], ["list-3"])


if __name__ == "__main__":
    unittest.main()
