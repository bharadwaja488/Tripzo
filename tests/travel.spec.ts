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
    await expect(
      page.locator(".columns").getByText("Amber Fort", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "₹18,920" })).toBeVisible();
    await expect(
      page.locator(".columns").getByText("Round-trip fares", { exact: true }),
    ).toBeVisible();
    await snap("itinerary");
    await click("Day 2");
    await click("Regenerate Day");
    await expect(
      page.locator(".columns").getByText("Jaigarh Fort", { exact: true }),
    ).toBeVisible();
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
    const sheet = page.getByRole("article", { name: "Printable itinerary" });
    await expect(sheet).toBeHidden();
    await page.evaluate(() => {
      window.print = () => {
        document.body.dataset.printed = "yes";
      };
    });
    await click("Print / Save PDF");
    await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
    const estimate = await page.locator("aside h2").innerText();
    await page.emulateMedia({ media: "print" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { level: 2 })).toHaveCount(3);
    await expect(sheet).toContainText("Ongole, Andhra Pradesh → Jaipur");
    await expect(sheet.locator(".sheet-summary dd").first()).toHaveText(
      estimate,
    );
    await expect(sheet.locator(".sheet-costs")).toContainText("₹3,000");
    await expect(
      sheet.getByRole("link", { name: "Jaigarh Fort" }),
    ).toHaveAttribute("href", /Jaigarh%20Fort/);
    await expect(
      page.locator("header, footer, .columns").filter({ visible: true }),
    ).toHaveCount(0);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    await page.emulateMedia({ media: "screen" });
    await expect(sheet).toBeHidden();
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

test("print all seven days across New Year without a travel fare", async ({
  page,
}) => {
  const year = new Date().getFullYear() + 1;
  await page.goto("/plan");
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.getByLabel("Start date").fill(year + "-12-30");
  await page.getByRole("combobox", { name: "Days" }).selectOption("7");
  await page.getByLabel(/Round-trip fare per person/).fill("");
  await page.getByRole("button", { name: "Generate My Itinerary" }).click();
  await expect(page.getByRole("button", { name: "Day 7" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const sheet = page.getByRole("article", { name: "Printable itinerary" });
  const headings = sheet.getByRole("heading", { level: 2 });
  await expect(headings).toHaveCount(7);
  await expect(headings.first()).toContainText("30 Dec " + year);
  await expect(headings.last()).toContainText("5 Jan " + (year + 1));
  await expect(sheet.getByRole("link")).toHaveCount(28);
  await expect(sheet).toContainText(
    "Travel to and from the destination is excluded.",
  );
  await expect(sheet).toContainText("Over budget");
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
});

test("tablet planner keeps the menu and mode preview usable", async ({ page }) => {
  await page.setViewportSize({ width: 794, height: 732 });
  await page.route("**/api/health", (route) =>
    route.fulfill({ json: { ok: true, gemini: true } }),
  );
  await page.goto("/plan");
  const preview = page.getByLabel("Trip preview");
  await expect(
    preview.getByRole("heading", { name: "AI planning" }),
  ).toBeVisible();
  const toggle = page.getByRole("button", { name: "Toggle menu" });
  await toggle.click();
  await expect(page.getByRole("navigation")).toBeVisible();
  await toggle.click();
  await expect(page.getByRole("navigation")).toBeHidden();
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  await expect(
    preview.getByRole("heading", { name: "Demo planner" }),
  ).toBeVisible();
  await expect(preview.getByRole("heading", { name: "Jaipur" })).toBeVisible();
  await expect(page.getByLabel("Group budget")).toHaveValue("20000");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(794);
});

test("a Gemini failure offers an explicit demo with the original preferences", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  let attempts = 0;
  await page.route("**/api/health", (route) =>
    route.fulfill({ json: { ok: true, gemini: true } }),
  );
  await page.route("**/api/trips/generate", (route) => {
    attempts++;
    return route.fulfill({
      status: 503,
      json: { error: "Gemini is busy. Try again in a moment." },
    });
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/plan");
  await button("Try an example").click();
  await button("Gemini AI").click();
  await page.getByLabel(/Round-trip fare per person/).fill("1700");
  await button("Generate My Itinerary").click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Gemini is busy",
  );
  await expect(button("Gemini AI")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel(/Round-trip fare per person/)).toHaveValue(
    "1700",
  );
  await button("Generate a demo itinerary").click();
  await expect(
    page.getByText(/Demo itinerary.*Jaipur/).filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Directions from Ongole/ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "₹19,320" })).toBeVisible();
  expect(attempts).toBe(1);
});

test("mobile traveler can choose Ongole by PIN and Bangalore by alias", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/plan");
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.getByRole("button", { name: "Demo", exact: true }).click();
  const combo = (name: string) =>
    page.getByRole("combobox", { name, exact: true });
  await combo("Starting from state or union territory").selectOption(
    "Andhra Pradesh",
  );
  const origin = combo("Starting from");
  await origin.fill("523001");
  await page
    .getByRole("option", { name: /^Ongole.*Prakasam.*523001/ })
    .first()
    .click();
  await expect(origin).toHaveValue("Ongole, Prakasam, Andhra Pradesh 523001");
  await combo("Destination state or union territory").selectOption("Karnataka");
  const destination = combo("Destination");
  await destination.fill("Bangalore");
  await expect(
    page.getByRole("option", { name: /Bengaluru.*Karnataka/ }).first(),
  ).toBeVisible();
  await destination.press("ArrowDown");
  await destination.press("Enter");
  await expect(destination).toHaveValue("Bengaluru");
  await expect(origin).toHaveValue("Ongole, Prakasam, Andhra Pradesh 523001");
  await page.getByRole("button", { name: "Generate My Itinerary" }).click();
  await expect(
    page.getByRole("link", {
      name: /Directions from Ongole, Prakasam, Andhra Pradesh 523001 to Bengaluru/,
    }),
  ).toBeVisible();
});

test.describe("Small phone planner", () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

  test("keeps the selected route and budget readable and editable by touch", async ({
    page,
  }) => {
    await page.goto("/plan");
    await page.getByRole("button", { name: "Try an example" }).tap();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const origin = page.getByRole("combobox", {
      name: "Starting from",
      exact: true,
    });
    const filter = page.getByLabel("Starting from state or union territory");
    const clear = page.getByRole("button", { name: "Clear origin" });
    for (const control of [filter, clear]) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }

    const region = "Dadra and Nagar Haveli and Daman and Diu";
    await filter.selectOption(region);
    const regionName = page.locator(".area-filter span").first();
    await expect(regionName).toHaveText(region);
    expect(await regionName.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await filter.selectOption("Andhra Pradesh");
    await origin.fill("523001");
    await page
      .getByRole("option", { name: /^Ongole.*Prakasam.*523001/ })
      .first()
      .tap();
    const place = page.locator(".place-value").first();
    await expect(place).toContainText("Ongole");
    await expect(place.locator("small")).toHaveText(
      "Prakasam, Andhra Pradesh 523001",
    );
    const budget = page.getByLabel("Group budget");
    await budget.fill("100000000");
    expect(await budget.evaluate((el) => el.clientWidth)).toBeGreaterThanOrEqual(
      130,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await origin.tap();
    await expect(origin).toHaveAttribute("aria-expanded", "true");
    await clear.tap();
    await expect(origin).toHaveValue("");
    await expect(origin).toBeFocused();
    await expect(
      page.getByRole("combobox", { name: "Destination", exact: true }),
    ).toHaveValue("Jaipur");
  });
});
