import { expect, test } from "@playwright/test";
import { seedSupabaseSession } from "./helpers/mockSession";

test.describe("Admin Moderation & Notifications (Mocked API)", () => {
  test("admin approves listing, inspects users/orders, and consumer cannot access admin", async ({
    page,
  }) => {
    await seedSupabaseSession(page, "admin");

    let pendingListings = [
      {
        id: "list-pending-1",
        listing_name: "Pending Alphonso Mangoes",
        price: 120,
        quantity: 25,
        unit: "kg",
        location: "Ramanagara",
        is_organic: true,
        description: "Sweet mangoes",
        image_url: null,
        availability: "available",
        approval_status: "pending",
        created_at: "2026-12-01T00:00:00Z",
        crops: { crop_name: "Mango", category: "Fruits", description: "" },
        farmers: { village: "Channapatna", district: "Ramanagara" },
      },
    ];

    let notifications = [
      {
        id: "notif-1",
        user_id: "admin-test-uid-1",
        event_type: "listing_submitted",
        title: "New listing awaiting review",
        message: "Pending Alphonso Mangoes was submitted.",
        is_read: false,
        created_at: "2026-12-01T00:00:00Z",
      },
    ];

    await page.route("**/api/**", async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (url.includes("/api/auth/profile")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            profile: {
              id: "admin-test-uid-1",
              full_name: "Admin Coordinator",
              phone: "+91 90000 00001",
              role: "admin",
              created_at: "2026-12-01T00:00:00Z",
            },
            farmer: null,
          }),
        });
      }

      if (url.includes("/api/admin/listings?status=pending")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: pendingListings.length,
            listings: pendingListings,
          }),
        });
      }

      if (url.includes("/api/admin/listings?status=approved") || url.includes("/api/admin/listings?status=rejected")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, count: 0, listings: [] }),
        });
      }

      if (url.includes("/api/admin/listings/list-pending-1/approve") && method === "PATCH") {
        pendingListings = [];
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            message: "Approved",
            listing: { id: "list-pending-1", approval_status: "approved" },
          }),
        });
      }

      if (url.includes("/api/admin/overview")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            overview: {
              listings: { pending: 1, approved: 0, rejected: 0, total: 1 },
              users: { total: 2, farmers: 1, consumers: 0, admins: 1 },
              orders: { total: 1, paid: 1, pending: 0, cancelled: 0 },
            },
          }),
        });
      }

      if (url.includes("/api/admin/users")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: 1,
            users: [
              {
                id: "farmer-1",
                full_name: "Ramesh Gowda",
                phone: "+91 98450 11223",
                role: "farmer",
                created_at: "2026-12-01T00:00:00Z",
                farmer: { id: "f-1", user_id: "farmer-1", village: "Maddur", district: "Mandya", address: null },
              },
            ],
          }),
        });
      }

      if (url.includes("/api/admin/orders")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, count: 0, orders: [] }),
        });
      }

      if (url.includes("/api/notifications/read-all") && method === "PATCH") {
        notifications = notifications.map((n) => ({ ...n, is_read: true }));
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, message: "Marked all read" }),
        });
      }

      if (url.includes("/api/notifications/")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: notifications.length,
            unread_count: notifications.filter((n) => !n.is_read).length,
            notifications,
          }),
        });
      }

      return route.fulfill({ status: 404, body: "{}" });
    });

    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Admin Dashboard" })
    ).toBeVisible();
    await expect(page.getByText("Pending Alphonso Mangoes")).toBeVisible();

    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(
      page.getByText(/approved and published to Marketplace/i)
    ).toBeVisible();

    await page.getByRole("button", { name: /Users/i }).click();
    await expect(page.getByText("Ramesh Gowda")).toBeVisible();

    // Notifications page
    await page.goto("/notifications");
    await expect(page.getByText("New listing awaiting review")).toBeVisible();
    await page.getByRole("button", { name: "Mark All Read" }).click();
    await expect(page.getByText("0 unread alerts")).toBeVisible();
  });

  test("consumer cannot access admin dashboard", async ({ page }) => {
    await seedSupabaseSession(page, "consumer");
    await page.route("**/api/auth/profile", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          profile: {
            id: "consumer-test-uid-1",
            full_name: "Ananya Sharma",
            phone: "+91 98450 11223",
            role: "consumer",
            created_at: "2026-12-01T00:00:00Z",
          },
          farmer: null,
        }),
      })
    );
    await page.route("**/api/notifications/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, count: 0, unread_count: 0, notifications: [] }),
      })
    );

    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Admin Authorization Required" })
    ).toBeVisible();
  });
});
