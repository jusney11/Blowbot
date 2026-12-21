/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GAM_REWARDED_AD_UNIT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
