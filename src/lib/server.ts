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
export async function endpoint(req: Request, run: () => Promise<unknown>) {
  try {
    const key =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0] ||
      "local";
    const now = Date.now(),
      recent = (hits.get(key) || []).filter((n) => now - n < 60000);
    if (recent.length >= 25)
      throw new Failure(429, "Too many requests. Retry in a minute.");
    if (hits.size > 5000) hits.clear();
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
