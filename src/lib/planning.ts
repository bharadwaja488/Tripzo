import { generate, type GeminiConfig } from "./gemini";
import { endpoint, Failure, readJson } from "./server";
export function health(env: GeminiConfig) {
  return Response.json(
    { ok: true, gemini: Boolean(env.GEMINI_API_KEY?.trim()) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export function planning(req: Request, action: string, env: GeminiConfig) {
  return endpoint(
    req,
    async () => {
      if (!["generate", "regenerate-day", "optimize-budget"].includes(action))
        throw new Failure(404, "Unknown action.");
      if (req.method !== "POST") throw new Failure(405, "Use POST.");
      return generate(action, await readJson(req), req.signal, env);
    },
    "planning",
  );
}
