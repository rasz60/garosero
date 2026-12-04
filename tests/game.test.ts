import { describe, expect, it } from 'vitest';
import { BANK } from '../src/game/bank';
import { difficulty, generatePuzzle, layoutUserPuzzle, toChars } from '../src/game/generator';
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
      it(`${lang} Lv.${level}: 규칙을 지키고 목표에 가까운 단어 수`, () => {
        const { target } = difficulty(level);
        for (let i = 0; i < 40; i++) {
          const p = generatePuzzle(lang, level);
          assertValid(p);
          expect(p.words.length).toBeGreaterThanOrEqual(Math.min(target, 4));
        }
      });
    }
  }

  it('사전 단어는 모두 격자 크기 안이고 단서가 있어요', () => {
    for (const lang of ['ko', 'en'] as const) {
      for (const tier of BANK[lang]) {
        for (const s of tier) {
          const [w, c] = s.split('|');
          expect(c?.length).toBeGreaterThan(0);
          expect(toChars(w).length).toBeLessThanOrEqual(lang === 'ko' ? 7 : 9);
          if (lang === 'en') expect(w).toMatch(/^[A-Z]+$/);
          else expect(w).toMatch(/^[가-힣]+$/);
        }
      }
    }
  });

  it('사용자 단어는 모두 배치하거나 null', () => {
    const p = layoutUserPuzzle('ko', [
      { word: '우산', clue: '비 올 때 쓰는 물건' },
      { word: '산책', clue: '천천히 걷기' },
      { word: '책상', clue: '공부할 때 쓰는 가구' },
    ]);
    expect(p).not.toBeNull();
    assertValid(p!);
    expect(p!.words).toHaveLength(3);
    const none = layoutUserPuzzle('ko', [
      { word: '가나', clue: '첫 번째 단어' },
      { word: '다라', clue: '두 번째 단어' },
      { word: '마바', clue: '세 번째 단어' },
    ]);
    expect(none).toBeNull();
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
