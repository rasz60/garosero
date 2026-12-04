/**
 * 서버 통신. VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY가 있으면 Supabase RPC,
 * 없으면 기기 안에만 저장하는 오프라인 모드로 동작해요.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Entry, Lang, Puzzle } from '../game/types';
import { storageGet, storageSet } from './platform';

export type RankKind = 'score' | 'today';
export type RankScope = 'all' | Lang;

export interface RankRow {
  rank: number;
  nickname: string;
  value: number;
  isMe: boolean;
}

export type PuzzleStatus = 'pending' | 'approved' | 'rejected';

export interface MyPuzzle {
  id: string;
  title: string;
  lang: Lang;
  status: PuzzleStatus;
  rejectReason: string | null;
  plays: number;
  wordCount: number;
  createdAt: string;
}

export interface PublicPuzzle {
  id: string;
  title: string;
  author: string;
  wordCount: number;
  plays: number;
  played: boolean;
}

export type NickResult = 'ok' | 'invalid' | 'taken' | 'cooldown' | 'error';

export interface Api {
  online: boolean;
  setNickname(userKey: string, nick: string): Promise<NickResult>;
  nicknameAvailable(userKey: string, nick: string): Promise<boolean>;
  reportClear(userKey: string, lang: Lang, points: number): Promise<void>;
  rankings(kind: RankKind, scope: RankScope, userKey: string): Promise<RankRow[]>;
  submitPuzzle(userKey: string, lang: Lang, title: string, entries: Entry[], layout: Puzzle): Promise<{ ok: true } | { ok: false; reason: string }>;
  myPuzzles(userKey: string): Promise<MyPuzzle[]>;
  listPuzzles(lang: Lang, userKey: string): Promise<PublicPuzzle[]>;
  getPuzzle(id: string): Promise<Puzzle | null>;
  recordPlay(id: string, userKey: string): Promise<void>;
  claimCreatorCoins(userKey: string): Promise<number>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

function supabaseApi(sb: SupabaseClient): Api {
  const rpc = async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw error;
    return data as T;
  };
  return {
    online: true,
    async setNickname(k, n) {
      try {
        return await rpc<NickResult>('set_nickname', { p_key: k, p_nick: n });
      } catch {
        return 'error';
      }
    },
    async nicknameAvailable(k, n) {
      try {
        return await rpc<boolean>('nickname_available', { p_key: k, p_nick: n });
      } catch {
        return true;
      }
    },
    async reportClear(k, lang, points) {
      await rpc('report_clear', { p_key: k, p_lang: lang, p_points: points }).catch(() => undefined);
    },
    async rankings(kind, scope, k) {
      const rows = await rpc<{ rank: number; nickname: string; value: number; is_me: boolean }[]>('get_rankings', { p_kind: kind, p_scope: scope, p_key: k, p_limit: 50 });
      return rows.map((r) => ({ rank: Number(r.rank), nickname: r.nickname, value: Number(r.value), isMe: r.is_me }));
    },
    async submitPuzzle(k, lang, title, entries, layout) {
      try {
        const res = await rpc<string>('submit_puzzle', { p_key: k, p_lang: lang, p_title: title, p_entries: entries, p_layout: layout });
        if (res === 'too_many') return { ok: false, reason: '검수 중인 문제가 5개 있어요. 결과가 나온 뒤 다시 내 주세요' };
        if (res === 'no_profile') return { ok: false, reason: '닉네임을 먼저 정해 주세요' };
        if (res === 'invalid') return { ok: false, reason: '단어는 3~8개여야 해요' };
        return { ok: true };
      } catch {
        return { ok: false, reason: '서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요' };
      }
    },
    async myPuzzles(k) {
      const rows = await rpc<{ id: string; title: string; lang: Lang; status: PuzzleStatus; reject_reason: string | null; plays: number; word_count: number; created_at: string }[]>('my_puzzles', { p_key: k });
      return rows.map((r) => ({ id: r.id, title: r.title, lang: r.lang, status: r.status, rejectReason: r.reject_reason, plays: r.plays, wordCount: r.word_count, createdAt: r.created_at }));
    },
    async listPuzzles(lang, k) {
      const rows = await rpc<{ id: string; title: string; author: string; word_count: number; plays: number; played: boolean }[]>('list_puzzles', { p_lang: lang, p_key: k, p_limit: 30 });
      return rows.map((r) => ({ id: r.id, title: r.title, author: r.author, wordCount: r.word_count, plays: r.plays, played: r.played }));
    },
    async getPuzzle(id) {
      const res = await rpc<{ title: string; layout: Puzzle } | null>('get_puzzle', { p_id: id });
      if (!res) return null;
      return { ...res.layout, id: `user-${id}`, userPuzzleId: id, title: res.title };
    },
    async recordPlay(id, k) {
      await rpc('record_play', { p_id: id, p_key: k }).catch(() => undefined);
    },
    async claimCreatorCoins(k) {
      try {
        return await rpc<number>('claim_creator_coins', { p_key: k });
      } catch {
        return 0;
      }
    },
  };
}

// ── 오프라인 모드: 내 기록만 기기에 저장 ─────────────────
const LOCAL = 'garosero.offline.v1';
interface LocalData {
  nickname: string | null;
  score: Record<Lang, number>;
  today: { day: string; ko: number; en: number };
  puzzles: MyPuzzle[];
}

async function loadLocal(): Promise<LocalData> {
  const raw = await storageGet(LOCAL);
  const base: LocalData = { nickname: null, score: { ko: 0, en: 0 }, today: { day: '', ko: 0, en: 0 }, puzzles: [] };
  if (!raw) return base;
  try {
    return { ...base, ...(JSON.parse(raw) as Partial<LocalData>) };
  } catch {
    return base;
  }
}
const saveLocal = (d: LocalData) => storageSet(LOCAL, JSON.stringify(d));
const dayKey = () => new Date().toISOString().slice(0, 10);

function offlineApi(): Api {
  return {
    online: false,
    async setNickname(_k, n) {
      const d = await loadLocal();
      d.nickname = n;
      await saveLocal(d);
      return 'ok';
    },
    async nicknameAvailable() {
      return true;
    },
    async reportClear(_k, lang, points) {
      const d = await loadLocal();
      d.score[lang] += points;
      if (d.today.day !== dayKey()) d.today = { day: dayKey(), ko: 0, en: 0 };
      d.today[lang] += 1;
      await saveLocal(d);
    },
    async rankings(kind, scope) {
      const d = await loadLocal();
      const today = d.today.day === dayKey() ? d.today : { ko: 0, en: 0 };
      const src = kind === 'score' ? d.score : today;
      const value = scope === 'all' ? src.ko + src.en : src[scope];
      return [{ rank: 1, nickname: d.nickname ?? '나', value, isMe: true }];
    },
    async submitPuzzle(_k, lang, title, entries) {
      const d = await loadLocal();
      d.puzzles.unshift({ id: 'local-' + Date.now(), title: title || '이름 없는 퍼즐', lang, status: 'pending', rejectReason: null, plays: 0, wordCount: entries.length, createdAt: new Date().toISOString() });
      await saveLocal(d);
      return { ok: true };
    },
    async myPuzzles() {
      return (await loadLocal()).puzzles;
    },
    async listPuzzles() {
      return [];
    },
    async getPuzzle() {
      return null;
    },
    async recordPlay() {},
    async claimCreatorCoins() {
      return 0;
    },
  };
}

export const api: Api = url && anon ? supabaseApi(createClient(url, anon, { auth: { persistSession: false } })) : offlineApi();
