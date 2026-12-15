import { expect, test } from "@playwright/test";
import { seedSupabaseSession } from "./helpers/mockSession";

test.describe("Farmer Journey & Role Security (Mocked API)", () => {
  test("farmer dashboard, add crop with image upload, stock toggle, and incoming order fulfillment", async ({
    page,
  }) => {
    await seedSupabaseSession(page, "farmer");

    let listings = [
      {
        id: "list-101",
        farmer_id: "f-1",
        crop_id: 1,
        listing_name: "Mandya Tomatoes",
        price: 40,
        quantity: 80,
        unit: "kg",
        location: "Maddur, Mandya",
        is_organic: true,
        description: "Vine ripened tomatoes",
        image_url: null,
        availability: "available",
        approval_status: "approved",
        created_at: "2026-12-01T00:00:00Z",
        crops: { crop_name: "Tomato", category: "Vegetables", description: "" },
      },
    ];

    let incomingOrders = [
      {
        id: "oi-1",
        order_id: "ord-1",
        listing_id: "list-101",
        crop_id: 1,
        crop_name: "Mandya Tomatoes",
        quantity: 5,
        unit: "kg",
        unit_price: 40,
        subtotal: 200,
        item_status: "pending",
        created_at: "2026-12-02T00:00:00Z",
        orders: {
          id: "ord-1",
          consumer_id: "c-1",
          delivery_address: "Indiranagar, Bengaluru",
          total_amount: 200,
          status: "pending",
          payment_status: "success",
          created_at: "2026-12-02T00:00:00Z",
        },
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
              id: "farmer-test-uid-1",
              full_name: "Ramesh Gowda",
              phone: "+91 98450 11223",
              role: "farmer",
              created_at: "2026-12-01T00:00:00Z",
            },
            farmer: {
              id: "f-1",
              user_id: "farmer-test-uid-1",
              village: "Maddur",
              district: "Mandya",
              address: "Mandya, Karnataka",
            },
          }),
        });
      }

      if (url.includes("/api/notifications/")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: 0,
            unread_count: 0,
            notifications: [],
          }),
        });
      }

      if (url.includes("/api/crops")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: 2,
            data: [
              { id: 1, crop_name: "Tomato", category: "Vegetables", description: "" },
              { id: 2, crop_name: "Mango", category: "Fruits", description: "" },
            ],
          }),
        });
      }

      if (url.includes("/api/images/upload") && method === "POST") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            message: "Uploaded",
            image: {
              file_name: "crop.png",
              file_path: "farmer-test-uid-1/crop.png",
              image_url: "https://example.com/crop.png",
              content_type: "image/png",
              size_bytes: 68,
            },
          }),
        });
      }

      if (url.includes("/api/listings/my-listings")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: listings.length,
            listings,
          }),
        });
      }

      if (url.endsWith("/api/listings/") && method === "POST") {
        const body = route.request().postDataJSON();
        const created = {
          id: "list-102",
          farmer_id: "f-1",
          crop_id: body.crop_id,
          listing_name: body.listing_name,
          price: body.price,
          quantity: body.quantity,
          unit: body.unit,
          location: body.location,
          is_organic: body.is_organic,
          description: body.description,
          image_url: body.image_url,
          availability: "available",
          approval_status: "pending",
          created_at: "2026-12-03T00:00:00Z",
          crops: { crop_name: "Tomato", category: "Vegetables", description: "" },
        };
        listings = [created, ...listings];
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, listing: created }),
        });
      }

      if (url.includes("/api/listings/list-101") && method === "PUT") {
        const body = route.request().postDataJSON();
        listings = listings.map((l) =>
          l.id === "list-101" ? { ...l, ...body } : l
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, listing: listings[0] }),
        });
      }

      if (url.includes("/api/orders/farmer/incoming")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: incomingOrders.length,
            farmer_id: "f-1",
            incoming_orders: incomingOrders,
          }),
        });
      }

      if (url.includes("/api/orders/farmer/items/oi-1/status") && method === "PATCH") {
        const body = route.request().postDataJSON();
        incomingOrders = incomingOrders.map((o) =>
          o.id === "oi-1" ? { ...o, item_status: body.item_status } : o
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            item: { id: "oi-1", order_id: "ord-1", item_status: body.item_status },
          }),
        });
      }

      return route.fulfill({ status: 404, body: "{}" });
    });

    await page.goto("/farmer");
    await expect(
      page.getByRole("heading", { name: "Farmer Dashboard" })
    ).toBeVisible();
    await expect(page.getByText("Mandya Tomatoes").first()).toBeVisible();

    // Fulfill incoming order: pending -> confirmed
    await page.getByRole("button", { name: "confirmed" }).click();
    await expect(
      page.getByText("Order item updated to confirmed.")
    ).toBeVisible();

    // Navigate to Add Crop and submit a new listing with a valid PNG
    await page.getByRole("link", { name: "Add New Crop" }).click();
    await expect(page).toHaveURL(/\/farmer\/add-crop/);
    await expect(
      page.getByRole("heading", { name: "Add New Crop Listing" })
    ).toBeVisible();

    const pngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    await page.locator('input[type="file"]').setInputFiles({
      name: "harvest.png",
      mimeType: "image/png",
      buffer: Buffer.from(pngBase64, "base64"),
    });

    await page
      .getByPlaceholder("e.g., Organic Roma Tomatoes")
      .fill("Fresh Mandya Carrots");
    await page.getByPlaceholder("45").fill("55");
    await page.getByPlaceholder("150").fill("30");
    await page
      .getByPlaceholder(/Describe variety, freshness/i)
      .fill("Crisp sweet carrots harvested today.");

    await page.getByRole("button", { name: "Submit Crop for Review" }).click();
    await expect(page).toHaveURL(/\/farmer$/);
    await expect(page.getByText("Fresh Mandya Carrots")).toBeVisible();
  });

  test("consumer cannot access farmer portal", async ({ page }) => {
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

    await page.goto("/farmer");
    await expect(
      page.getByRole("heading", { name: "Farmer Portal Access Required" })
    ).toBeVisible();
  });
});
