/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
declare const __APP_BUILD_ID__: string;

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_ADMIN_PANEL_V2?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
