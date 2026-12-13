import { renameSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
const hosted =
  existsSync(".openai/hosting.json") && process.env.FULL_STACK !== "1";
if (hosted) renameSync("src/app/api", "src/api");
try {
  execFileSync(
    "node",
    ["node_modules/next/dist/bin/next", "build", "--webpack"],
    { stdio: "inherit", env: { ...process.env, EXPORT_UI: hosted ? "1" : "" } },
  );
} finally {
  if (hosted) renameSync("src/api", "src/app/api");
}
if (hosted) await import("./hosting/bundle.mjs");
