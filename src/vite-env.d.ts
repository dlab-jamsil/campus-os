/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PYTHON_PRACTICE_SUMMARY?: string;
  readonly VITE_PUBLIC_CURRICULUM_CAMPUS_ID?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_BRAND_LEARNING_SITES?: string;
  readonly VITE_BRAND_NAME?: string;
  readonly VITE_BRAND_SHORT_NAME?: string;
  readonly VITE_BRAND_CAMPUS_NAME?: string;
  readonly VITE_BRAND_LOGO_URL?: string;
  readonly VITE_BRAND_PRIMARY_COLOR?: string;
  readonly VITE_BRAND_PHONE?: string;
  readonly VITE_BRAND_ADDRESS?: string;
  readonly VITE_BRAND_PUBLIC_ORIGIN?: string;
  readonly VITE_BRAND_KAKAO_URL?: string;
  readonly VITE_BRAND_ASSET_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Short commit of the deployed build, or "" when the build environment does not provide one. */
declare const __APP_BUILD__: string;
