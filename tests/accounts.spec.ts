import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

test("account saves survive sign-out and stay private to their owner", async ({
  page,
  request,
  baseURL,
}) => {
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
  const saving = page.waitForResponse(
    (r) => r.url().endsWith("/api/trips") && r.request().method() === "POST",
  );
  await button("Register").click();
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
  const second = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await second.auth.signUp({
    email: randomUUID() + "@example.com",
    password: randomUUID() + "Aa1!",
  });
  expect(error).toBeNull();
  if (!data.session) throw Error("Local sign-up must issue a session.");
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
