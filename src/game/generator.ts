import { BANK } from './bank';
import type { Dir, Lang, PlacedWord, Puzzle } from './types';

export const GRID_SIZE: Record<Lang, number> = { ko: 7, en: 7 };
/** 한 퍼즐의 최소 단어 수 */
export const MIN_WORDS = 8;

export function toChars(word: string): string[] {
  return Array.from(word.replace(/\s+/g, ''));
}

interface Candidate {
  word: string;
  chars: string[];
  clue: string;
  /** 이번 레벨의 주 난이도 단어면 true (배치할 때 우선) */
  main?: boolean;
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
export function fit(g: (string | null)[], dirs: string[], size: number, t: string[], sr: number, sc: number, dir: Dir): number {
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

/** 가로·세로 줄 중 글자가 하나라도 있는 줄 수 (최대 size*2) */
function coverage(g: (string | null)[], size: number): number {
  let n = 0;
  for (let i = 0; i < size; i++) {
    let row = false;
    let col = false;
    for (let j = 0; j < size; j++) {
      if (g[i * size + j] !== null) row = true;
      if (g[j * size + i] !== null) col = true;
    }
    n += (row ? 1 : 0) + (col ? 1 : 0);
  }
  return n;
}

function build(list: Candidate[], size: number, max: number, rng: Rng): Layout {
  const g: (string | null)[] = new Array(size * size).fill(null);
  const dirs: string[] = new Array(size * size).fill('');
  const words: Omit<PlacedWord, 'num'>[] = [];
  const rowUsed = new Array(size).fill(false);
  const colUsed = new Array(size).fill(false);
  let cross = 0;
  const place = (w: Candidate, sr: number, sc: number, dir: Dir) => {
    const cells: number[] = [];
    w.chars.forEach((ch, i) => {
      const r = sr + (dir === 'd' ? i : 0);
      const c = sc + (dir === 'a' ? i : 0);
      const k = r * size + c;
      g[k] = ch;
      dirs[k] += dir;
      rowUsed[r] = true;
      colUsed[c] = true;
      cells.push(k);
    });
    words.push({ word: w.word, chars: w.chars, clue: w.clue, dir, cells });
  };
  // 첫 단어는 격자 아무 곳에나 (가장자리 쪽도 쓰도록)
  const first = list[0];
  const d0: Dir = rng() < 0.5 ? 'a' : 'd';
  const along = Math.floor(rng() * (size - first.chars.length + 1));
  const across = Math.floor(rng() * size);
  place(first, d0 === 'a' ? across : along, d0 === 'a' ? along : across, d0);

  const left = list.slice(1);
  let placed = true;
  while (placed && words.length < max) {
    placed = false;
    type Pick = { w: number; sr: number; sc: number; dir: Dir; n: number; s: number };
    let best = null as Pick | null;
    for (let x = 0; x < left.length; x++) {
      const w = left[x];
      for (let k = 0; k < g.length; k++) {
        if (g[k] === null) continue;
        const r = Math.floor(k / size);
        const c = k % size;
        for (let i = 0; i < w.chars.length; i++) {
          if (w.chars[i] !== g[k]) continue;
          for (const dir of ['a', 'd'] as Dir[]) {
            if (dirs[k].includes(dir)) continue;
            const sr = dir === 'a' ? r : r - i;
            const sc = dir === 'a' ? c - i : c;
            const n = fit(g, dirs, size, w.chars, sr, sc, dir);
            if (n <= 0) continue;
            // 교차가 많고, 아직 안 쓴 줄을 채우는 자리를 선호
            let fresh = 0;
            for (let j = 0; j < w.chars.length; j++) {
              const rr = sr + (dir === 'd' ? j : 0);
              const cc = sc + (dir === 'a' ? j : 0);
              if (!rowUsed[rr]) fresh++;
              if (!colUsed[cc]) fresh++;
            }
            const s = n * 4 + fresh * 3 + w.chars.length * 1.5 + (w.main ? 6 : 0) + rng() * 3;
            if (!best || s > best.s) best = { w: x, sr, sc, dir, n, s };
          }
        }
      }
      // 후보가 많으면 일부만 훑어도 충분해요
      if (best && x > 60) break;
    }
    if (best) {
      place(left[best.w], best.sr, best.sc, best.dir);
      cross += best.n;
      left.splice(best.w, 1);
      placed = true;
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

/** 사용자가 직접 놓은 단어로 퍼즐 만들기 (번호 매기기) */
export function puzzleFromPlacement(lang: Lang, size: number, words: Omit<PlacedWord, 'num'>[], id = newId()): Puzzle {
  const g: (string | null)[] = new Array(size * size).fill(null);
  words.forEach((w) => w.cells.forEach((k, i) => (g[k] = w.chars[i])));
  return finalize(lang, size, { g, words, cross: 0 }, id);
}

/**
 * 난이도는 단어 난이도로만 조절해요. 격자(7×7)와 최소 단어 수(8)는 모든 레벨이 같아요.
 * main 단계 단어를 우선 배치하고, 칸을 채우기 위한 쉬운 단어는 보조로만 섞어요.
 */
export function difficulty(level: number): { main: number } {
  return { main: level <= 2 ? 0 : level <= 6 ? 1 : 2 };
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** 가장 좋은 배치: 최소 단어 수와 모든 가로·세로 줄 사용을 만족하면 바로 반환 */
function layoutFrom(pool: Candidate[], size: number, rng: Rng, budgetMs = 220, maxTries = 5000): Layout {
  let best: (Layout & { s: number }) | null = null;
  const t0 = Date.now();
  for (let a = 0; a < maxTries; a++) {
    // 주 난이도 단어를 앞쪽에 두고 섞어요 (첫 단어도 주 난이도에서)
    const list = [...shuffle(pool.filter((c) => c.main), rng), ...shuffle(pool.filter((c) => !c.main), rng)];
    const res = build(list, size, 24, rng);
    const cov = coverage(res.g, size);
    const filled = res.g.filter((c) => c !== null).length;
    const mainN = res.words.filter((w) => pool.find((c) => c.word === w.word)?.main).length;
    const ok = res.words.length >= MIN_WORDS && cov === size * 2;
    const s = (ok ? 100000 : 0) + Math.min(res.words.length, MIN_WORDS) * 1000 + cov * 50 + filled * 10 + mainN * 6 + res.cross;
    if (!best || s > best.s) best = { ...res, s };
    if (Date.now() - t0 > budgetMs && best.s >= 100000) break;
    if (Date.now() - t0 > budgetMs * 4) break;
  }
  return best!;
}

function candidates(lang: Lang, main: number, size: number): Candidate[] {
  return BANK[lang]
    .slice(0, main + 1)
    .flatMap((tier, t) =>
      tier.map((s) => {
        const [word, clue] = s.split('|');
        return { word, chars: toChars(word), clue, main: t === main };
      }),
    )
    .filter((x) => x.chars.length >= 2 && x.chars.length <= size);
}

/** 레벨에 맞는 퍼즐을 사전에서 새로 생성 */
export function generatePuzzle(lang: Lang, level: number, rng: Rng = Math.random): Puzzle {
  const size = GRID_SIZE[lang];
  const { main } = difficulty(level);
  return finalize(lang, size, layoutFrom(candidates(lang, main, size), size, rng), newId());
}
