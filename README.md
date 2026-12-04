# 가로세로 (garosero)

한국어·영어 가로세로 낱말퍼즐 앱인토스 미니앱이에요. 점수로 레벨이 오르고, 레벨이 높을수록 어려운 퍼즐이 자동으로 만들어져요.

## 실행

```bash
npm install
npm run dev        # 브라우저 개발 서버 (토스 밖에서는 가짜 광고·로컬 저장소로 동작)
npm test           # 생성기·한글 조합·경제·닉네임 테스트
npm run build:ait  # dist 빌드 후 garosero.ait 생성
```

## GitHub Pages 미리보기

`.github/workflows/pages.yml`이 모든 브랜치 push마다 테스트와 빌드를 돌리고, `main`에 push되면 GitHub Pages에 배포해요.

- 처음 한 번: 저장소 Settings → Pages → Source를 **GitHub Actions**로 바꿔 주세요.
- 주소: `https://rasz60.github.io/garosero/`
- 서버 랭킹까지 보려면 Settings → Secrets and variables → Actions → **Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 넣어 주세요 (공개 값이라 Secrets가 아니어도 돼요).
- Pages는 토스 밖이라 광고는 가짜 화면, 저장은 브라우저 localStorage로 동작해요.

## 환경 변수 (`.env`, `.env.example` 참고)

| 이름 | 설명 |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | 둘 다 있으면 서버 랭킹·풀어봐 사용, 없으면 기기 안에서만 동작(오프라인 모드) |
| `VITE_AD_BANNER_ID` | 홈 배너 광고 그룹 ID |
| `VITE_AD_INTERSTITIAL_ID` | 다음 문제 전 전면 광고 그룹 ID |
| `VITE_AD_REWARDED_ID` | 보상형 광고(코인 받기·코인 2배) 그룹 ID |

광고 그룹 ID는 번들에 들어가는 공개 값이에요. service_role 키 같은 비밀 값은 넣지 마세요.

## 서버 (Supabase)

`supabase/schema.sql`을 SQL Editor에서 실행하면 돼요. 모든 테이블은 RLS로 직접 접근을 막고, 앱은 RPC 함수로만 읽고 써요.
사용자 퍼즐 검수(승인/반려) SQL은 파일 아래쪽 주석에 있어요.

## 구조

- `src/game/` — 단어 은행(`bank.ts`), 퍼즐 생성기(`generator.ts`), 직접 배치 규칙(`placement.ts`), 두벌식 조합(`hangul.ts`)
- `src/lib/` — 경제 규칙(`economy.ts`), 상태 저장(`store.tsx`), 서버 API(`api.ts`), 토스 SDK 래퍼(`platform.ts`), 닉네임 검사(`nickname.ts`)
- `src/screens/` — 시작·닉네임·홈·플레이·클리어·랭킹·상점·풀어봐·설정
- `supabase/schema.sql` — 테이블과 RPC

## 퍼즐 규칙

- 격자는 한국어·영어 모두 7×7, 한 퍼즐에 단어 8개 이상, 7개 가로줄과 7개 세로줄을 모두 써요.
- 난이도는 단어 난이도로만 바뀌어요: Lv1–2 쉬운 단어, Lv3–6 중간 단어 우선, Lv7부터 어려운 단어 우선 (칸을 채우려고 쉬운 단어가 섞일 수 있어요).
- 이어진 글자 2칸 이상은 반드시 단어여야 해서, 49칸을 전부 글자로 채우지는 않아요.

## 풀어봐 검수

사용자가 단어·단서를 쓰고 7×7 격자에 직접 배치해 검수를 요청하면 `user_puzzles`에 `pending`으로 저장돼요.
운영자가 Supabase 대시보드 SQL Editor에서 승인/반려해요 (`supabase/schema.sql` 맨 아래 주석).

```sql
select id, title, lang, entries, created_at from user_puzzles where status = 'pending' order by created_at;
```

## 경제 규칙

| 항목 | 값 |
|---|---|
| 하루 기본 문제 | 10개, 코인 30개로 1문제 추가 (하루 5번까지) |
| 힌트 | 20코인 또는 3개 50코인 (하루 3번 구매까지) |
| 클리어 보상 | Lv1–3 10코인, Lv4–6 15, Lv7+ 20, 힌트 없이 +5 |
| 보상형 광고 | +20코인 또는 클리어 코인 2배, 합쳐서 하루 3번 |
| 출석 | +5, 7일 연속마다 +30 · 첫 닉네임 설정 +50 |
| 점수 | 단어당 10 + 완성 20 − 힌트당 5 · Lv n 시작 점수 50·n·(n−1) |

## 출시 전 확인할 것

- 익명 키(`getAnonymousKey`)는 클라이언트 값이라 서버에서 그대로 믿을 수 없어요. 서버 검증이 필요하면 `createAnonymousKeyAuthCode` 교환용 파트너 서버를 붙여야 해요.
- 익명 키가 기기 변경·재설치 후에도 유지되는지는 확인하지 않았어요.
- 보상형 광고 테스트 ID는 확인하지 못했어요. 콘솔에서 만든 광고 그룹 ID로 실기기에서 확인해 주세요.
- 단어 은행(한국어 372개, 영어 242개)의 단서를 출시 전에 검수해야 해요.
- 앱인토스 콘솔에서 게임/비게임 분류를 확인해 주세요.

## 참고

- `.claude/skills/toss-miniapp-launch/`: 앱인토스 출시 가이드 (비게임 기준)
