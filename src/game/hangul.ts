/** 두벌식 자모 입력을 완성형 한글로 조합 */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const VMIX: Record<string, string> = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' };
const CMIX: Record<string, string> = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' };
const CSPLIT: Record<string, [string, string]> = {};
Object.keys(CMIX).forEach((k) => {
  CSPLIT[CMIX[k]] = [k[0], k[1]];
});

export const isVowel = (k: string) => JUNG.includes(k);

interface Syl {
  cho?: string;
  jung?: string;
  jong?: string;
}

export function compose(keys: string[]): string {
  let out = '';
  let cur: Syl = {};
  const flush = () => {
    if (cur.cho && cur.jung) {
      out += String.fromCharCode(0xac00 + (CHO.indexOf(cur.cho) * 21 + JUNG.indexOf(cur.jung)) * 28 + JONG.indexOf(cur.jong ?? ''));
    } else {
      out += (cur.cho ?? '') + (cur.jung ?? '');
    }
    cur = {};
  };
  for (const k of keys) {
    if (!isVowel(k)) {
      if (cur.cho && cur.jung && !cur.jong && JONG.indexOf(k) > 0) cur.jong = k;
      else if (cur.jong && CMIX[cur.jong + k]) cur.jong = CMIX[cur.jong + k];
      else {
        flush();
        cur = { cho: k };
      }
    } else if (cur.cho && !cur.jung) {
      cur.jung = k;
    } else if (cur.jung && !cur.jong && VMIX[cur.jung + k]) {
      cur.jung = VMIX[cur.jung + k];
    } else if (cur.jong) {
      let moved = cur.jong;
      if (CSPLIT[moved]) {
        cur.jong = CSPLIT[moved][0];
        moved = CSPLIT[moved][1];
      } else {
        cur.jong = '';
      }
      flush();
      cur = { cho: moved, jung: k };
    } else {
      flush();
      cur = { jung: k };
    }
  }
  flush();
  return out;
}

export const KO_ROWS = [
  ['ㅂ', 'ㅈ', 'ㄷ', 'ㄱ', 'ㅅ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅐ', 'ㅔ'],
  ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ'],
  ['⇧', 'ㅋ', 'ㅌ', 'ㅊ', 'ㅍ', 'ㅠ', 'ㅜ', 'ㅡ'],
];
export const SHIFT: Record<string, string> = { 'ㅂ': 'ㅃ', 'ㅈ': 'ㅉ', 'ㄷ': 'ㄸ', 'ㄱ': 'ㄲ', 'ㅅ': 'ㅆ', 'ㅐ': 'ㅒ', 'ㅔ': 'ㅖ' };
export const EN_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];
