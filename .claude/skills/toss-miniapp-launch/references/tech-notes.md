# 기술 메모 (웹뷰 미니앱, @apps-in-toss/web-framework 3.x 기준)

SDK 타입 정의(`node_modules/@apps-in-toss/web-framework/dist/index.d.ts`)에서 직접 확인하는 게 가장 정확해요.

## 검수 대비 코드 점검

- [ ] **자체 뒤로가기 버튼 없음**(토스 내비게이션 바와 중복 → 반려 사례). 토스 밖 미리보기에서만 보이게 하는 건 가능
- [ ] `graniteEvent.addEventListener('backEvent', { onEvent })`로 뒤로가기 처리:
      열린 팝업 → 상세 → 다른 탭이면 홈 → 첫 화면에서 **종료 확인 창** → `closeView()`
      - 구독하면 기본 동작(종료 얼럿)이 대신 실행되지 않는다는 보고가 있어 직접 종료 확인 창을 띄움
      - 내비게이션 바 뒤로 버튼도 backEvent로 오는지는 미확인 → 기기 테스트 필수
- [ ] viewport `maximum-scale=1, user-scalable=no, viewport-fit=cover` (핀치줌 차단)
- [ ] 라이트 모드(다크 모드 미지원 — 공식 FAQ)
- [ ] 외부 사이트로 이동·iframe·`window.location` 이동 없음
- [ ] `eval` / `new Function` 없음(번들 포함 라이브러리까지): `grep -lE "\beval\(|new Function\(" dist/assets/*.js`
- [ ] safe-area: 하단 고정 요소에 `env(safe-area-inset-bottom)`
- [ ] 좁은 화면(320px)에서 가로 넘침 없음(입력창 `min-width: 0` 등)
- [ ] 문서 제목·화면 표기 앱 이름이 콘솔 이름과 일치
- [ ] 권한은 `apps-in-toss.config.ts`의 `permissions`에 선언(예: `{ name: 'geolocation', access: 'access' }`)
- [ ] 운영 빌드에서 환경변수를 빠뜨려도 운영 데이터를 읽는 기본값

## 저장 · 사용자 식별
- `Storage`(토스 안) / `localStorage`(브라우저) — 로그인 없이 기기에 저장
- `User.getAnonymousKey()` → `{ type: 'HASH', hash }` (토스 로그인 없이 쓰는 사용자 키)
- 토스 로그인은 사업자 등록 필요

## 광고
- 배너: `TossAds.initialize` → `TossAds.attachBanner(adGroupId, el, { theme, variant, callbacks })`
- 전면: `loadFullScreenAd` / `showFullScreenAd`, 개발 중 테스트 ID(예: `ait-ad-test-interstitial-id`, 배너 `ait-ad-test-banner-id`)
- ID가 자리표시값이면 토스 안에서는 광고 영역을 숨기게 만들기
- 광고 ID를 원격 설정 파일에서 읽으면 재빌드 없이 교체 가능(검수 정책 저촉 여부 미확인)

## 푸시(기능성 메시지)
- 앱: `Notification.requestAgreement({ options: { templateCode }, onEvent: ({ type }) => …, onError })`
  - type: `newAgreement` | `alreadyAgreed` | `agreementRejected`, 반환값은 정리 함수
  - `requestNotificationAgreement`는 웹뷰에서 deprecated
- 서버: `POST https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/messenger/send-message`
  - mTLS 클라이언트 인증서(콘솔 발급 cert + key)
  - 헤더 `x-anon-key: <getAnonymousKey hash>` 또는 `x-toss-user-key`
    (로그인 없는 앱의 anonKey 발송은 커뮤니티 정리 기준, 공식 원문 미확인 → 첫 발송 로그로 확인)
  - 본문 `{ "templateSetCode": "<발송 코드>", "context": { 변수: 값 } }`
  - **HTTP 200이어도 실패일 수 있음**: `resultType: FAIL`, `msgCount: 0`, `fail.sentPush[].reachedFailReason`(예: `TERMS_DISAGREED_MEMBER` = 미동의) 확인
  - 한도(커뮤니티 정리): 단건 앱당 분당 15,000, 사용자당 분당 10
  - 방해 금지 시간 21~08시 푸시는 다음 날 08시 발송(콘솔 안내)
- 오르락 구조: 앱이 희망가를 Supabase RPC(SECURITY DEFINER, anon 키)로 동기화 → GitHub Actions가 가격 수집 후 도달 사용자에게 발송(cert/key는 secret)

## 빌드 · 배포
- `npm run build:ait` = `tsc -b && vite build && ait build` → `<appName>.ait`
- 새로 받은 저장소에서 `TS2688 Cannot find type definition file for 'vite/client'` → 패키지 미설치, `npm ci`
- GitHub Pages에 데이터 JSON을 두면 CORS 허용(`*`)이라 미니앱에서 바로 읽을 수 있어요
