import { z } from "zod";
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const maxBytes = 150_000;
const privateHeaders = { "Cache-Control": "private, no-store" };

// Count bytes as they arrive, even when the client omits Content-Length.
export async function readJson(req: Request): Promise<unknown> {
  const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") throw new Failure(415, "JSON required.");
  if (!req.body) throw new Failure(400, "Missing JSON body.");
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new Failure(413, "Trip too large.");
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

const hits = new Map<string, number[]>();
export async function endpoint(
  req: Request,
  run: () => Promise<unknown>,
  scope: "planning" | "api" = "api",
) {
  try {
    const ip =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "local";
    const key = scope + ":" + ip;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((n) => now - n < 60_000);
    if (recent.length >= (scope === "planning" ? 10 : 25)) {
      const seconds = Math.ceil((recent[0] + 60_000 - now) / 1000);
      return Response.json(
        { error: `Too many requests. Try again in ${seconds}s.` },
        { status: 429, headers: { ...privateHeaders, "Retry-After": String(seconds) } },
      );
    }
    // Keep recently active clients when the bounded map fills up.
    hits.delete(key);
    if (hits.size >= 5000) {
      const oldest = hits.keys().next().value;
      if (oldest !== undefined) hits.delete(oldest);
    }
    hits.set(key, [...recent, now]);
    if (Number(req.headers.get("content-length")) > maxBytes)
      throw new Failure(413, "Trip too large.");
    return Response.json(await run(), { headers: privateHeaders });
  } catch (e) {
    if (e instanceof Failure)
      return Response.json(
        { error: e.message },
        { status: e.status, headers: privateHeaders },
      );
    const bad = e instanceof z.ZodError || e instanceof SyntaxError;
    return Response.json(
      {
        error: bad
          ? "Invalid request. Check your inputs."
          : "Service unavailable. Please retry.",
      },
      { status: bad ? 400 : 502, headers: privateHeaders },
    );
  }
}
