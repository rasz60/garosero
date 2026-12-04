import { BANK } from './bank';
import type { Dir, Entry, Lang, PlacedWord, Puzzle } from './types';

export const GRID_SIZE: Record<Lang, number> = { ko: 7, en: 9 };

export function toChars(word: string): string[] {
  return Array.from(word.replace(/\s+/g, ''));
}

interface Candidate {
  word: string;
  chars: string[];
  clue: string;
}

type Rng = () => number;

function shuffle<T>(a: T[], rng: Rng): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** 놓을 수 있으면 교차 수(0 이상), 못 놓으면 -1 */
function fit(g: (string | null)[], dirs: string[], size: number, t: string[], sr: number, sc: number, dir: Dir): number {
  const dr = dir === 'd' ? 1 : 0;
  const dc = dir === 'a' ? 1 : 0;
  const L = t.length;
  if (sr < 0 || sc < 0 || sr + dr * (L - 1) >= size || sc + dc * (L - 1) >= size) return -1;
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= size || c >= size ? null : g[r * size + c]);
  if (at(sr - dr, sc - dc) !== null || at(sr + dr * L, sc + dc * L) !== null) return -1;
  let n = 0;
  for (let i = 0; i < L; i++) {
    const r = sr + dr * i;
    const c = sc + dc * i;
    const k = r * size + c;
    if (g[k] !== null) {
      if (g[k] !== t[i] || dirs[k].includes(dir)) return -1;
      n++;
    } else if (dir === 'a' ? at(r - 1, c) !== null || at(r + 1, c) !== null : at(r, c - 1) !== null || at(r, c + 1) !== null) {
      return -1;
    }
  }
  return n;
}

interface Layout {
  g: (string | null)[];
  words: Omit<PlacedWord, 'num'>[];
  cross: number;
}

function build(list: Candidate[], size: number, target: number, rng: Rng): Layout {
  const g: (string | null)[] = new Array(size * size).fill(null);
  const dirs: string[] = new Array(size * size).fill('');
  const words: Omit<PlacedWord, 'num'>[] = [];
  let cross = 0;
  const place = (w: Candidate, sr: number, sc: number, dir: Dir) => {
    const cells: number[] = [];
    w.chars.forEach((ch, i) => {
      const k = (sr + (dir === 'd' ? i : 0)) * size + sc + (dir === 'a' ? i : 0);
      g[k] = ch;
      dirs[k] += dir;
      cells.push(k);
    });
    words.push({ word: w.word, chars: w.chars, clue: w.clue, dir, cells });
  };
  const first = list[0];
  place(first, Math.floor(size / 2), Math.floor((size - first.chars.length) / 2), 'a');
  for (let x = 1; x < list.length && words.length < target; x++) {
    const w = list[x];
    let best: { sr: number; sc: number; dir: Dir; n: number } | null = null;
    for (let k = 0; k < g.length; k++) {
      if (g[k] === null) continue;
      const r = Math.floor(k / size);
      const c = k % size;
      w.chars.forEach((ch, i) => {
        if (ch !== g[k]) return;
        (['a', 'd'] as Dir[]).forEach((dir) => {
          const sr = dir === 'a' ? r : r - i;
          const sc = dir === 'a' ? c - i : c;
          const n = fit(g, dirs, size, w.chars, sr, sc, dir);
          if (n > 0 && (!best || n > best.n || (n === best.n && rng() < 0.5))) best = { sr, sc, dir, n };
        });
      });
    }
    if (best) {
      const b = best as { sr: number; sc: number; dir: Dir; n: number };
      place(w, b.sr, b.sc, b.dir);
      cross += b.n;
    }
  }
  return { g, words, cross };
}

function finalize(lang: Lang, size: number, layout: Layout, id: string): Puzzle {
  const starts = Array.from(new Set(layout.words.map((w) => w.cells[0]))).sort((a, b) => a - b);
  const numbers: Record<number, number> = {};
  starts.forEach((k, i) => {
    numbers[k] = i + 1;
  });
  const words = layout.words.map((w) => ({ ...w, num: numbers[w.cells[0]] })).sort((a, b) => a.num - b.num || (a.dir === 'a' ? -1 : 1));
  return { id, lang, size, grid: layout.g, words, numbers };
}

/** 레벨에 따른 난이도: 사용할 사전 단계와 목표 단어 수 */
export function difficulty(level: number): { tiers: number[]; target: number } {
  const tiers = level <= 2 ? [0] : level <= 4 ? [0, 1] : level <= 6 ? [1] : [1, 2];
  const target = Math.min(4 + Math.floor((level - 1) / 2), 8);
  return { tiers, target };
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function layoutFrom(pool: Candidate[], size: number, target: number, rng: Rng, tries = 150): Layout {
  let best: (Layout & { s: number }) | null = null;
  for (let a = 0; a < tries; a++) {
    const res = build(shuffle(pool, rng), size, target, rng);
    const s = res.words.length * 100 + res.cross;
    if (!best || s > best.s) best = { ...res, s };
    if (res.words.length >= target) break;
  }
  return best!;
}

/** 레벨에 맞는 퍼즐을 사전에서 새로 생성 */
export function generatePuzzle(lang: Lang, level: number, rng: Rng = Math.random): Puzzle {
  const size = GRID_SIZE[lang];
  const { tiers, target } = difficulty(level);
  const pool: Candidate[] = tiers
    .flatMap((t) => BANK[lang][t])
    .map((s) => {
      const [word, clue] = s.split('|');
      return { word, chars: toChars(word), clue };
    })
    .filter((x) => x.chars.length >= 2 && x.chars.length <= size);
  return finalize(lang, size, layoutFrom(pool, size, target, rng), newId());
}

/** 사용자가 만든 단어 목록으로 배치. 모든 단어가 들어가지 않으면 null */
export function layoutUserPuzzle(lang: Lang, entries: Entry[], rng: Rng = Math.random): Puzzle | null {
  const size = GRID_SIZE[lang];
  const pool: Candidate[] = entries.map((e) => {
    const word = lang === 'en' ? e.word.trim().toUpperCase() : e.word.replace(/\s+/g, '');
    return { word, chars: toChars(word), clue: e.clue.trim() };
  });
  const sorted = pool.slice().sort((a, b) => b.chars.length - a.chars.length);
  for (let a = 0; a < 300; a++) {
    const list = a === 0 ? sorted : shuffle(pool, rng);
    const res = build(list, size, pool.length, rng);
    if (res.words.length === pool.length) return finalize(lang, size, res, newId());
  }
  return null;
}
