export const NICK_MIN = 2;
export const NICK_MAX = 10;
export const NICK_CHANGE_DAYS = 7;

/** 기본 금칙어(욕설). 운영하면서 서버 쪽 목록과 함께 늘려요. */
const PROFANITY = ['시발', '씨발', '병신', '개새', '좆', 'fuck', 'shit'];
/** 닉네임에만 막는 사칭 단어 */
const RESERVED = ['운영자', '관리자', '토스', 'toss', 'admin'];

export function hasBannedWord(text: string): boolean {
  const low = text.toLowerCase();
  return PROFANITY.some((b) => low.includes(b));
}

export type NickCheck = { ok: true } | { ok: false; reason: string };

export function checkNickname(raw: string): NickCheck {
  const n = raw.trim();
  if (!n) return { ok: false, reason: '' };
  if (!/^[가-힣A-Za-z0-9ㄱ-ㅎㅏ-ㅣ]+$/.test(n)) return { ok: false, reason: '한글, 영문, 숫자만 쓸 수 있어요' };
  if (/[ㄱ-ㅎㅏ-ㅣ]/.test(n)) return { ok: false, reason: '완성된 글자로 써 주세요' };
  if (n.length < NICK_MIN) return { ok: false, reason: `${NICK_MIN}자 이상 써 주세요` };
  if (n.length > NICK_MAX) return { ok: false, reason: `${NICK_MAX}자까지 쓸 수 있어요` };
  const low = n.toLowerCase();
  if (hasBannedWord(low) || RESERVED.some((b) => low.includes(b))) return { ok: false, reason: '쓸 수 없는 단어가 들어 있어요' };
  return { ok: true };
}

const ADJ = ['새벽의', '출근길', '느긋한', '번뜩이는', '꼼꼼한', '오늘도', '반짝', '단단한'];
const NOUN = ['낱말사냥꾼', '퍼즐러', '세로왕', '가로본능', '단어수집가', '글자탐험가'];

export function suggestNicknames(count = 3): string[] {
  const out = new Set<string>();
  let guard = 0;
  while (out.size < count && guard++ < 100) {
    const n = ADJ[Math.floor(Math.random() * ADJ.length)] + NOUN[Math.floor(Math.random() * NOUN.length)];
    if (n.length <= NICK_MAX) out.add(n);
  }
  return Array.from(out);
}
