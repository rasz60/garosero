import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Loader } from './components/Loader';
import { UiProvider, useUi } from './components/ui';
import type { Lang } from './game/types';
import { exitApp, getUserKey, onBack } from './lib/platform';
import { GameProvider, useGame } from './lib/store';
import Start from './screens/Start';
import Nickname from './screens/Nickname';
import Home from './screens/Home';
import Play from './screens/Play';
import Clear from './screens/Clear';
import Ranking from './screens/Ranking';
import Shop from './screens/Shop';
import Create from './screens/Create';
import Settings from './screens/Settings';

export type Route =
  | { name: 'start' }
  | { name: 'nickname' }
  | { name: 'home' }
  | { name: 'play'; lang: Lang; userPuzzleId?: string }
  | { name: 'clear' }
  | { name: 'ranking' }
  | { name: 'shop' }
  | { name: 'create' }
  | { name: 'settings' };

interface Nav {
  route: Route;
  push: (r: Route) => void;
  replace: (r: Route) => void;
  /** 홈까지 비우고 이동 */
  reset: (r: Route) => void;
  back: () => void;
  userKey: string;
}
const NavCtx = createContext<Nav | null>(null);
export const useNav = () => {
  const c = useContext(NavCtx);
  if (!c) throw new Error('NavCtx 필요');
  return c;
};

/** 화면별 뒤로가기 가로채기 (true를 돌려주면 처리됨) */
type BackInterceptor = () => boolean;
const interceptors: BackInterceptor[] = [];
export function useBackInterceptor(fn: BackInterceptor) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const f = () => ref.current();
    interceptors.push(f);
    return () => {
      const i = interceptors.indexOf(f);
      if (i >= 0) interceptors.splice(i, 1);
    };
  }, []);
}

function Router() {
  const { ready, state } = useGame();
  const ui = useUi();
  const [stack, setStack] = useState<Route[] | null>(null);
  const [userKey, setUserKey] = useState('');
  const stackRef = useRef<Route[] | null>(null);
  stackRef.current = stack;

  useEffect(() => {
    getUserKey().then(setUserKey);
  }, []);
  useEffect(() => {
    if (ready && !stack) setStack([state.nickname ? { name: 'home' } : { name: 'start' }]);
  }, [ready, stack, state.nickname]);

  const back = useCallback(() => {
    if (ui.dismissModal()) return;
    for (let i = interceptors.length - 1; i >= 0; i--) if (interceptors[i]()) return;
    const s = stackRef.current ?? [];
    if (s.length > 1) {
      setStack(s.slice(0, -1));
      return;
    }
    void ui.confirm({ title: '가로세로를 종료할까요?', ok: '종료', cancel: '계속하기' }).then((yes) => {
      if (yes) exitApp();
    });
  }, [ui]);

  useEffect(() => onBack(back), [back]);

  const nav = useMemo<Nav | null>(
    () =>
      stack
        ? {
            route: stack[stack.length - 1],
            push: (r) => setStack((s) => [...(s ?? []), r]),
            replace: (r) => setStack((s) => [...(s ?? []).slice(0, -1), r]),
            reset: (r) => setStack(r.name === 'home' ? [r] : [{ name: 'home' }, r]),
            back,
            userKey,
          }
        : null,
    [stack, back, userKey],
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [nav?.route]);

  // 화면이 바뀔 때마다 로딩을 최소 0.5초 보여 줘요 (그리기 전에 켜서 깜빡임 없이)
  const [loading, setLoading] = useState<'on' | 'out' | 'off'>('on');
  const route = nav?.route;
  useLayoutEffect(() => {
    if (!route) return;
    setLoading('on');
    const t1 = window.setTimeout(() => setLoading('out'), 500);
    const t2 = window.setTimeout(() => setLoading('off'), 680);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [route]);

  if (!nav || !userKey) return <Loader leaving={false} />;
  const r = nav.route;
  return (
    <NavCtx.Provider value={nav}>
      {loading !== 'off' ? <Loader leaving={loading === 'out'} /> : null}
      {r.name === 'start' && <Start />}
      {r.name === 'nickname' && <Nickname />}
      {r.name === 'home' && <Home />}
      {r.name === 'play' && <Play key={`${r.lang}-${r.userPuzzleId ?? ''}`} lang={r.lang} userPuzzleId={r.userPuzzleId} />}
      {r.name === 'clear' && <Clear />}
      {r.name === 'ranking' && <Ranking />}
      {r.name === 'shop' && <Shop />}
      {r.name === 'create' && <Create />}
      {r.name === 'settings' && <Settings />}
    </NavCtx.Provider>
  );
}

export default function App() {
  return (
    <GameProvider>
      <UiProvider>
        <Router />
      </UiProvider>
    </GameProvider>
  );
}
