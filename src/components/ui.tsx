import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { attachBanner, setDevAdListener } from '../lib/platform';

export function Decor() {
  return (
    <div className="decor" aria-hidden="true">
      <i style={{ right: -34, top: -30, width: 110, height: 110, borderRadius: 26, transform: 'rotate(18deg)' }} />
      <i className="acc" style={{ right: 58, top: 46, width: 44, height: 44, borderRadius: 11, transform: 'rotate(-12deg)' }} />
      <i style={{ left: -46, bottom: 120, width: 96, height: 96, borderRadius: 23, transform: 'rotate(-22deg)' }} />
      <i style={{ left: 40, bottom: 60, width: 34, height: 34, borderRadius: 8, transform: 'rotate(20deg)' }} />
    </div>
  );
}

export function CoinPill({ coins, onClick, label = true }: { coins: number; onClick?: () => void; label?: boolean }) {
  return (
    <button type="button" className="coin-pill" onClick={onClick} aria-label={`코인 ${coins}개${onClick ? ', 상점 열기' : ''}`}>
      <span className="coin" />
      {coins.toLocaleString('ko-KR')}
      {label && onClick ? <span style={{ fontSize: 18 }}>+</span> : null}
    </button>
  );
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export const Icon = {
  arrow: (s = 20) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} strokeWidth={2.6} aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
  ),
  chevron: (s = 22) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} strokeWidth={2.6} aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
  ),
  trophy: (s = 22) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" /></svg>
  ),
  pen: (s = 22) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
  ),
  clock: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
  ),
  backspace: (s = 22) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M9 5h11v14H9l-6-7 6-7zM12 9l6 6M18 9l-6 6" /></svg>
  ),
  play: (s = 22) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9l5 3-5 3V9z" /></svg>
  ),
  bulb: (s = 26) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></svg>
  ),
  plusBox: (s = 26) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3" /><path d="M12 9v6M9 12h6" /></svg>
  ),
  calendar: (s = 26) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><rect x="4" y="6" width="16" height="14" rx="3" /><path d="M8 3v5M16 3v5M8 14l3 3 5-6" /></svg>
  ),
  flag: (s = 26) => (
    <svg width={s} height={s} viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
  ),
};

// ── 토스트 · 확인창 ──────────────────────────────────────
interface ToastState {
  msg: string;
  bad: boolean;
  id: number;
}
interface ConfirmState {
  title: string;
  body?: string;
  ok: string;
  cancel?: string;
  resolve: (v: boolean) => void;
}
interface UiCtx {
  toast: (msg: string, bad?: boolean) => void;
  confirm: (o: Omit<ConfirmState, 'resolve'>) => Promise<boolean>;
  /** 열린 확인창이 있으면 닫고 true */
  dismissModal: () => boolean;
}
const Ui = createContext<UiCtx | null>(null);
export const useUi = () => {
  const c = useContext(Ui);
  if (!c) throw new Error('UiProvider 필요');
  return c;
};

export function UiProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [confirmState, setConfirm] = useState<ConfirmState | null>(null);
  const [devAd, setDevAd] = useState<{ kind: string; done: () => void } | null>(null);
  const timer = useRef<number>();
  const confirmRef = useRef<ConfirmState | null>(null);
  confirmRef.current = confirmState;

  const showToast = useCallback((msg: string, bad = false) => {
    window.clearTimeout(timer.current);
    setToast({ msg, bad, id: Date.now() });
    timer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);
  const confirm = useCallback((o: Omit<ConfirmState, 'resolve'>) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve })), []);
  const close = (v: boolean) => {
    confirmState?.resolve(v);
    setConfirm(null);
  };
  const dismissModal = useCallback(() => {
    if (!confirmRef.current) return false;
    confirmRef.current.resolve(false);
    setConfirm(null);
    return true;
  }, []);

  useEffect(() => {
    setDevAdListener((kind, done) => setDevAd({ kind, done }));
    return () => setDevAdListener(null);
  }, []);
  useEffect(() => {
    if (!devAd) return;
    const t = window.setTimeout(() => {
      devAd.done();
      setDevAd(null);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [devAd]);

  const value = useMemo(() => ({ toast: showToast, confirm, dismissModal }), [showToast, confirm, dismissModal]);
  return (
    <Ui.Provider value={value}>
      {children}
      {toast ? (
        <div key={toast.id} role="status" className={`toast ${toast.bad ? 'bad' : 'good'}`}>
          {toast.msg}
        </div>
      ) : null}
      {confirmState ? (
        <div className="modal-bg" onClick={() => close(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={confirmState.title} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{confirmState.title}</div>
            {confirmState.body ? <div style={{ fontSize: 15, color: '#4a5260', lineHeight: 1.5 }}>{confirmState.body}</div> : null}
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button type="button" className="btn btn-light" style={{ flex: 1 }} onClick={() => close(false)}>
                {confirmState.cancel ?? '취소'}
              </button>
              <button type="button" className="btn btn-lime" style={{ flex: 1.4 }} onClick={() => close(true)}>
                {confirmState.ok}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {devAd ? (
        <div className="modal-bg" style={{ zIndex: 60 }}>
          <div className="modal" style={{ alignItems: 'center', textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: '#4a5260' }}>개발용 화면 (토스 앱에서는 실제 광고)</div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{devAd.kind === 'rewarded' ? '보상형 광고' : '전면 광고'} 재생 중…</div>
          </div>
        </div>
      ) : null}
    </Ui.Provider>
  );
}

/** 하단 배너 광고. 광고가 없으면 아무것도 그리지 않아요. */
export function BannerAd({ theme }: { theme: 'light' | 'dark' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const destroy = attachBanner(ref.current, theme);
    return () => destroy?.();
  }, [theme]);
  return <div ref={ref} className="ad-slot" style={{ margin: '0 20px 16px' }} />;
}
