import { describe, expect, it } from 'vitest';
import { BANK } from '../src/game/bank';
import { MIN_WORDS, generatePuzzle, puzzleFromPlacement, toChars } from '../src/game/generator';
import { checkPlace, isConnected, type Placed } from '../src/game/placement';
import { compose } from '../src/game/hangul';
import type { Puzzle } from '../src/game/types';
import { clearCoins, clearPoints, levelOf, levelProgress } from '../src/lib/economy';
import { checkNickname } from '../src/lib/nickname';

/** 격자가 크로스워드 규칙을 지키는지 검사 */
function assertValid(p: Puzzle) {
  const covered = new Map<number, string>();
  for (const w of p.words) {
    expect(w.cells.length).toBe(w.chars.length);
    w.cells.forEach((k, i) => {
      expect(p.grid[k]).toBe(w.chars[i]);
      covered.set(k, (covered.get(k) ?? '') + w.dir);
    });
    const step = w.dir === 'a' ? 1 : p.size;
    for (let i = 1; i < w.cells.length; i++) expect(w.cells[i] - w.cells[i - 1]).toBe(step);
    if (w.dir === 'a') expect(Math.floor(w.cells[0] / p.size)).toBe(Math.floor(w.cells[w.cells.length - 1] / p.size));
    expect(p.numbers[w.cells[0]]).toBe(w.num);
  }
  // 글자가 있는 칸은 모두 어떤 단어에 속하고, 한 방향에 두 단어가 겹치지 않아요
  p.grid.forEach((ch, k) => {
    if (ch === null) return;
    const dirs = covered.get(k) ?? '';
    expect(dirs.length).toBeGreaterThan(0);
    expect(dirs.split('a').length - 1).toBeLessThanOrEqual(1);
    expect(dirs.split('d').length - 1).toBeLessThanOrEqual(1);
  });
  // 가로로 이어진 글자 덩어리(2칸 이상)는 반드시 가로 단어여야 해요 (세로도 같음)
  for (const dir of ['a', 'd'] as const) {
    for (let line = 0; line < p.size; line++) {
      let run: number[] = [];
      const flush = () => {
        if (run.length >= 2) expect(p.words.some((w) => w.dir === dir && w.cells[0] === run[0] && w.cells.length === run.length)).toBe(true);
        run = [];
      };
      for (let i = 0; i < p.size; i++) {
        const k = dir === 'a' ? line * p.size + i : i * p.size + line;
        if (p.grid[k] !== null) run.push(k);
        else flush();
      }
      flush();
    }
  }
}

describe('퍼즐 생성기', () => {
  for (const lang of ['ko', 'en'] as const) {
    for (const level of [1, 3, 5, 7, 10]) {
      it(`${lang} Lv.${level}: 7×7, ${MIN_WORDS}단어 이상, 모든 가로·세로 줄 사용`, () => {
        for (let i = 0; i < 4; i++) {
          const p = generatePuzzle(lang, level);
          assertValid(p);
          expect(p.size).toBe(7);
          expect(p.words.length).toBeGreaterThanOrEqual(MIN_WORDS);
          const rows = new Set<number>();
          const cols = new Set<number>();
          p.grid.forEach((c, k) => {
            if (c !== null) {
              rows.add(Math.floor(k / 7));
              cols.add(k % 7);
            }
          });
          expect(rows.size).toBe(7);
          expect(cols.size).toBe(7);
        }
      }, 30000);
    }
  }

  it('사전 단어는 모두 격자 크기 안이고 단서가 있어요', () => {
    for (const lang of ['ko', 'en'] as const) {
      for (const tier of BANK[lang]) {
        for (const s of tier) {
          const [w, c] = s.split('|');
          expect(c?.length).toBeGreaterThan(0);
          expect(toChars(w).length).toBeLessThanOrEqual(7);
          if (lang === 'en') expect(w).toMatch(/^[A-Z]+$/);
          else expect(w).toMatch(/^[가-힣]+$/);
        }
      }
    }
  });

  it('사용자 배치: 규칙 검사와 연결 확인', () => {
    const W = (word: string, sr: number, sc: number, dir: 'a' | 'd'): Placed => {
      const chars = toChars(word);
      return { word, chars, clue: '단서', dir, cells: chars.map((_, i) => (sr + (dir === 'd' ? i : 0)) * 7 + sc + (dir === 'a' ? i : 0)) };
    };
    const a = W('우산', 0, 0, 'a');
    expect(checkPlace(7, [], a.chars, 0, 0, 'a').ok).toBe(true);
    // 산(0,1)에서 세로로 산책
    expect(checkPlace(7, [a], toChars('산책'), 0, 1, 'd').ok).toBe(true);
    const r1 = checkPlace(7, [a], toChars('바다'), 0, 1, 'd');
    expect(r1.ok ? '' : r1.reason).toBe('겹치는 칸의 글자가 달라요');
    const r2 = checkPlace(7, [a], toChars('바다'), 4, 0, 'a');
    expect(r2.ok ? '' : r2.reason).toBe('다른 단어와 한 글자 이상 겹쳐야 해요');
    const r3 = checkPlace(7, [a], toChars('고양이'), 0, 6, 'a');
    expect(r3.ok ? '' : r3.reason).toBe('격자 밖으로 나가요');
    const r4 = checkPlace(7, [a], toChars('바다'), 1, 0, 'a');
    expect(r4.ok ? '' : r4.reason).toBe('다른 단어와 나란히 붙거나 끝이 맞닿아요');
    const b = W('산책', 0, 1, 'd');
    const c = W('책상', 1, 1, 'a');
    expect(isConnected([a, b, c])).toBe(true);
    expect(isConnected([a, W('바다', 4, 0, 'a')])).toBe(false);
    const p = puzzleFromPlacement('ko', 7, [a, b, c]);
    assertValid(p);
    expect(p.words.map((w) => w.num)).toEqual([1, 2, 3]);
  });
});

describe('한글 조합', () => {
  const k = (s: string) => Array.from(s);
  it.each([
    ['ㄱㅗㅅㅗㄱㄷㅗㄹㅗ', '고속도로'],
    ['ㅅㅏㄱㅗㅏ', '사과'],
    ['ㄷㅏㄹㄱ', '닭'],
    ['ㄷㅏㄹㄱㅣ', '달기'],
    ['ㅇㅡㅣㅈㅏ', '의자'],
    ['ㅈㅓㄹㅇㅑㄱ', '절약'],
    ['ㅆㅏㄹ', '쌀'],
    ['ㅇㅣㄹㅅㅓㄱㅇㅣㅈㅗ', '일석이조'],
    ['ㄱ', 'ㄱ'],
    ['ㅏ', 'ㅏ'],
  ])('%s → %s', (keys, out) => {
    expect(compose(k(keys))).toBe(out);
  });
  it('사전의 모든 한글 단어를 자모로 쳐서 만들 수 있어요', () => {
    // 완성형 → 자모 분해
    const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    const JUNG: Record<number, string> = { 0: 'ㅏ', 1: 'ㅐ', 2: 'ㅑ', 3: 'ㅒ', 4: 'ㅓ', 5: 'ㅔ', 6: 'ㅕ', 7: 'ㅖ', 8: 'ㅗ', 9: 'ㅗㅏ', 10: 'ㅗㅐ', 11: 'ㅗㅣ', 12: 'ㅛ', 13: 'ㅜ', 14: 'ㅜㅓ', 15: 'ㅜㅔ', 16: 'ㅜㅣ', 17: 'ㅠ', 18: 'ㅡ', 19: 'ㅡㅣ', 20: 'ㅣ' };
    const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    const split = (w: string) =>
      Array.from(w).flatMap((ch) => {
        const c = ch.charCodeAt(0) - 0xac00;
        return Array.from(CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28]);
      });
    for (const tier of BANK.ko) for (const s of tier) {
      const w = s.split('|')[0];
      expect(compose(split(w))).toBe(w);
    }
  });
});

describe('점수 · 레벨 · 코인', () => {
  it('레벨 경계', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(99)).toBe(1);
    expect(levelOf(100)).toBe(2);
    expect(levelOf(300)).toBe(3);
    expect(levelOf(600)).toBe(4);
    expect(levelProgress(350)).toEqual({ level: 3, into: 50, need: 300 });
  });
  it('완료 보상', () => {
    expect(clearCoins(1, 0)).toBe(15);
    expect(clearCoins(3, 2)).toBe(10);
    expect(clearCoins(4, 1)).toBe(15);
    expect(clearCoins(7, 0)).toBe(25);
    expect(clearPoints(5, 0)).toBe(70);
    expect(clearPoints(5, 2)).toBe(60);
    expect(clearPoints(1, 10)).toBe(0);
  });
});

describe('닉네임', () => {
  it.each([
    ['가', false],
    ['새벽의퍼즐러', true],
    ['abc123', true],
    ['ㄱㄴ', false],
    ['hi there', false],
    ['토스운영자', false],
    ['열한글자닉네임입니다요', false],
  ])('%s → %s', (n, ok) => {
    expect(checkNickname(n as string).ok).toBe(ok);
  });
});
