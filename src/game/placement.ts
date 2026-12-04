import { fit } from './generator';
import type { Dir, PlacedWord } from './types';

export type Placed = Omit<PlacedWord, 'num'>;

export function cellsOf(size: number, len: number, sr: number, sc: number, dir: Dir): number[] {
  const out: number[] = [];
  for (let i = 0; i < len; i++) {
    const r = sr + (dir === 'd' ? i : 0);
    const c = sc + (dir === 'a' ? i : 0);
    if (r < size && c < size) out.push(r * size + c);
  }
  return out;
}

export function gridOf(size: number, placed: Placed[]) {
  const g: (string | null)[] = new Array(size * size).fill(null);
  const dirs: string[] = new Array(size * size).fill('');
  for (const w of placed)
    w.cells.forEach((k, i) => {
      g[k] = w.chars[i];
      dirs[k] += w.dir;
    });
  return { g, dirs };
}

export type PlaceCheck = { ok: true; cells: number[] } | { ok: false; reason: string; cells: number[] };

/** 사용자가 고른 자리에 단어를 놓을 수 있는지 (자동 생성과 같은 규칙) */
export function checkPlace(size: number, placed: Placed[], chars: string[], sr: number, sc: number, dir: Dir): PlaceCheck {
  const cells = cellsOf(size, chars.length, sr, sc, dir);
  if (cells.length < chars.length) return { ok: false, reason: '격자 밖으로 나가요', cells };
  const { g, dirs } = gridOf(size, placed);
  if (cells.some((k, i) => g[k] !== null && g[k] !== chars[i])) return { ok: false, reason: '겹치는 칸의 글자가 달라요', cells };
  const n = fit(g, dirs, size, chars, sr, sc, dir);
  if (n < 0) return { ok: false, reason: '다른 단어와 나란히 붙거나 끝이 맞닿아요', cells };
  if (placed.length > 0 && n === 0) return { ok: false, reason: '다른 단어와 한 글자 이상 겹쳐야 해요', cells };
  return { ok: true, cells };
}

/** 모든 단어가 겹치는 칸으로 하나로 이어져 있는지 */
export function isConnected(placed: Placed[]): boolean {
  if (placed.length <= 1) return true;
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length) {
    const a = queue.pop()!;
    placed.forEach((w, b) => {
      if (!seen.has(b) && w.cells.some((k) => placed[a].cells.includes(k))) {
        seen.add(b);
        queue.push(b);
      }
    });
  }
  return seen.size === placed.length;
}
