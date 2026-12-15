import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

// Use the Supabase CLI's temporary Mailpit inbox. No real email is sent.
async function emailLink(
  request: APIRequestContext,
  email: string,
  type: "signup",
) {
  const inbox = "http://127.0.0.1:54324/api/v1";
  let link = "";
  await expect.poll(async () => {
    const { messages } = await (await request.get(inbox + "/messages")).json();
    for (const mail of messages) {
      if (mail.To[0]?.Address !== email) continue;
      const response = await request.get(inbox + "/message/" + mail.ID);
      const html: string = (await response.json()).HTML;
      const href = html.match(/href="([^"]+)"/i)?.[1];
      if (!href) continue;
      const url = new URL(href.replaceAll("&amp;", "&"));
      if (
        url.origin === "http://127.0.0.1:54321" &&
        url.pathname === "/auth/v1/verify" &&
        url.searchParams.get("type") === type
      ) {
        link = url.href;
        return true;
      }
    }
    return false;
  }, { message: "Waiting for local " + type + " mail" }).toBe(true);
  return link;
}

test.beforeEach(({ baseURL }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  test.skip(!url || !key, "Start a local Supabase instance for this test.");
  if (
    url !== "http://127.0.0.1:54321" ||
    baseURL !== "http://127.0.0.1:3000" ||
    !key
  ) {
    throw Error("Run the account test against the local test stack only.");
  }
});

async function confirmedUser(request: APIRequestContext) {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const credentials = {
    email: randomUUID() + "@example.com",
    password: randomUUID() + "Aa1!",
  };
  const signup = await client.auth.signUp(credentials);
  expect(signup.error).toBeNull();
  const link = await emailLink(request, credentials.email, "signup");
  await request.get(link, { maxRedirects: 0 });
  return { client, credentials };
}

// Email is only used to seed isolated local users. The browser uses Google OAuth.
async function mockGoogle(page: Page, request: APIRequestContext, cancelFirst = false) {
  const { client, credentials } = await confirmedUser(request);
  const base = "http://127.0.0.1:54321/auth/v1/";
  await page.route(base + "settings", route =>
    route.fulfill({ json: { external: { google: true } } }));
  let attempts = 0;
  await page.route(base + "authorize**", async route => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("provider")).toBe("google");
    expect(query.get("code_challenge")).toBeTruthy();
    const callback = query.get("redirect_to");
    expect(callback).toBe("http://127.0.0.1:3000/login/google");
    const suffix = cancelFirst && ++attempts === 1 ? "?error=access_denied" : "?code=local-test";
    await route.fulfill({ status: 302, headers: { location: callback + suffix } });
  });
  await page.route(base + "token?grant_type=pkce", async route => {
    expect(route.request().postDataJSON().code_verifier).toBeTruthy();
    const { data } = await client.auth.signInWithPassword(credentials);
    expect(data.session).toBeTruthy();
    await route.fulfill({ json: data.session });
  });
}

test("account saves survive sign-out and stay private to their owner", async ({
  page,
  request,
  baseURL,
}) => {
  await mockGoogle(page, request);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/plan");
  await button("Try an example").click();
  await button("Demo").click();
  await button("Generate My Itinerary").click();
  await button("Save Trip").click();
  const saving = page.waitForResponse(
    (r) => r.url().endsWith("/api/trips") && r.request().method() === "POST",
  );
  await button("Continue with Google").click();
  const saved = await saving;
  expect(saved.status()).toBe(200);
  const [{ id }] = await saved.json();
  expect(id).toBeTruthy();
  await expect(
    page.getByText("Saved to My Trips.", { exact: true }),
  ).toBeVisible();
  await page.goto("/trips");
  await button("Rename").click();
  await page.getByLabel("Trip name").fill("Jaipur weekend");
  await button("Save name").click();
  await expect(
    page.getByRole("heading", { name: "Jaipur weekend" }),
  ).toBeVisible();
  await button("Sign out").click();
  await expect(page).toHaveURL(baseURL + "/");

  // Check both layers independently. API filters alone could hide a broken SQL policy.
  const path = "/api/trips/" + id;
  expect((await request.get(path)).status()).toBe(401);
  const { client: second, credentials } = await confirmedUser(request);
  const { data, error } = await second.auth.signInWithPassword(credentials);
  expect(error).toBeNull();
  if (!data.session) throw Error("Local sign-in must issue a session.");
  const headers = { Authorization: "Bearer " + data.session.access_token };
  expect((await request.get(path, { headers })).status()).toBe(404);
  expect(
    (
      await request.patch(path, { headers, data: { title: "Other account" } })
    ).status(),
  ).toBe(404);
  expect((await request.delete(path, { headers })).status()).toBe(404);

  const profiles = await second.from("profiles").select("id");
  expect(profiles.error).toBeNull();
  expect(profiles.data).toEqual([{ id: data.session.user.id }]);
  for (const result of [
    await second.from("trips").select("id").eq("id", id),
    await second
      .from("trips")
      .update({ title: "Other account" })
      .eq("id", id)
      .select("id"),
    await second.from("trips").delete().eq("id", id).select("id"),
  ]) {
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  }

  await page.goto("/login");
  await button("Continue with Google").click();
  await expect(
    page.getByRole("heading", { name: "Jaipur weekend" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("₹18,920");
  await button("Delete").click();
  await button("Confirm delete").click();
  await expect(page.getByText(/No trips saved/)).toBeVisible();
});

test("demo saves stay on this device with account sign-in enabled", async ({
  page,
  baseURL,
}) => {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/trips") writes.push(r.method());
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/plan");
  await button("Try an example").click();
  await button("Demo").click();
  await button("Generate My Itinerary").click();
  await button("Save Trip").click();
  await expect(button("Continue with Google")).toBeVisible();
  await button("Continue as demo traveler").click();
  await expect(page.getByText("Saved to My Trips in this browser.")).toBeVisible();
  await page.goto("/trips");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByText(/Demo profile/)).toBeVisible();
  await button("Sign out").click();
  await expect(page).toHaveURL(baseURL + "/");
  await page.goto("/trips");
  await expect(page.getByText("Sign in to see your trips")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("login offers only Google and demo when Google is available", async ({ page }) => {
  await page.route("**/auth/v1/settings", route =>
    route.fulfill({ json: { external: { google: true } } }));
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  await expect(page.locator("main button")).toHaveCount(2);
  await expect(page.locator("main input, main form")).toHaveCount(0);
  const google = page.getByRole("button", { name: "Continue with Google" });
  await expect(google).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(google).toHaveCSS("color", "rgb(31, 41, 55)");
  for (const width of [320, 390, 798, 1440]) {
    await page.setViewportSize({ width, height: width === 798 ? 732 : 800 });
    if (width === 798) {
      const toggle = page.getByRole("button", { name: "Toggle menu" });
      await toggle.click();
      await expect(page.getByRole("navigation")).toBeVisible();
      await toggle.click();
      await expect(page.getByRole("navigation")).toBeHidden();
    }
    const buttons = await page.locator("main button").evaluateAll(nodes =>
      nodes.map(node => node.getBoundingClientRect().toJSON()));
    expect(buttons[0].width).toBe(buttons[1].width);
    for (const box of buttons) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("unconfigured Google leaves demo available", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText(/Google sign-in is unavailable/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Continue as demo traveler" })).toBeEnabled();
});

test("Google cancellation preserves the pending trip and retry saves once", async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockGoogle(page, request, true);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await page.goto("/plan");
  await click("Try an example");
  await click("Demo");
  await click("Generate My Itinerary");
  await click("Save Trip");
  await click("Continue with Google");
  await expect(page.getByText(/Google sign-in was cancelled/)).toBeVisible();
  await click("Continue with Google");
  await expect(page.getByText("Saved to My Trips.", { exact: true })).toBeVisible();
  await page.goto("/trips");
  await page.reload();
  await expect(page.getByRole("button", { name: "Rename", exact: true })).toHaveCount(1);
});

