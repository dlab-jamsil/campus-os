import type { Plugin } from "vite";
import { loadEnv } from "vite";

/** Build-time brand values for index.html, which cannot import src/shared/config/brand.ts. */
export const DEFAULT_BRAND_NAME = "예시 학원";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

function readBrand(mode: string) {
  const env = loadEnv(mode, process.cwd(), "VITE_BRAND_");
  const value = (key: string) => env[key]?.trim() || "";
  const name = value("VITE_BRAND_NAME") || DEFAULT_BRAND_NAME;
  const campus = value("VITE_BRAND_CAMPUS_NAME");
  return { fullName: campus ? `${name} ${campus}` : name, logoUrl: value("VITE_BRAND_LOGO_URL") };
}

/** Fills %BRAND_FULL_NAME% and the favicon placeholder in index.html from VITE_BRAND_* settings. */
export function brandPlugin(): Plugin {
  let brand: ReturnType<typeof readBrand>;
  return {
    name: "campus-brand",
    configResolved(config) { brand = readBrand(config.mode); },
    transformIndexHtml(html) {
      const icon = brand.logoUrl ? `<link rel="icon" href="${escapeHtml(brand.logoUrl)}" />` : `<link rel="icon" href="data:," />`;
      return html
        .replaceAll("%BRAND_FULL_NAME%", escapeHtml(brand.fullName))
        .replace("<!-- %BRAND_ICON% -->", icon);
    },
  };
}
