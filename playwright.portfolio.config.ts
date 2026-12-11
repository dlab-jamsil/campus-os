import { defineConfig } from "@playwright/test";
export default defineConfig({ testDir: "./tests/e2e", testMatch: "portfolio.spec.ts", workers: 1, reporter: "line", use: { baseURL: "http://127.0.0.1:4176", trace: "retain-on-failure" }, webServer: { command: "npm run dev -- --port 4176", url: "http://127.0.0.1:4176", reuseExistingServer: false } });
