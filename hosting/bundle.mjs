import { rolldown } from "rolldown";
import { readdirSync, readFileSync, mkdirSync, copyFileSync } from "node:fs";
import { extname } from "node:path";
const types = {
  ".js": "application/javascript",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".bin": "application/octet-stream",
};
const assets = {};
for (const name of readdirSync("out", { recursive: true })) {
  const mime = types[extname(name)];
  if (mime) assets["/" + name] = [mime, readFileSync("out/" + name, "base64")];
}
const bundle = await rolldown({
  input: "hosting/worker.js",
  platform: "browser",
});
await bundle.write({
  file: "dist/server/index.js",
  format: "esm",
  minify: true,
  banner: "const assets=" + JSON.stringify(assets) + ";",
});
await bundle.close();
mkdirSync("dist/.openai", { recursive: true });
copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
