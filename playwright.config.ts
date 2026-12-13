import { defineConfig } from "@playwright/test";
export default defineConfig({ testDir: "./e2e", timeout: 60000, use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100" }, webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run start -- -p 3100", url: "http://localhost:3100", reuseExistingServer: true, timeout: 120000 } });
