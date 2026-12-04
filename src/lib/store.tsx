import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Lang, Puzzle } from '../game/types';
import { ECONOMY, levelOf } from './economy';
import { storageGet, storageSet } from './platform';

const KEY = 'garosero.state.v1';

export interface ActivePlay {
  puzzle: Puzzle;
  revealed: number[];
  solved: boolean[];
  hintsUsed: number;
  elapsed: number;
}

export interface ClearSummary {
  lang: Lang;
  points: number;
  coins: number;
  hintsUsed: number;
  seconds: number;
  levelBefore: number;
  levelAfter: number;
  scoreAfter: number;
  doubled: boolean;
  userPuzzleId?: string;
}

export interface Daily {
  date: string;
  started: number;
  extraBought: number;
  hintsBought: number;
  adsWatched: number;
  solved: number;
}

export interface GameState {
  nickname: string | null;
  nickChangedAt: number | null;
  coins: number;
  hintCredits: number;
  score: Record<Lang, number>;
  daily: Daily;
  attendance: { last: string | null; streak: number };
  settings: { lang: Lang; sound: boolean };
  active: Partial<Record<Lang, ActivePlay>>;
  lastClear: ClearSummary | null;
}

export function today(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function emptyDaily(): Daily {
  return { date: today(), started: 0, extraBought: 0, hintsBought: 0, adsWatched: 0, solved: 0 };
}

export function initialState(): GameState {
  return {
    nickname: null,
    nickChangedAt: null,
    coins: 0,
    hintCredits: 0,
    score: { ko: 0, en: 0 },
    daily: emptyDaily(),
    attendance: { last: null, streak: 0 },
    settings: { lang: 'ko', sound: true },
    active: {},
    lastClear: null,
  };
}

/** 날짜가 바뀌었으면 하루 카운터를 초기화. 남은 힌트 이용권도 그날까지만. */
export function rollDay(s: GameState): GameState {
  if (s.daily.date === today()) return s;
  return { ...s, daily: emptyDaily(), hintCredits: 0 };
}

export function remainingPuzzles(s: GameState): number {
  return ECONOMY.dailyBasePuzzles + s.daily.extraBought - s.daily.started;
}

type Fail = { ok: false; reason: string };
type Ok = { ok: true };
export type Result = Ok | Fail;

interface Actions {
  setNickname(n: string, firstTime: boolean): void;
  checkIn(): Result & { coins?: number };
  buyHints(n: number): Result;
  spendHint(): Result;
  buyExtraPuzzle(): Result;
  rewardAdWatched(): Result;
  doubleLastClear(): Result;
  startPuzzle(lang: Lang, puzzle: Puzzle, countsTowardLimit: boolean): Result;
  saveActive(lang: Lang, play: ActivePlay | null): void;
  finishPuzzle(lang: Lang, summary: Omit<ClearSummary, 'levelBefore' | 'levelAfter' | 'scoreAfter' | 'doubled'>): ClearSummary;
  setSetting<K extends keyof GameState['settings']>(k: K, v: GameState['settings'][K]): void;
  addCoins(n: number): void;
}

interface Ctx {
  ready: boolean;
  state: GameState;
  actions: Actions;
}

const GameCtx = createContext<Ctx | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GameState>(initialState);
  const [ready, setReady] = useState(false);
  const ref = useRef(state);
  ref.current = state;

  useEffect(() => {
    storageGet(KEY).then((raw) => {
      if (raw) {
        try {
          const saved = JSON.parse(raw) as Partial<GameState>;
          setState(rollDay({ ...initialState(), ...saved }));
        } catch {
          /* 깨진 저장값은 무시 */
        }
      }
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (ready) void storageSet(KEY, JSON.stringify(state));
  }, [state, ready]);

  /** 동기적으로 상태를 바꾸고 결과를 돌려주는 헬퍼 */
  const apply = useCallback(<R,>(fn: (s: GameState) => { next?: GameState; result: R }): R => {
    const s = rollDay(ref.current);
    const { next, result } = fn(s);
    const out = next ?? s;
    ref.current = out;
    setState(out);
    return result;
  }, []);

  const actions = useMemo<Actions>(
    () => ({
      setNickname: (n, firstTime) =>
        apply((s) => ({
          next: { ...s, nickname: n, nickChangedAt: firstTime ? null : Date.now(), coins: s.coins + (firstTime && !s.nickname ? ECONOMY.welcomeCoins : 0) },
          result: undefined,
        })),
      checkIn: () =>
        apply<Result & { coins?: number }>((s) => {
          const t = today();
          if (s.attendance.last === t) return { result: { ok: false, reason: '오늘은 이미 출석했어요' } as Fail };
          const y = new Date();
          y.setDate(y.getDate() - 1);
          const streak = s.attendance.last === today(y) ? s.attendance.streak + 1 : 1;
          const coins = ECONOMY.attendanceCoins + (streak % ECONOMY.attendanceStreakDays === 0 ? ECONOMY.attendanceStreakBonus : 0);
          return { next: { ...s, coins: s.coins + coins, attendance: { last: t, streak } }, result: { ok: true, coins } };
        }),
      buyHints: (n) =>
        apply<Result>((s) => {
          const cost = n === ECONOMY.hintBundleSize ? ECONOMY.hintBundleCost : ECONOMY.hintCost * n;
          if (s.daily.hintsBought + n > ECONOMY.hintDailyMax) return { result: { ok: false, reason: `힌트는 하루 ${ECONOMY.hintDailyMax}번까지예요` } as Fail };
          if (s.coins < cost) return { result: { ok: false, reason: '코인이 부족해요 · 퍼즐을 풀면 코인을 받아요' } as Fail };
          return { next: { ...s, coins: s.coins - cost, hintCredits: s.hintCredits + n, daily: { ...s.daily, hintsBought: s.daily.hintsBought + n } }, result: { ok: true } };
        }),
      spendHint: () =>
        apply<Result>((s) => {
          if (s.hintCredits > 0) return { next: { ...s, hintCredits: s.hintCredits - 1 }, result: { ok: true } };
          if (s.daily.hintsBought >= ECONOMY.hintDailyMax) return { result: { ok: false, reason: `오늘 힌트 ${ECONOMY.hintDailyMax}번을 다 썼어요` } as Fail };
          if (s.coins < ECONOMY.hintCost) return { result: { ok: false, reason: `코인이 부족해요 (힌트 ${ECONOMY.hintCost})` } as Fail };
          return { next: { ...s, coins: s.coins - ECONOMY.hintCost, daily: { ...s.daily, hintsBought: s.daily.hintsBought + 1 } }, result: { ok: true } };
        }),
      buyExtraPuzzle: () =>
        apply<Result>((s) => {
          if (s.daily.extraBought >= ECONOMY.extraPuzzleDailyMax) return { result: { ok: false, reason: `추가 문제는 하루 ${ECONOMY.extraPuzzleDailyMax}개까지예요` } as Fail };
          if (s.coins < ECONOMY.extraPuzzleCost) return { result: { ok: false, reason: '코인이 부족해요 · 퍼즐을 풀면 코인을 받아요' } as Fail };
          return { next: { ...s, coins: s.coins - ECONOMY.extraPuzzleCost, daily: { ...s.daily, extraBought: s.daily.extraBought + 1 } }, result: { ok: true } };
        }),
      rewardAdWatched: () =>
        apply<Result>((s) => {
          if (s.daily.adsWatched >= ECONOMY.rewardedAdDailyMax) return { result: { ok: false, reason: '오늘 광고 보상을 모두 받았어요' } as Fail };
          return { next: { ...s, coins: s.coins + ECONOMY.rewardedAdCoins, daily: { ...s.daily, adsWatched: s.daily.adsWatched + 1 } }, result: { ok: true } };
        }),
      doubleLastClear: () =>
        apply<Result>((s) => {
          if (!s.lastClear || s.lastClear.doubled) return { result: { ok: false, reason: '이미 받았어요' } as Fail };
          if (s.daily.adsWatched >= ECONOMY.rewardedAdDailyMax) return { result: { ok: false, reason: '오늘 광고 보상을 모두 받았어요' } as Fail };
          return {
            next: { ...s, coins: s.coins + s.lastClear.coins, lastClear: { ...s.lastClear, doubled: true }, daily: { ...s.daily, adsWatched: s.daily.adsWatched + 1 } },
            result: { ok: true },
          };
        }),
      startPuzzle: (lang, puzzle, counts) =>
        apply<Result>((s) => {
          if (counts && remainingPuzzles(s) <= 0) return { result: { ok: false, reason: '오늘 풀 수 있는 문제를 다 풀었어요' } as Fail };
          const play: ActivePlay = { puzzle, revealed: [], solved: puzzle.words.map(() => false), hintsUsed: 0, elapsed: 0 };
          return {
            next: { ...s, active: { ...s.active, [lang]: play }, daily: counts ? { ...s.daily, started: s.daily.started + 1 } : s.daily },
            result: { ok: true },
          };
        }),
      saveActive: (lang, play) =>
        apply((s) => {
          const active = { ...s.active };
          if (play) active[lang] = play;
          else delete active[lang];
          return { next: { ...s, active }, result: undefined };
        }),
      finishPuzzle: (lang, sum) =>
        apply((s) => {
          const levelBefore = levelOf(s.score[lang]);
          const scoreAfter = s.score[lang] + sum.points;
          const summary: ClearSummary = { ...sum, levelBefore, levelAfter: levelOf(scoreAfter), scoreAfter, doubled: false };
          const active = { ...s.active };
          delete active[lang];
          return {
            next: { ...s, coins: s.coins + sum.coins, score: { ...s.score, [lang]: scoreAfter }, active, lastClear: summary, daily: { ...s.daily, solved: s.daily.solved + 1 } },
            result: summary,
          };
        }),
      setSetting: (k, v) => apply((s) => ({ next: { ...s, settings: { ...s.settings, [k]: v } }, result: undefined })),
      addCoins: (n) => apply((s) => ({ next: { ...s, coins: s.coins + n }, result: undefined })),
    }),
    [apply],
  );

  const value = useMemo(() => ({ ready, state: rollDay(state), actions }), [ready, state, actions]);
  return <GameCtx.Provider value={value}>{children}</GameCtx.Provider>;
}

export function useGame(): Ctx {
  const c = useContext(GameCtx);
  if (!c) throw new Error('GameProvider 밖에서 useGame을 썼어요');
  return c;
}
