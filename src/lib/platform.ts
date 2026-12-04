/**
 * 토스 앱(앱인토스) 기능 래퍼. 일반 브라우저(개발용)에서는 대체 동작을 써요.
 */
import {
  Storage,
  TossAds,
  User,
  closeView,
  generateHapticFeedback,
  graniteEvent,
  loadFullScreenAd,
  showFullScreenAd,
} from '@apps-in-toss/web-framework';

const env = import.meta.env;

/** 콘솔에서 받은 광고 그룹 ID (번들에 들어가는 공개값) */
export const AD_IDS = {
  banner: (env.VITE_AD_BANNER_ID as string | undefined) ?? '',
  interstitial: (env.VITE_AD_INTERSTITIAL_ID as string | undefined) ?? '',
  rewarded: (env.VITE_AD_REWARDED_ID as string | undefined) ?? '',
};

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** 토스 앱 안에서 실행 중인지 (브리지가 있는지) */
export const inToss: boolean = safe(() => User.getAnonymousKey.isSupported(), false);

// ── 저장소 ────────────────────────────────────────────
export async function storageGet(key: string): Promise<string | null> {
  if (inToss) {
    try {
      return await Storage.getItem(key);
    } catch {
      /* 아래로 */
    }
  }
  return safe(() => window.localStorage.getItem(key), null);
}

export async function storageSet(key: string, value: string): Promise<void> {
  if (inToss) {
    try {
      await Storage.setItem(key, value);
      return;
    } catch {
      /* 아래로 */
    }
  }
  safe(() => window.localStorage.setItem(key, value), undefined);
}

// ── 사용자 키 (로그인 없이) ────────────────────────────
const LOCAL_KEY = 'garosero.localUserKey';

/**
 * 토스 안: getAnonymousKey 해시. 브라우저: 기기마다 임의 키.
 * 출시 전 확인: 이 해시를 서버에서 검증하려면 createAnonymousKeyAuthCode → 파트너 서버 교환이 필요해요.
 */
export async function getUserKey(): Promise<string> {
  if (inToss) {
    try {
      const res = await User.getAnonymousKey();
      if (res && res.type === 'HASH') return res.hash;
    } catch {
      /* 아래로 */
    }
  }
  let k = await storageGet(LOCAL_KEY);
  if (!k) {
    k = 'local-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    await storageSet(LOCAL_KEY, k);
  }
  return k;
}

// ── 햅틱 ──────────────────────────────────────────────
export function haptic(type: 'tap' | 'success' | 'error' | 'confetti' | 'tickWeak'): void {
  if (!inToss) return;
  generateHapticFeedback({ type }).catch(() => undefined);
}

// ── 뒤로가기 / 종료 ────────────────────────────────────
export function onBack(handler: () => void): () => void {
  if (!inToss) return () => undefined;
  return safe(() => graniteEvent.addEventListener('backEvent', { onEvent: handler, onError: () => undefined }), () => undefined);
}

export function exitApp(): void {
  if (inToss) closeView().catch(() => undefined);
}

// ── 광고 ──────────────────────────────────────────────
let adsInitialized = false;
function initAds(): boolean {
  if (!inToss || !safe(() => TossAds.initialize.isSupported(), false)) return false;
  if (!adsInitialized) {
    safe(() => TossAds.initialize({}), undefined);
    adsInitialized = true;
  }
  return true;
}

/** 배너를 붙이고 정리 함수를 돌려줘요. 광고를 못 붙이면 null */
export function attachBanner(el: HTMLElement, theme: 'light' | 'dark'): (() => void) | null {
  if (!AD_IDS.banner || !initAds() || !safe(() => TossAds.attachBanner.isSupported(), false)) return null;
  const res = safe(() => TossAds.attachBanner(AD_IDS.banner, el, { theme, variant: 'card' }), null);
  return res ? () => res.destroy() : null;
}

export type AdResult = { shown: boolean; rewarded: boolean };

/** 개발용 브라우저에서 광고 대신 띄울 가짜 화면 (App이 구독) */
type DevAdListener = (kind: 'interstitial' | 'rewarded', done: () => void) => void;
let devAdListener: DevAdListener | null = null;
export function setDevAdListener(l: DevAdListener | null): void {
  devAdListener = l;
}

export function adAvailable(kind: 'interstitial' | 'rewarded'): boolean {
  if (!inToss) return true; // 브라우저에서는 가짜 광고
  return !!AD_IDS[kind] && safe(() => loadFullScreenAd.isSupported() && showFullScreenAd.isSupported(), false);
}

/** 전면/보상형 광고를 불러와 보여줘요. 보상형은 끝까지 보면 rewarded=true */
export function showAd(kind: 'interstitial' | 'rewarded'): Promise<AdResult> {
  if (!inToss) {
    return new Promise((resolve) => {
      if (!devAdListener) return resolve({ shown: false, rewarded: false });
      devAdListener(kind, () => resolve({ shown: true, rewarded: kind === 'rewarded' }));
    });
  }
  const adGroupId = AD_IDS[kind];
  if (!adAvailable(kind)) return Promise.resolve({ shown: false, rewarded: false });
  return new Promise((resolve) => {
    let rewarded = false;
    let shown = false;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve({ shown, rewarded });
    };
    const timeout = window.setTimeout(finish, 15000);
    const unload = loadFullScreenAd({
      options: { adGroupId },
      onEvent: (e) => {
        if (e.type !== 'loaded') return;
        window.clearTimeout(timeout);
        showFullScreenAd({
          options: { adGroupId },
          onEvent: (s) => {
            if (s.type === 'show' || s.type === 'impression') shown = true;
            if (s.type === 'userEarnedReward') rewarded = true;
            if (s.type === 'dismissed' || s.type === 'failedToShow') finish();
          },
          onError: finish,
        });
      },
      onError: () => {
        window.clearTimeout(timeout);
        finish();
      },
    });
    void unload;
  });
}
