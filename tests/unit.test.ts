import { test, expect, vi } from "vitest";
import {
  preferences,
  validate,
  total,
  tripSchema,
  groupFare,
  tripDates,
  tripTotal,
  destinationBudget,
} from "../src/lib/travel";
import { cities, demo, economize, sample } from "../src/lib/demo";
import { generate } from "../src/lib/gemini";
import { database } from "../src/lib/database";
import { endpoint, readJson } from "../src/lib/server";
const p = preferences.parse({
  destination: "Jaipur",
  date: "2030-01-02",
  days: 3,
  budget: 12000,
  currency: "INR",
  people: 2,
  group: "Couple",
  pace: "Balanced",
  interests: ["Culture"],
});
test("all demo durations and destinations", () => {
  for (const destination of cities)
    for (let days = 1; days <= 7; days++)
      tripSchema.parse(demo({ ...p, destination, days }));
});
test("reject invalid inputs", () => {
  for (const bad of [
    { destination: "" },
    { people: 0 },
    { days: 8 },
    { budget: -1 },
    { interests: [] },
  ])
    expect(preferences.safeParse({ ...p, ...bad }).success).toBe(false);
});
test("budget categories and optimization", () => {
  const { days } = demo({ ...p, budget: 20000 }).plan;
  expect(total(days)).toBe(15920);
  expect(total(days.map(economize))).toBeLessThan(total(days));
});
test("demo chooses lower-cost options when the group estimate exceeds the budget", () => {
  const standard = demo({ ...p, budget: 15920 });
  const cheaper = demo(p);
  expect(standard.optimized).toBe(false);
  expect(cheaper.optimized).toBe(true);
  expect(cheaper.plan.days).toEqual(standard.plan.days.map(economize));
  expect(total(demo({ ...p, budget: 1 }).plan.days)).toBeGreaterThan(1);
});
test("invalid AI response", () => {
  const a = demo(p).plan;
  expect(() => validate(p, { ...a, currency: "USD" })).toThrow();
  expect(() => validate(p, { ...a, days: [] })).toThrow();
});
test("protected route", async () => {
  const req = new Request("http://localhost/api/trips");
  expect((await endpoint(req, () => database(req))).status).toBe(401);
});
test("Gemini response, selective regeneration and quota", async () => {
  vi.stubEnv("GEMINI_API_KEY", "mock");
  const trip = demo(p),
    replacement = sample(p, 1, 2);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(replacement) }] } },
        ],
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", fetch);
  try {
    const signal = new AbortController().signal;
    const out = await generate("regenerate-day", { trip, index: 1 }, signal);
    const sent = JSON.parse(fetch.mock.calls[0][1].body);
    const payload = JSON.parse(sent.contents[0].parts[0].text);
    expect(payload.avoid).toHaveLength(9);
    expect(payload).not.toHaveProperty("trip");
    expect(sent.generationConfig.responseJsonSchema.properties).toHaveProperty(
      "stops",
    );
    expect(
      sent.generationConfig.responseJsonSchema.properties,
    ).not.toHaveProperty("Accommodation");
    expect(out.plan.days[0]).toEqual(trip.plan.days[0]);
    expect(out.plan.days[1]).toEqual({
      ...replacement,
      Accommodation: trip.plan.days[1].Accommodation,
    });
    expect(out.plan.days[2]).toEqual(trip.plan.days[2]);
    await expect(generate("generate", { p }, signal)).rejects.toMatchObject({
      status: 429,
    });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test("demo storage survives logout, rejects guest reads and supports changes", async () => {
  const { saved, logout } = await import("../src/lib/client");
  const storage: Record<string, unknown> = {
    preview: "yes",
    removeItem(key: string) {
      delete storage[key];
    },
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", storage);
  try {
    const [first] = await saved("POST", "", demo(p));
    await logout();
    await expect(saved()).rejects.toThrow();
    storage.preview = "yes";
    expect((await saved())[0].id).toBe(first.id);
    expect((await saved("PATCH", first.id, "Winter"))[0].plan.title).toBe(
      "Winter",
    );
    expect(await saved("DELETE", first.id)).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
test("API fails closed without provider keys", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  try {
    const request = new Request("http://localhost/api/trips/generate");
    const result = await endpoint(request, () =>
      generate("generate", { p }, request.signal),
    );
    expect(result.status).toBe(503);
  } finally {
    vi.unstubAllEnvs();
  }
});
import {
  guides,
  canonical,
  indexDirectory,
  suggestions,
  resolvePlace,
} from "../src/lib/india";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
test("India guides and flexible fallback", () => {
  expect(new Set(Object.values(guides).map((g) => g.state)).size).toBe(36);
  for (const destination of [
    ...Object.keys(guides),
    "My village, Telangana",
    "అరకు",
  ])
    tripSchema.parse(demo({ ...p, destination, days: 7 }));
  expect(canonical("vIZag")).toBe("Visakhapatnam");
  expect(
    demo({ ...p, destination: "Hyderabad" }).plan.days[0].stops[0].name,
  ).toBe("Charminar");
});
test("PIN and state search using bundled records", () => {
  const rows = gunzipSync(readFileSync("public/india.bin"))
    .toString()
    .trim()
    .split("\n");
  const lookup = indexDirectory(rows);
  expect(rows.length).toBeGreaterThan(160000);
  const byName = lookup("ongole", false);
  const byPin = lookup("523001", true);
  expect(byName.length).toBeLessThan(rows.length / 10);
  expect(byPin.length).toBeLessThan(rows.length / 10);
  console.log("Directory candidates", rows.length, byName.length, byPin.length);
  expect(suggestions("500001", "Telangana", lookup).length).toBeGreaterThan(0);
  expect(suggestions("500001", "Kerala", lookup)).toHaveLength(0);
  expect(suggestions("tirup", "Andhra Pradesh", lookup)[0].name).toBe("Tirupati");
});

test("independent searches from Ongole to Bangalore and smaller towns", () => {
  const rows = gunzipSync(readFileSync("public/india.bin"))
    .toString()
    .trim()
    .split("\n");
  const lookup = indexDirectory(rows);
  const start = suggestions("Ongole", "Andhra Pradesh", lookup)[0];
  expect(start.value).toContain("Ongole, Prakasam, Andhra Pradesh 523001");
  expect(resolvePlace(start.value, "Andhra Pradesh")).toBe(start.value);
  expect(suggestions("523001", "", lookup).some((o) => o.name === "Ongole")).toBe(
    true,
  );
  expect(suggestions("Bangalore", "", lookup)[0]).toMatchObject({
    name: "Bengaluru",
    region: "Karnataka",
  });
  expect(resolvePlace("Bangalore, Karnataka", "")).toBe("Bengaluru");
  expect(resolvePlace("Bangalore", "Andhra Pradesh")).toBe("");
  expect(suggestions("Chirala", "Andhra Pradesh", lookup)[0].value).toContain(
    "Bapatla",
  );
  expect(suggestions("Chirala, Jammu", "", lookup)[0].value).toContain("Doda");
  expect(suggestions("a", "Andhra Pradesh", lookup, 50)).toHaveLength(50);
  expect(resolvePlace("My village", "Andhra Pradesh")).toBe(
    "My village, Andhra Pradesh",
  );
  expect(resolvePlace("523001", "Andhra Pradesh")).toBe("");
  const trip = demo({ ...p, origin: start.value, destination: "Bengaluru" });
  expect(tripSchema.parse(trip).p.origin).toBe(start.value);
  expect(tripSchema.parse(demo(p)).p.origin).toBeUndefined();
});

test("exact towns outrank a full page of prefix matches", () => {
  const lookup = indexDirectory([
    "Ongole East|Prakasam|1|523001",
    "Ongole West|Prakasam|1|523002",
    "Ongole|Prakasam|1|523001",
  ]);
  const result = suggestions("oNgOlE", "", lookup, 2);
  expect(result.map((o) => o.name)).toEqual(["Ongole", "Ongole East"]);
  expect(suggestions("52", "", lookup)).toHaveLength(3);
  expect(suggestions("523002", "", lookup)[0].name).toBe("Ongole West");
});

import { health, planning } from "../src/lib/planning";
const env = { GEMINI_API_KEY: "test-only" };
function post(action: string, body: unknown) {
  return planning(
    new Request("https://example.org/api/trips/" + action, {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "192.0.2.1" },
      body: JSON.stringify(body),
    }),
    action,
    env,
  );
}
function answer(plan: unknown) {
  return Response.json({
    candidates: [{ content: { parts: [{ text: JSON.stringify(plan) }] } }],
  });
}
test("JSON size is counted in UTF-8 bytes with no declared length", async () => {
  const body = JSON.stringify({ origin: "ఒ".repeat(50000) });
  const req = new Request("https://example.org/api/trips/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  expect(req.headers.has("content-length")).toBe(false);
  const result = await planning(req, "generate", env);
  expect(result.status).toBe(413);
  expect(result.headers.get("cache-control")).toBe("private, no-store");
});

test("JSON accepts the byte limit and decodes a split Telugu character", async () => {
  const text = "ఒ" + "a".repeat(149995);
  const bytes = new TextEncoder().encode(JSON.stringify(text));
  expect(bytes.byteLength).toBe(150000);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, 2));
      controller.enqueue(bytes.slice(2));
      controller.close();
    },
  });
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: stream,
    duplex: "half",
  };
  const req = new Request("https://example.org/api/trips", init);
  expect((await readJson(req)) === text).toBe(true);
});

test("trip APIs reject malformed JSON and unsupported content types", async () => {
  for (const [type, status] of [
    ["application/json", 400],
    ["text/plain", 415],
  ] as const) {
    const req = new Request("https://example.org/api/trips/generate", {
      method: "POST",
      headers: { "Content-Type": type },
      body: "{",
    });
    const response = await planning(req, "generate", env);
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
});

test("planning limits share one window, preserve saves and expire on time", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
  const request = (ip: string, action = "generate") =>
    new Request("https://example.org/api/trips/" + action, {
      method: "POST",
      headers: { "x-real-ip": ip, "content-type": "application/json" },
      body: "{",
    });
  const ip = "192.0.2.10";
  try {
    for (let i = 0; i < 10; i++)
      expect((await planning(request(ip), "generate", env)).status).toBe(400);
    now.mockReturnValue(101_500);
    const blocked = await planning(request(ip, "regenerate-day"), "regenerate-day", env);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("59");
    expect(blocked.headers.get("Cache-Control")).toBe("private, no-store");
    const save = new Request("https://example.org/api/trips", {
      method: "POST",
      headers: { "x-real-ip": ip },
    });
    expect((await endpoint(save, async () => "saved")).status).toBe(200);
    expect((await planning(request("192.0.2.11"), "generate", env)).status).toBe(400);
    now.mockReturnValue(160_000);
    expect((await planning(request(ip), "generate", env)).status).toBe(400);
  } finally {
    now.mockRestore();
  }
});

test("a full rate-limit map keeps recently used clients throttled", async () => {
  const run = vi.fn(async () => true);
  const call = (ip: string) => endpoint(
    new Request("https://example.org/api/trips", { headers: { "x-real-ip": ip } }),
    run,
  );
  const ip = "192.0.2.20";
  for (let i = 0; i < 5000; i++) await call("2001:db8::" + i.toString(16));
  for (let i = 0; i < 25; i++) await call(ip);
  await call("192.0.2.21");
  await call("192.0.2.22");
  run.mockClear();
  expect((await call(ip)).status).toBe(429);
  expect(run).not.toHaveBeenCalled();
});

test("health exposes configuration status only", async () => {
  expect(await health(env).json()).toEqual({ ok: true, gemini: true });
  expect(await health({}).json()).toEqual({ ok: true, gemini: false });
});
test("gateway generates, deduplicates and optimizes with structured JSON", async () => {
  const input = { ...p, origin: "Ongole, Andhra Pradesh" };
  const original = demo(input).plan;
  const mock = vi
    .fn()
    .mockResolvedValueOnce(answer(original))
    .mockResolvedValueOnce(
      answer({ ...original, days: original.days.map(economize) }),
    );
  vi.stubGlobal("fetch", mock);
  try {
    const [a, b] = await Promise.all([
      post("generate", { p: input }),
      post("generate", { p: input }),
    ]);
    expect(mock).toHaveBeenCalledTimes(1);
    const trip = await a.json();
    expect(await b.json()).toEqual(trip);
    expect(trip.demo).toBe(false);
    const [url, opts] = mock.mock.calls[0];
    expect(url).toContain("generativelanguage.googleapis.com");
    expect(url).not.toContain(env.GEMINI_API_KEY);
    expect(opts.headers["x-goog-api-key"]).toBe(env.GEMINI_API_KEY);
    const sent = JSON.parse(opts.body);
    expect(sent.generationConfig.responseJsonSchema.properties.days.type).toBe(
      "array",
    );
    expect(JSON.parse(sent.contents[0].parts[0].text)).toEqual(input);
    const cheaper = await (await post("optimize-budget", { trip })).json();
    expect(total(cheaper.plan.days)).toBeLessThan(total(original.days));
  } finally {
    vi.unstubAllGlobals();
  }
});
test("bad input and invalid provider output never return sample data", async () => {
  const mock = vi.fn().mockImplementation(async () => answer({ days: [] }));
  vi.stubGlobal("fetch", mock);
  try {
    expect((await post("generate", { p: { ...p, days: 40 } })).status).toBe(
      400,
    );
    expect(mock).not.toHaveBeenCalled();
    expect((await post("generate", { p })).status).toBe(502);
    expect(mock).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
test("timeout keeps previous plan intact", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError")),
  );
  try {
    expect((await post("optimize-budget", { trip: demo(p) })).status).toBe(504);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("round-trip fares are counted once per traveler, independent of duration", () => {
  const input = { ...p, budget: 20000, farePerPerson: 1500 };
  const trip = demo(input);
  expect(groupFare(input)).toBe(3000);
  expect(destinationBudget(input)).toBe(17000);
  expect(tripTotal(trip)).toBe(18920);
  expect(tripTotal(tripSchema.parse(JSON.parse(JSON.stringify(trip))))).toBe(
    18920,
  );
  expect(groupFare({ ...input, days: 7, people: 4 })).toBe(6000);
  expect(tripTotal(demo(p))).toBe(total(demo(p).plan.days));
});
test("fares change demo choices and must leave room for the stay", () => {
  const base = { ...p, budget: 15920 };
  expect(demo(base).optimized).toBe(false);
  expect(demo({ ...base, farePerPerson: 1000 }).optimized).toBe(true);
  for (const farePerPerson of [-1, 0.5, 7960, 8000]) {
    expect(preferences.safeParse({ ...base, farePerPerson }).success).toBe(
      false,
    );
  }
  expect(preferences.safeParse({ ...base, farePerPerson: 0 }).success).toBe(
    true,
  );
});
test("Gemini receives the destination allowance and optimization preserves the fare", async () => {
  const input = { ...p, budget: 20000, farePerPerson: 1500 };
  const original = demo(input).plan;
  const cheaper = { ...original, days: original.days.map(economize) };
  const mock = vi
    .fn()
    .mockResolvedValueOnce(answer(original))
    .mockResolvedValueOnce(answer(original))
    .mockResolvedValueOnce(answer(cheaper));
  vi.stubGlobal("fetch", mock);
  try {
    const trip = await (await post("generate", { p: input })).json();
    expect(
      JSON.parse(mock.mock.calls[0][1].body).systemInstruction.parts[0].text,
    ).toContain("17000 INR");
    const result = await (await post("optimize-budget", { trip })).json();
    expect(result.optimized).toBe(true);
    expect(tripTotal(result)).toBe(total(cheaper.days) + 3000);
    expect(tripTotal(trip) - tripTotal(result)).toBe(
      total(original.days) - total(cheaper.days),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

test("history includes both travel days across month and year boundaries", () => {
  const trip = { date: "2029-12-31", days: 2 };
  expect(tripDates(trip, "2029-12-30").status).toBe("Upcoming");
  expect(tripDates(trip, trip.date)).toEqual({
    last: "2030-01-01",
    status: "Ongoing",
  });
  expect(tripDates(trip, "2030-01-01").status).toBe("Ongoing");
  expect(tripDates(trip, "2030-01-02").status).toBe("Past");
  expect(tripDates({ date: "2028-02-29", days: 1 }, "2028-02-29")).toEqual({
    last: "2028-02-29",
    status: "Ongoing",
  });
});

test("demo edits return the targeted trip and stale saves fail", async () => {
  const { saved } = await import("../src/lib/client");
  vi.stubGlobal("localStorage", { preview: "yes" });
  try {
    const [first] = await saved("POST", "", demo(p));
    const [second] = await saved("POST", "", demo(p));
    const edited = { ...first, optimized: true };
    expect(await saved("PATCH", first.id, edited)).toEqual([edited]);
    expect(await saved("GET", second.id)).toEqual([second]);
    await saved("DELETE", first.id);
    await expect(saved("PATCH", first.id, edited)).rejects.toThrow(
      "Trip not found",
    );
    expect(await saved()).toEqual([second]);
  } finally {
    vi.unstubAllGlobals();
  }
});

const ownerId = "82126374-433d-44b8-a77f-b0224f059219";
const tripId = "f4563321-2b86-405d-b9e6-b1ca554b0e36";
function mockSupabase() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://tripzo.example");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-public-key");
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ id: ownerId }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
function tripRequest(method: string, body?: unknown) {
  return new Request("https://tripzo.example/api/trips", {
    method,
    headers: {
      authorization: "Bearer test-session",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

test("cloud insert uses verified owner and exact returned ID without a second list query", async () => {
  const fetch = mockSupabase().mockResolvedValueOnce(
    Response.json([{ id: tripId }]),
  );
  try {
    const trip = demo({ ...p, farePerPerson: 500 });
    const req = tripRequest("POST", {
      ...trip,
      user_id: "untrusted",
      estimated_total: 0,
    });
    expect(await database(req)).toEqual([{ ...trip, id: tripId }]);
    expect(fetch).toHaveBeenCalledTimes(2);
    const [, init] = fetch.mock.calls[1];
    expect(JSON.parse(init.body)).toMatchObject({
      user_id: ownerId,
      estimated_total: tripTotal(trip),
    });
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer test-session",
    );
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test.each(["GET", "PATCH", "DELETE"])(
  "cloud %s scopes trip queries to the signed-in owner",
  async (method) => {
    const fetch = mockSupabase().mockResolvedValueOnce(Response.json([]));
    try {
      const req = tripRequest(
        method,
        method === "PATCH" ? { title: "My trip" } : undefined,
      );
      await expect(database(req, tripId)).rejects.toMatchObject({
        status: 404,
      });
      const params = new URL(fetch.mock.calls[1][0]).searchParams;
      expect(params.get("user_id")).toBe("eq." + ownerId);
      expect(params.get("id")).toBe("eq." + tripId);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  },
);

test("Gemini corrects duplicate stop names across days, including Indian scripts", async () => {
  const original = demo(p).plan;
  const invalid = structuredClone(original);
  invalid.days[0].stops[0].name = "आमेर किला";
  invalid.days[2].stops[1].name = "आमेर-किला!";
  const mock = vi
    .fn()
    .mockResolvedValueOnce(answer(invalid))
    .mockResolvedValueOnce(answer(original));
  vi.stubGlobal("fetch", mock);
  try {
    const trip = await generate(
      "generate",
      { p },
      new AbortController().signal,
      env,
    );
    expect(trip.plan).toEqual(original);
    expect(mock).toHaveBeenCalledTimes(2);
    expect(
      JSON.parse(mock.mock.calls[1][1].body).systemInstruction.parts[0].text,
    ).toContain("Use distinct named stops");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("optimization cannot report savings by dropping a hotel night", async () => {
  const trip = demo(p);
  const bad = structuredClone(trip.plan);
  bad.days[0].Accommodation = 0;
  const mock = vi.fn().mockImplementation(async () => answer(bad));
  vi.stubGlobal("fetch", mock);
  try {
    await expect(
      generate("optimize-budget", { trip }, new AbortController().signal, env),
    ).rejects.toMatchObject({ status: 422 });
    expect(mock).toHaveBeenCalledTimes(2);
    expect(trip).toEqual(demo(p));
  } finally {
    vi.unstubAllGlobals();
  }
});

test("day trips reject a departure-night charge, without breaking legacy saves", async () => {
  const one = demo({ ...p, days: 1 });
  const billed = structuredClone(one);
  billed.plan.days[0].Accommodation = 2500;
  expect(tripSchema.safeParse(billed).success).toBe(true);
  const mock = vi
    .fn()
    .mockResolvedValueOnce(answer(billed.plan))
    .mockResolvedValueOnce(answer(one.plan));
  vi.stubGlobal("fetch", mock);
  try {
    const result = await generate(
      "generate",
      { p: one.p },
      new AbortController().signal,
      env,
    );
    expect(result.plan.days[0].Accommodation).toBe(0);
    expect(mock).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("regeneration rejects a reshuffle and a duplicate from an unchanged day", async () => {
  const trip = demo(p);
  const day = structuredClone(trip.plan.days[1]);
  const reversed = day.stops.map((s) => s.name.toUpperCase()).reverse();
  day.stops.forEach((s, i) => (s.name = reversed[i]));
  const other = sample(p, 1, 2);
  other.stops[1].name = "AMBER-FORT";
  const mock = vi
    .fn()
    .mockResolvedValueOnce(answer(day))
    .mockResolvedValueOnce(answer(other));
  vi.stubGlobal("fetch", mock);
  try {
    await expect(
      generate(
        "regenerate-day",
        { trip, index: 1 },
        new AbortController().signal,
        env,
      ),
    ).rejects.toMatchObject({ status: 422 });
    expect(mock).toHaveBeenCalledTimes(2);
    expect(trip).toEqual(demo(p));
  } finally {
    vi.unstubAllGlobals();
  }
});

test("a stalled day edit retries once under the shared deadline", async () => {
  const first = new AbortController(),
    overall = new AbortController();
  const timer = vi
    .spyOn(AbortSignal, "timeout")
    .mockImplementation((ms) => (ms === 18000 ? first.signal : overall.signal));
  const trip = demo(p);
  const mock = vi
    .fn()
    .mockImplementationOnce(async (_url, { signal }) => {
      first.abort(new DOMException("stalled", "TimeoutError"));
      signal.throwIfAborted();
    })
    .mockResolvedValueOnce(answer(sample(p, 2, 1)));
  vi.stubGlobal("fetch", mock);
  try {
    const result = await generate(
      "regenerate-day",
      { trip, index: 2 },
      new AbortController().signal,
      env,
    );
    expect(mock).toHaveBeenCalledTimes(2);
    expect(result.plan.days[2].stops[0].name).toBe("Jaigarh Fort");
    expect(result.plan.days[2].Accommodation).toBe(0);
    expect(result.plan.days.slice(0, 2)).toEqual(trip.plan.days.slice(0, 2));
  } finally {
    timer.mockRestore();
    vi.unstubAllGlobals();
  }
});
