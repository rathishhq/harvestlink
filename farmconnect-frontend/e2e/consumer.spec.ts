import { expect, test } from "@playwright/test";
import { seedSupabaseSession } from "./helpers/mockSession";

test.describe("Consumer Journey: Details, Cart, Checkout & Order Cancellation (Mocked API)", () => {
  test("add to cart, update quantity, checkout, and cancel order", async ({
    page,
  }) => {
    await seedSupabaseSession(page, "consumer");

    let cartItems = [
      {
        id: "ci-1",
        listing_id: "list-1",
        quantity: 2,
        added_at: "2026-12-01T00:00:00Z",
        listings: {
          id: "list-1",
          price: 45,
          quantity: 50,
          unit: "kg",
          availability: "available",
          crops: { crop_name: "Tomato", category: "Vegetables" },
          farmers: { village: "Maddur", district: "Mandya" },
        },
      },
    ];

    let orders = [
      {
        id: "ord-existing-1",
        delivery_address: "42 MG Road, Bengaluru",
        total_amount: 90,
        status: "pending",
        payment_status: "pending",
        created_at: "2026-12-02T00:00:00Z",
        order_items: [
          {
            id: "oi-1",
            listing_id: "list-1",
            crop_name: "Tomato",
            quantity: 2,
            unit: "kg",
            unit_price: 45,
            subtotal: 90,
            item_status: "pending",
          },
        ],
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
              id: "consumer-test-uid-1",
              full_name: "Ananya Sharma",
              phone: "+91 98450 11223",
              role: "consumer",
              created_at: "2026-12-01T00:00:00Z",
            },
            farmer: null,
          }),
        });
      }

      if (url.includes("/api/notifications/")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, count: 0, unread_count: 0, notifications: [] }),
        });
      }

      if (url.includes("/api/marketplace/list-1")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            listing: {
              id: "list-1",
              listing_name: "Organic Roma Tomatoes",
              price: 45,
              quantity: 50,
              unit: "kg",
              location: "Maddur, Mandya",
              is_organic: true,
              description: "Fresh tomatoes",
              image_url: null,
              availability: "available",
              approval_status: "approved",
              created_at: "2026-12-01T00:00:00Z",
              crops: { crop_name: "Tomato", category: "Vegetables", description: "" },
              farmers: { village: "Maddur", district: "Mandya" },
            },
          }),
        });
      }

      if (url.includes("/api/cart/add") && method === "POST") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, message: "Added" }),
        });
      }

      if (url.endsWith("/api/cart/") && method === "GET") {
        const total = cartItems.reduce(
          (sum, i) => sum + i.quantity * i.listings.price,
          0
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            cart_id: "cart-1",
            item_count: cartItems.length,
            total,
            items: cartItems,
          }),
        });
      }

      if (url.includes("/api/cart/items/ci-1") && method === "PUT") {
        const body = route.request().postDataJSON();
        cartItems = cartItems.map((i) =>
          i.id === "ci-1" ? { ...i, quantity: body.quantity } : i
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true }),
        });
      }

      if (url.includes("/api/orders/checkout") && method === "POST") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            order_id: "ord-existing-1",
            total_amount: 135,
          }),
        });
      }

      // PayU is ON HOLD: return 503 so checkout gracefully redirects to /orders without calling PayU
      if (url.includes("/api/payments/initiate/")) {
        return route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ detail: "PayU is currently on hold in QA." }),
        });
      }

      if (url.includes("/api/orders/my-orders")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            count: orders.length,
            orders,
          }),
        });
      }

      if (url.includes("/api/payments/my-transactions")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, count: 0, transactions: [] }),
        });
      }

      if (url.includes("/api/orders/ord-existing-1/cancel") && method === "POST") {
        orders = orders.map((o) =>
          o.id === "ord-existing-1" ? { ...o, status: "cancelled" } : o
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            message: "Order cancelled and inventory restored.",
            order_id: "ord-existing-1",
            status: "cancelled",
          }),
        });
      }

      return route.fulfill({ status: 404, body: "{}" });
    });

    // 1. Add to cart from product detail page
    await page.goto("/marketplace/list-1");
    await page.getByRole("button", { name: "Add to Cart" }).click();
    await expect(page.getByText(/Added .* to your cart/i)).toBeVisible();

    // 2. Cart quantity update & checkout
    await page.goto("/cart");
    await expect(page.getByText("₹90.00").first()).toBeVisible();
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await expect(page.getByText("₹135.00").first()).toBeVisible();

    await page
      .getByPlaceholder(/House\/Flat No\./i)
      .fill("42 MG Road, Bengaluru 560001");
    await page
      .getByRole("button", { name: /Place Order & Pay with PayU/i })
      .click();

    // 3. Redirected to /orders & cancel order
    await expect(page).toHaveURL(/\/orders/);
    await expect(page.getByText("Order #ord-exis")).toBeVisible();
    await page.getByRole("button", { name: "Cancel Order" }).click();
    await expect(
      page.getByText("Order cancelled and inventory restored.")
    ).toBeVisible();
  });
});
