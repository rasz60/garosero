/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_AD_BANNER_ID?: string;
  readonly VITE_AD_INTERSTITIAL_ID?: string;
  readonly VITE_AD_REWARDED_ID?: string;
}
