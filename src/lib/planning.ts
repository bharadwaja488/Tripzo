import { generate, type GeminiConfig } from "./gemini";
import { endpoint, Failure } from "./server";
export function health(env: GeminiConfig) {
  return Response.json(
    { ok: true, gemini: Boolean(env.GEMINI_API_KEY?.trim()) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export function planning(req: Request, action: string, env: GeminiConfig) {
  return endpoint(req, async () => {
    if (!["generate", "regenerate-day", "optimize-budget"].includes(action))
      throw new Failure(404, "Unknown action.");
    if (req.method !== "POST") throw new Failure(405, "Use POST.");
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      throw new Failure(415, "JSON required.");
    const raw = await req.text();
    if (raw.length > 150000) throw new Failure(413, "Trip too large.");
    return generate(action, JSON.parse(raw), req.signal, env);
  });
}
