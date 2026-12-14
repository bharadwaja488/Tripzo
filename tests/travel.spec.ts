import { test, expect } from "@playwright/test";
for (const width of [1440, 390])
  test("Tripzo journey " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const metrics = { lcp: 0, cls: 0 };
      Object.assign(window, { metrics });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) metrics.lcp = e.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as (PerformanceEntry & {
          hadRecentInput: boolean;
          value: number;
        })[])
          if (!e.hadRecentInput) metrics.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const snap = async (name: string) => {
      await page.screenshot({
        path: info.outputPath(name + ".png"),
        fullPage: true,
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    };
    const click = async (name: string) =>
      page.getByText(name, { exact: true }).first().click();
    await page.goto("/");
    await page
      .locator(".hero img")
      .evaluate((img: HTMLImageElement) => img.decode());
    await snap("home");
    console.log(
      width,
      await page.evaluate(() => Reflect.get(window, "metrics")),
    );
    await page.getByLabel("Next destinations").click();
    await click("Plan My Trip");
    await click("Generate My Itinerary");
    await expect(page.locator("form:invalid")).toBeVisible();
    await click("Try an example");
    await expect(page.getByText("₹17,000 left for your stay")).toBeVisible();
    await snap("plan");
    await click("Generate My Itinerary");
    await expect(page.getByText("Amber Fort", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "₹18,920" })).toBeVisible();
    await expect(
      page.getByText("Round-trip fares", { exact: true }),
    ).toBeVisible();
    await snap("itinerary");
    await click("Day 2");
    await click("Regenerate Day");
    await expect(page.getByText("Jaigarh Fort", { exact: true })).toBeVisible();
    await click("Day 1");
    await click("Amber Fort");
    await expect(page.locator(".chosen")).toHaveAttribute(
      "href",
      /Amber%20Fort/,
    );
    await click("Optimize Budget");
    await expect(page.getByRole("status").first()).toContainText(
      "Estimated savings",
    );
    await click("Save Trip");
    await click("Continue as demo traveler");
    await expect(page.getByText(/Saved to My Trips/)).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("link", { name: "My Trips", exact: true })
      .click();
    await page.getByRole("button", { name: "Upcoming" }).click();
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.getByRole("button", { name: "Past" }).click();
    await expect(page.getByRole("article")).toHaveCount(0);
    await click("Clear filters");
    await expect(page.getByRole("article")).toHaveCount(1);
    await click("Rename");
    await page.getByLabel("Trip name").fill("Winter escape");
    await click("Save name");
    await expect(
      page.getByRole("heading", { name: "Winter escape" }),
    ).toBeVisible();
    await page.reload();
    await page
      .getByLabel("Search by starting place or destination")
      .fill("Paris");
    await expect(page.getByText(/No matching/)).toBeVisible();
    await page
      .getByLabel("Search by starting place or destination")
      .fill("Jaipur");
    await page.getByLabel("Sort by date").selectOption("-1");
    await snap("trips");
    await click("Open trip");
    await expect(
      page.getByRole("heading", { name: "Winter escape" }),
    ).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("link", { name: "My Trips", exact: true })
      .click();
    await click("Delete");
    await click("Confirm delete");
    await expect(page.getByText(/No trips saved/)).toBeVisible();
    await click("Sign out");
    await expect(page.locator(".hero")).toBeVisible();
    expect(errors).toEqual([]);
  });
