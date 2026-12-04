/** 점수·레벨·코인 규칙. 숫자를 바꿀 땐 여기만 고치면 돼요. */
export const ECONOMY = {
  dailyBasePuzzles: 10,
  extraPuzzleCost: 30,
  extraPuzzleDailyMax: 5,
  hintCost: 20,
  hintBundleCost: 50,
  hintBundleSize: 3,
  hintDailyMax: 3,
  rewardedAdCoins: 20,
  rewardedAdDailyMax: 3,
  attendanceCoins: 5,
  attendanceStreakBonus: 30,
  attendanceStreakDays: 7,
  welcomeCoins: 50,
  creatorCoinPerPlay: 2,
  creatorCoinDailyMax: 20,
  pointsPerWord: 10,
  pointsClearBonus: 20,
  pointsHintPenalty: 5,
  noHintBonusCoins: 5,
} as const;

/** 레벨 n에 도달하는 누적 점수: 50·n·(n−1) → Lv2 100, Lv3 300, Lv4 600, Lv5 1000 … */
export function levelStart(level: number): number {
  return 50 * level * (level - 1);
}

export function levelOf(score: number): number {
  let lv = 1;
  while (score >= levelStart(lv + 1)) lv++;
  return lv;
}

export function levelProgress(score: number): { level: number; into: number; need: number } {
  const level = levelOf(score);
  const base = levelStart(level);
  return { level, into: score - base, need: levelStart(level + 1) - base };
}

/** 퍼즐 완료 코인: Lv.1~3 10 · Lv.4~6 15 · Lv.7+ 20, 힌트 없이 풀면 +5 */
export function clearCoins(level: number, hintsUsed: number): number {
  const base = level >= 7 ? 20 : level >= 4 ? 15 : 10;
  return base + (hintsUsed === 0 ? ECONOMY.noHintBonusCoins : 0);
}

/** 퍼즐 점수: 단어당 10 + 완주 20 − 힌트당 5 (최소 0) */
export function clearPoints(words: number, hintsUsed: number): number {
  return Math.max(0, words * ECONOMY.pointsPerWord + ECONOMY.pointsClearBonus - hintsUsed * ECONOMY.pointsHintPenalty);
}
