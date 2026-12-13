import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 120000,
  expect: { timeout: 30000 },
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    launchOptions: { executablePath: process.env.CHROME_BIN },
  },
  workers: 1,
});
