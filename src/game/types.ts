export type Lang = 'ko' | 'en';
export type Dir = 'a' | 'd';

export interface Entry {
  /** 정답 단어 (영어는 대문자) */
  word: string;
  clue: string;
}

export interface PlacedWord {
  word: string;
  /** 칸 단위 글자 (한글은 음절, 영어는 알파벳) */
  chars: string[];
  clue: string;
  dir: Dir;
  /** 격자 칸 인덱스 (row * size + col) */
  cells: number[];
  num: number;
}

export interface Puzzle {
  id: string;
  lang: Lang;
  size: number;
  /** 칸마다 글자, 빈칸은 null */
  grid: (string | null)[];
  words: PlacedWord[];
  /** 시작 칸 인덱스 → 번호 */
  numbers: Record<number, number>;
  /** 사용자 문제('풀어봐')면 서버 id */
  userPuzzleId?: string;
  title?: string;
}
