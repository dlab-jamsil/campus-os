import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { brandPlugin } from "./build/brand-plugin";

// Cloudflare Pages and GitHub Actions expose the commit being built. Only a short public SHA is embedded.
const appBuild = (process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || "").slice(0, 12);

export default defineConfig({
  plugins: [react(), brandPlugin()],
  define: { __APP_BUILD__: JSON.stringify(appBuild) },
  build: { target: "es2022" },
  optimizeDeps: {
    // 의존성 스캔은 new Worker(new URL(...))를 따라가지 않는다. 워커 의존성을 미리 묶지 않으면
    // 개발 서버가 실행 중에 의존성을 다시 묶으며 동시에 열린 화면의 모듈 요청을 멈추거나 다시 불러온다.
    include: ["@jitl/quickjs-singlefile-browser-release-sync", "quickjs-emscripten-core"],
    rolldownOptions: { transform: { target: "es2022" } },
  },
  server: {
    // 로그인 뒤 처음 여는 화면이 요청 시점에 변환되며 수 초씩 멈추지 않도록 화면 모듈을 미리 변환한다.
    warmup: { clientFiles: ["./src/main.tsx", "./src/app/**/*.tsx", "./src/pages/**/*.tsx"] },
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:8080",
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
