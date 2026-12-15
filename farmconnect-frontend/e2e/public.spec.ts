import { expect, test } from "@playwright/test";

test.describe("Public Pages & Marketplace Discovery (Mocked API)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/marketplace/**", async (route) => {
      const url = route.request().url();
      if (url.includes("/api/marketplace/list-1")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            listing: {
              id: "list-1",
              farmer_id: "farmer-1",
              listing_name: "Organic Roma Tomatoes",
              price: 45,
              quantity: 50,
              unit: "kg",
              location: "Maddur, Mandya",
              is_organic: true,
              description: "Freshly harvested organic Roma tomatoes.",
              image_url: null,
              availability: "available",
              approval_status: "approved",
              created_at: "2026-12-01T00:00:00Z",
              crops: {
                crop_name: "Tomato",
                category: "Vegetables",
                description: "Fresh red tomatoes",
              },
              farmers: {
                full_name: "Ramesh Gowda",
                phone: "+91 9876543210",
                village: "Maddur",
                district: "Mandya",
                address: "Plot 12, Maddur, Mandya",
              },
            },
          }),
        });
      }

      if (url.includes("/api/marketplace/list-2")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            listing: {
              id: "list-2",
              farmer_id: "farmer-2",
              listing_name: "Wildflower Honey",
              price: 320,
              quantity: 20,
              unit: "jar",
              location: "Madikeri, Kodagu",
              is_organic: true,
              description: "Raw forest honey.",
              image_url: null,
              availability: "available",
              approval_status: "approved",
              created_at: "2026-12-02T00:00:00Z",
              crops: {
                crop_name: "Honey",
                category: "Dairy & Honey",
                description: "Pure honey",
              },
              farmers: {
                full_name: "Kavitha B",
                phone: null,
                village: "Madikeri",
                district: "Kodagu",
                address: null,
              },
            },
          }),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          count: 2,
          total: 2,
          page: 1,
          page_size: 9,
          total_pages: 1,
          listings: [
            {
              id: "list-1",
              farmer_id: "farmer-1",
              listing_name: "Organic Roma Tomatoes",
              price: 45,
              quantity: 50,
              unit: "kg",
              location: "Maddur, Mandya",
              is_organic: true,
              description: "Freshly harvested organic Roma tomatoes.",
              image_url: null,
              availability: "available",
              created_at: "2026-12-01T00:00:00Z",
              crops: {
                crop_name: "Tomato",
                category: "Vegetables",
                description: "Fresh red tomatoes",
              },
              farmers: {
                full_name: "Ramesh Gowda",
                phone: "+91 9876543210",
                village: "Maddur",
                district: "Mandya",
                address: "Plot 12, Maddur, Mandya",
              },
            },
            {
              id: "list-2",
              farmer_id: "farmer-2",
              listing_name: "Wildflower Honey",
              price: 320,
              quantity: 20,
              unit: "jar",
              location: "Madikeri, Kodagu",
              is_organic: true,
              description: "Raw forest honey.",
              image_url: null,
              availability: "available",
              created_at: "2026-12-02T00:00:00Z",
              crops: {
                crop_name: "Honey",
                category: "Dairy & Honey",
                description: "Pure honey",
              },
              farmers: {
                full_name: "Kavitha B",
                phone: null,
                village: "Madikeri",
                district: "Kodagu",
                address: null,
              },
            },
          ],
        }),
      });
    });
  });

  test("homepage loads and navigates to marketplace, login, and register", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Fresh Harvests Straight From/i })
    ).toBeVisible();

    await page.getByRole("link", { name: "Browse Marketplace" }).click();
    await expect(page).toHaveURL(/\/marketplace/);
    await expect(
      page.getByRole("heading", { name: "Fresh Crop Marketplace" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Organic Roma Tomatoes" })
    ).toBeVisible();

    await page.getByRole("link", { name: "Login" }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.getByRole("heading", { name: "Welcome Back" })
    ).toBeVisible();

    await page.getByRole("banner").getByRole("link", { name: "Register" }).click();
    await expect(page).toHaveURL(/\/register/);
    await expect(
      page.getByRole("heading", { name: "Create Your Account" })
    ).toBeVisible();
  });

  test("marketplace search, category filter, and listing detail page work", async ({
    page,
  }) => {
    await page.goto("/marketplace");
    await expect(
      page.getByRole("heading", { name: "Organic Roma Tomatoes" })
    ).toBeVisible();

    const searchInput = page.getByPlaceholder(/Search crops, farmers/i);
    await searchInput.fill("Tomatoes");
    await page.getByRole("button", { name: "Vegetables" }).click();
    await expect(
      page.getByRole("heading", { name: "Organic Roma Tomatoes" })
    ).toBeVisible();

    await page
      .getByRole("link", { name: /View Crop & Farmer Info/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/marketplace\/list-1/);
    await expect(
      page.getByRole("heading", { name: "Organic Roma Tomatoes" })
    ).toBeVisible();
    await expect(page.getByText("50 kg")).toBeVisible();
    await expect(page.getByText("Ramesh Gowda").first()).toBeVisible();
    await expect(page.getByText("+91 9876543210")).toBeVisible();
    await expect(page.getByText("Plot 12, Maddur, Mandya")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Call Farmer/i })
    ).toHaveAttribute("href", "tel:+919876543210");
    await expect(page.getByRole("link", { name: /Email Farmer/i })).toHaveCount(0);

    await page.getByRole("button", { name: /Copy phone number/i }).click();
    await expect(page.getByText("Copied")).toBeVisible();

    await page.goto("/marketplace/list-2");
    await expect(page.getByText("Kavitha B").first()).toBeVisible();
    await expect(page.getByText("Not provided")).toBeVisible();
    await expect(
      page.getByText("Phone number not provided by farmer.")
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Call Farmer/i })).toHaveCount(0);
  });

  test("mobile viewport smoke test renders navigation and marketplace cleanly", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Fresh Harvests Straight From/i })
    ).toBeVisible();

    await page.getByRole("button", { name: "Toggle navigation menu" }).click();
    await page.getByRole("link", { name: "Marketplace" }).last().click();
    await expect(page).toHaveURL(/\/marketplace/);
    await expect(
      page.getByRole("heading", { name: "Organic Roma Tomatoes" })
    ).toBeVisible();
  });
});
