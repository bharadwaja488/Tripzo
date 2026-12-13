import { z } from "zod";
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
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
    if (Number(req.headers.get("content-length")) > 150000)
      throw new Failure(413, "Trip too large.");
    return Response.json(await run(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    if (e instanceof Failure)
      return Response.json({ error: e.message }, { status: e.status });
    const bad = e instanceof z.ZodError || e instanceof SyntaxError;
    return Response.json(
      {
        error: bad
          ? "Invalid request. Check your inputs."
          : "Service unavailable. Please retry.",
      },
      { status: bad ? 400 : 502 },
    );
  }
}
