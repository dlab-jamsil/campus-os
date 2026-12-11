import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { brandPlugin } from "./build/brand-plugin";

// Cloudflare Pages and GitHub Actions expose the commit being built. Only a short public SHA is embedded.
const appBuild = (process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || "").slice(0, 12);

export default defineConfig({
  plugins: [react(), brandPlugin()],
  define: { __APP_BUILD__: JSON.stringify(appBuild) },
  build: { target: "es2022" },
  optimizeDeps: { rolldownOptions: { transform: { target: "es2022" } } },
  server: {
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:8080",
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
