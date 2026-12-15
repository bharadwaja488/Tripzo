import { test, expect, type APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

// Use the Supabase CLI's temporary Mailpit inbox. No real email is sent.
async function emailLink(
  request: APIRequestContext,
  email: string,
  type: "signup" | "recovery",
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

test("account saves survive sign-out and stay private to their owner", async ({
  page,
  request,
  baseURL,
}) => {
  const owner = {
    email: randomUUID() + "@example.com",
    password: randomUUID() + "Aa1!",
  };
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/plan");
  await button("Try an example").click();
  await button("Demo").click();
  await button("Generate My Itinerary").click();
  await button("Save Trip").click();
  await button("Create an account").click();
  await page.getByLabel("Full name").fill("Tripzo test traveler");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByLabel("Confirm password").fill(owner.password);
  await button("Register").click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await button("Continue").click();
  await expect(page.getByRole("status")).toContainText("Open the confirmation link");

  const confirmation = await page.context().newPage();
  await confirmation.goto(await emailLink(request, owner.email, "signup"));
  await expect(confirmation.getByText("Saved to your account")).toBeVisible();
  await confirmation.close();
  await page.bringToFront();
  const saving = page.waitForResponse(
    (r) => r.url().endsWith("/api/trips") && r.request().method() === "POST",
  );
  await button("Continue").click();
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
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await button("Sign in").click();
  await expect(
    page.getByRole("heading", { name: "Jaipur weekend" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("₹18,920");
  await button("Delete").click();
  await button("Confirm delete").click();
  await expect(page.getByText(/No trips saved/)).toBeVisible();
});

test("a mobile traveler confirming elsewhere can sign in and save once", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const email = randomUUID() + "@example.com";
  const password = randomUUID() + "Aa1!";
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/plan");
  await click("Try an example");
  await click("Demo");
  await click("Generate My Itinerary");
  await click("Save Trip");
  await click("Create an account");
  await page.getByLabel("Full name").fill("Mobile traveler");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await click("Register");
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

  // Verify without bringing the callback session into the original browser.
  await request.get(await emailLink(request, email, "signup"), { maxRedirects: 0 });
  const signIn = page.getByRole("button", { name: "Sign in after confirming elsewhere" });
  expect((await signIn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await signIn.click();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await click("Sign in");
  await expect(page.getByText("Saved to My Trips.", { exact: true })).toBeVisible();
  await page.goto("/trips");
  await page.reload();
  const trip = page.getByRole("article");
  await expect(trip).toHaveCount(1);
  await expect(trip).toContainText("Ongole");
  await expect(trip).toContainText("₹18,920");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("a recovery email lets the traveler set a new password and sign in", async ({
  page,
  request,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { client, credentials } = await confirmedUser(request);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/login");
  await button("Forgot password?").click();
  await page.getByLabel("Email").fill(credentials.email);
  await button("Send reset link").click();
  await expect(page.getByRole("status")).toContainText("open the reset link");
  await page.goto(await emailLink(request, credentials.email, "recovery"));
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const password = randomUUID() + "Aa1!";
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password + "x");
  await button("Update password").click();
  await expect(page.getByRole("status")).toHaveText("The passwords do not match.");
  await page.getByLabel("Confirm password").fill(password);
  await button("Update password").click();
  await expect(page.getByText("Saved to your account")).toBeVisible();
  await button("Sign out").click();
  await expect(page).toHaveURL(baseURL + "/");
  const oldLogin = await client.auth.signInWithPassword(credentials);
  expect(oldLogin.error?.code).toBe("invalid_credentials");
  await page.goto("/login");
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await button("Sign in").click();
  await expect(page.getByText("Saved to your account")).toBeVisible();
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
  await expect(button("Create an account")).toBeVisible();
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

test("a blocked signup keeps the itinerary available for an explicit demo save", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.route("**/auth/v1/signup*", (route) =>
    route.fulfill({
      status: 403,
      json: {
        code: 403,
        error_code: "email_address_not_authorized",
        msg: "Email address not authorized",
      },
    }),
  );
  await page.goto("/plan");
  await button("Try an example").click();
  await button("Demo").click();
  await button("Generate My Itinerary").click();
  await button("Save Trip").click();
  await button("Create an account").click();
  const password = randomUUID() + "Aa1!";
  await page.getByLabel("Full name").fill("Demo traveler");
  await page.getByLabel("Email").fill("visitor@example.com");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await button("Register").click();
  await expect(page.getByRole("status")).toContainText("cannot send email");
  await expect(page.getByRole("heading", { name: "Create account" })).toBeVisible();
  await button("Continue as demo traveler").click();
  await expect(page.getByText("Saved to My Trips in this browser.")).toBeVisible();
  await page.goto("/trips");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Ongole");
  await expect(page.getByRole("article")).toContainText("₹18,920");
});

test("recovery explains email limits without switching to a demo", async ({ page }) => {
  await page.route("**/auth/v1/recover*", (route) =>
    route.fulfill({
      status: 429,
      json: {
        code: 429,
        error_code: "over_email_send_rate_limit",
        msg: "Rate limit",
      },
    }),
  );
  await page.goto("/login");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByLabel("Email").fill("visitor@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("Please wait");
  await expect(page.getByRole("button", { name: "Continue as demo traveler" })).toBeVisible();
  await page.goto("/trips");
  await expect(page.getByText("Sign in to see your trips")).toBeVisible();
});

// Simulate the external provider, using a real local Supabase session for the save.
test("Google cancellation preserves the pending trip and retry saves once", async ({ page, request }) => {
  const { client, credentials } = await confirmedUser(request);
  const { data } = await client.auth.signInWithPassword(credentials);
  expect(data.session).toBeTruthy();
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
    const suffix = ++attempts === 1 ? "?error=access_denied" : "?code=local-test";
    await route.fulfill({ status: 302, headers: { location: callback + suffix } });
  });
  await page.route(base + "token?grant_type=pkce", async route => {
    expect(route.request().postDataJSON().code_verifier).toBeTruthy();
    await route.fulfill({ json: data.session });
  });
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
