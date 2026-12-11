/**
 * Deployment brand settings. Every academy-identifying value shown in the UI comes from
 * `VITE_BRAND_*` build variables; without them the product renders a neutral example brand.
 */
const read = (value: string | undefined) => value?.trim() || "";
const stripTrailingSlash = (value: string) => value.replace(/\/+$/, "");

const name = read(import.meta.env.VITE_BRAND_NAME) || "예시 학원";
const phone = read(import.meta.env.VITE_BRAND_PHONE);

export const brand = {
  /** Full academy name, e.g. used in the document title and login panel. */
  name,
  /** Short name for compact navigation and message templates. */
  shortName: read(import.meta.env.VITE_BRAND_SHORT_NAME) || name,
  /** Campus or branch label; empty hides the line. */
  campusName: read(import.meta.env.VITE_BRAND_CAMPUS_NAME),
  /** Absolute or root-relative logo URL; empty renders a text logo. */
  logoUrl: read(import.meta.env.VITE_BRAND_LOGO_URL),
  /** Accent color override; empty keeps the product token. */
  primaryColor: read(import.meta.env.VITE_BRAND_PRIMARY_COLOR),
  /** Main phone number; empty hides the call action. */
  phone,
  phoneHref: phone ? `tel:${phone.replace(/[^0-9+]/g, "")}` : "",
  /** Address line; empty hides the line. */
  address: read(import.meta.env.VITE_BRAND_ADDRESS),
  /** Public site origin, e.g. https://example.com; empty means unknown. */
  publicOrigin: stripTrailingSlash(read(import.meta.env.VITE_BRAND_PUBLIC_ORIGIN)),
  /** KakaoTalk channel URL; empty hides the chat action. */
  kakaoUrl: read(import.meta.env.VITE_BRAND_KAKAO_URL),
  /** Base URL for academy-owned images (characters, lesson artwork); empty renders without them. */
  assetBaseUrl: stripTrailingSlash(read(import.meta.env.VITE_BRAND_ASSET_BASE_URL)),
} as const;

/** Display name with the campus label, e.g. "예시 학원 본원". */
export const brandFullName = brand.campusName ? `${brand.name} ${brand.campusName}` : brand.name;

/** Origin used in links people copy and send (login guide, parent link). */
export const brandPublicOrigin = () => brand.publicOrigin || window.location.origin;

/** Resolves an academy-owned asset path, or undefined when no asset base is configured. */
export function brandAssetUrl(path: string) {
  if (!brand.assetBaseUrl) return undefined;
  return `${brand.assetBaseUrl}/${path.replace(/^\/+/, "")}`;
}

/** Applies the configured accent color to the root tokens. */
export function applyBrandTheme(root: HTMLElement = document.documentElement) {
  if (!brand.primaryColor) return;
  root.style.setProperty("--brand", brand.primaryColor);
  root.style.setProperty("--brand-strong", `color-mix(in srgb, ${brand.primaryColor} 72%, #000)`);
  root.style.setProperty("--brand-button", `color-mix(in srgb, ${brand.primaryColor} 88%, #000)`);
  root.style.setProperty("--brand-soft", `color-mix(in srgb, ${brand.primaryColor} 7%, #fff)`);
}
