import { execFileSync } from "node:child_process";
execFileSync(
  "node",
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    ...process.argv
      .slice(2)
      .filter((x) => x !== "--strictPort")
      .map((x) => (x === "--host" ? "--hostname" : x)),
  ],
  { stdio: "inherit" },
);
