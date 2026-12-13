import { health, planning } from "../src/lib/planning";
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === "/api/health") return health(env);
    if (path.startsWith("/api/trips/"))
      return planning(req, path.slice("/api/trips/".length), env);
    if (!["GET", "HEAD"].includes(req.method))
      return new Response(null, { status: 405 });
    const file = path.endsWith("/") ? path + "index.html" : path;
    if (
      !Object.hasOwn(assets, file) &&
      Object.hasOwn(assets, file + "/index.html")
    ) {
      const url = new URL(req.url);
      url.pathname += "/";
      return Response.redirect(url.href, 308);
    }
    const asset = Object.hasOwn(assets, file) ? assets[file] : null;
    if (!asset) return new Response("Page not found", { status: 404 });
    const [type, encoded] = asset;
    return new Response(
      req.method === "HEAD"
        ? null
        : Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
      {
        headers: {
          "Content-Type": type,
          "Cache-Control": path.startsWith("/_next/static/")
            ? "private, max-age=31536000, immutable"
            : "private, no-cache",
        },
      },
    );
  },
};
