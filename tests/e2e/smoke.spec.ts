import { expect, test } from "@playwright/test";

test("landing shows hero and six agents", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Meet Your 6 AI Workers.");
  for (const n of ["RAKA", "LIANA", "MISEL", "BIMA", "KELLY", "DIMAS"]) await expect(page.getByRole("heading", { name: n })).toBeVisible();
});

test("protected pages redirect to login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("register → dashboard → workspace", async ({ page }) => {
  const u = `e2e${Date.now()}`;
  await page.goto("/register");
  await page.getByLabel("Nama").fill("E2E User");
  await page.getByLabel("Username").fill(u);
  await page.getByLabel("Email").fill(`${u}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByLabel("Konfirmasi password").fill("password123");
  await page.getByRole("button", { name: "Daftar" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText("Total AI Workers")).toBeVisible();
  await page.goto("/workspace");
  await expect(page.getByLabel("Pesan")).toBeVisible();
});
