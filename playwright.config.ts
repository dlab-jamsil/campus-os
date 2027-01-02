import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4173);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  retries: 0,
  // Keep the shared ARM runner responsive while Chromium and Vite run together.
  workers: process.env.CI ? 2 : undefined,
  reporter: "line",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    env: {
      VITE_PYTHON_PRACTICE_ORIGIN: "https://practice.example.test",
      VITE_BRAND_LEARNING_SITES: JSON.stringify([
        { name: "코딩 실습", host: "code.example.test", icon: "/mark.svg" },
        { name: "문제 풀이", host: "quiz.example.test" },
      ]),
    },
    command: `npm run ${process.env.PLAYWRIGHT_PREVIEW ? "preview" : "dev"} -- --port ${port} --strictPort`,
    reuseExistingServer: !process.env.CI && !process.env.PLAYWRIGHT_PORT,
    url: baseURL,
  },
});
