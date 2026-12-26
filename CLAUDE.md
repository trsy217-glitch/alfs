# 알프스(ALFS) 웹사이트 — Claude Code 작업 안내

## 프로젝트
- 회사: 알프스 / ALFS(Alpha Food Store), 대표 이소영, 개인사업자
- 사업: 미네랄·건강식품 유통(샵인샵 파트너샵 공급) + 소상공인 SNS·AI 에이전트 자동화 마케팅 컨설팅
- 첫 제품: 오륜미네랄 (제조 유디아미네랄, 기타가공품 1,000ml)
- 대상: 20~30대도 좋아할 세련된 톤, 파트너샵 원장·셀러·소비자

## 구조
- `src/config/site.js` — 연락처·채널·사업자 정보·폼 수신 주소. 하드코딩하지 말고 여기서 읽을 것
- `src/pages/*` — 라우트별 페이지 (App.jsx에서 연결)
- `src/components/` — Header(메뉴 탭), Footer, ConsultSheet(플로팅 상담), ChannelList, ConsultForm, CtaBand, EngineLoop(SVG)
- `src/styles/global.css` — 디자인 토큰과 전체 스타일 (CSS 변수, 프레임워크 없음)
- `src/lib/asset.js` — public 파일 경로는 반드시 `asset('images/x.webp')`로 (미리보기 빌드의 상대 경로 대응)
- 이미지: `public/images/*.webp`
- 우리가게 진단: `src/diagnosis/questions.js`(24문항 · 구조 점수 7요소 `VALUE_FACTORS` · 업종별 맞춤 1문항), `src/diagnosis/engine.js`(구조 점수 `valueScore` = (품질향상×2.5+재구매율×4.5+확장성×3.5)÷(원가×2.5+재고×1+유통비×2+(6−시장성)×4), 영역 점수·강점·없는 것·보완·실행 계획·상품군·미네랄 적합도). 미네랄 샵인샵 적합도·파트너샵 안내(`help`)와 미네랄 제안(`idea`)은 건강·웰니스 관련 업종(`WELLNESS_CATEGORY_IDS`: health·pharmacy·spa) 결과에서만 노출하고 일반 업종에서는 숨깁니다(`isWellnessCategory`)
- 로그인·저장: 계정 로그인 없이 이메일 주소로 결과를 저장·재조회합니다. `src/lib/store.js`(이 기기 localStorage `alfs_diag_*`, 이메일별 목록), `src/pages/Login.jsx`(이메일 로그인). 진단을 마치면 이메일 입력 없이 결과와 상세 리포트가 바로 공개되고(블러 잠금 없음), 결과 화면 하단의 선택 입력 '결과를 이메일로 저장하기'로 이메일을 적을 때 이메일 + 가게 이름 + 진단 결과 목록이 시트로 갑니다(상담·광고 연락 동의와는 분리). 사람 이름·전화번호는 받지 않습니다
- 첫 화면: 새로 열면 항상 홈(`src/components/HomeFirst.jsx`, `?stay`로 예외)
- 진단 → 구글 시트(알프스 내부 보관): 결과 화면 하단에서 이메일로 저장할 때(선택) `src/lib/sheet.js` → `api/diagnosis-sheet.js` → Apps Script `docs/diagnosis-sheet.gs` → 시트 '진단리포트'(드라이브 '알프스' 폴더, `182p1xVn…`). **이메일 주소·가게 이름 + 진단 결과 목록만** 남기고 사람 이름·전화·지역·전체 응답은 보내지 않습니다. 환경 변수 `DIAG_SHEET_URL`, `DIAG_SHEET_SECRET`. 고객 화면에는 표시하지 않음
- 다른 기기 진단 기록 불러오기: `/my`에서 이메일 6자리 인증코드로 조회 → `api/diagnosis-auth.js` → 같은 Apps Script의 `action:'sendCode'|'verifyCode'`(대표님 측 버전 6 필요. 미지원이면 `auth_not_ready`로 안내)
- 배포 사이트는 이메일 게이트 없이 결과가 바로 열립니다: 이메일은 결과를 가리는 조건이 아니라 선택 저장입니다
- 보호 화면: `/diagnosis/new`·`/diagnosis/result/:id`·`/my`는 누구나 열 수 있고, 결과는 이메일 입력 없이 열립니다 (`RequireAuth`는 더 이상 라우트에 쓰지 않음). 나머지 페이지는 공개
- 제품: `/products`(오륜미네랄) · `/products/enzyme`(효소세상) · `/products/cafe`(미네랄 카페 레시피 6종, 판매 상품 없음). 탭 목록은 `src/components/ProductTabs.jsx`, 레시피 내용은 `src/config/cafe.js`
- 첫 화면 3D 'ALFS': `src/components/Alfs3D.jsx` (@remotion/svg-3d-engine 으로 글자에 두께를 주고 회전, 브라우저 애니메이션·동작 줄이기 설정 시 정지)
- 로고·OG: `public/brand/*`, `public/og-image.jpg`, 주소는 `vite.config.js`의 `__SITE_URL__` 치환
- 홍보 영상: `video/`(Remotion 별도 프로젝트) → 결과물 `public/video/*` → `src/components/PromoVideo.jsx`가 오륜미네랄 첫 화면에 재생
- 영상 만들기: `/video-maker` → 첫 화면은 오륜미네랄 샘플 영상 파일(`public/video/*`) 그대로. 새 상품은 `src/videomaker/adScene.js`(참고 코드 제품 광고 템플릿을 캔버스로 옮김), `CutResult.jsx`+`cutout.js`(자동 누끼, 결과만 표시), `ocr.js`(설명서 사진 글자), `recorder.js`, `saveFile.js`(PC 다른 이름으로 저장 · 휴대폰 공유 창 저장), `copywriter.js`(기본 도우미) + `api/generate-copy.js`(Claude, `ANTHROPIC_API_KEY`) + `copyRules.js`(금지어·글자수·AI 지시문). 템플릿 타이밍을 바꾸면 `video/scripts/make-ad-bgm.py`로 음악도 다시 만든다
- 다운로드: `src/lib/download.js` (html2canvas + jsPDF, 버튼을 누를 때만 불러옴)
- GA4: 측정 ID **`G-41B0GXRYBB`** 하나만 씁니다(예전 `G-8HMKZ7SVN2` 금지). `index.html`(→ app·stock·다른 공개 페이지)과 `public/rollout/alfs-home/index.html` · `public/rollout/alfs-diagnosis/index.html` 이 각각 1회만 `gtag('config', …)` 합니다. 이벤트는 `src/lib/ga.js`의 `trackEvent`로 보내고 개인정보(가게 이름·이메일·전화번호·진단 원문·점수)는 파라미터에 넣지 않습니다 — `diag_start`(진단 시작, `source`·`step:1`) · `diag_complete`(결과 생성 시 결과 id당 1회) · `diag_consult_click`(상담 열기·상담 시트 채널 클릭, `source`·`channel`) · `diag_email_save`(결과를 이메일로 저장하기 성공, `source`) · `diag_feedback`(결과 공감 1문항, `answer: exact|similar|diff`). `/diagnosis` 정적 화면은 같은 형태의 인라인 `gaEvent` 함수를 씁니다

## 규칙
- 오륜미네랄 문구에 질병 예방·치료, 기능성 효능, 흡수율 비교, 효능 후기 금지 (식품표시광고법). 수상·특허·가문 이력은 제품(오륜미네랄)이 아니라 **제조사 유디아미네랄**의 것이다. 수상·특허가 나오는 모든 자리(배지, 영상, 이력, 상세페이지) 바로 옆에 '제조사 유디아미네랄' 표기를 함께 둔다. '개발사', '~기준' 같은 모호한 표현은 쓰지 않는다
- 공급가·판매장려금 금액 같은 거래 조건은 공개 페이지에 쓰지 않고 "상담 시 안내"로 둔다 (계약서 비밀유지 조항)
- 새 색을 만들지 말고 :root 토큰을 쓴다. 사진은 `.cocoon` 프레임 안에 넣는다
- 대문자 영문 라벨, 문장마다 붙는 화살표, 모든 섹션 페이드인 같은 장식은 넣지 않는다
- 모바일(390px)과 키보드 포커스를 항상 확인한다
- 진단 결과는 본인만 본다. 관리자 열람 기능을 만들 때는 별도 동의와 정책이 먼저 필요하다. 2026-11-25 대표 지시로 알프스 내부 시트에 이메일 + 진단 결과 목록만 기록하며, 이름·연락처는 받지 않는다
- 영상 문구도 같은 광고 기준을 따른다. 영상을 바꾸면 webm·mp4·poster 세 파일을 모두 다시 만든다
- 진단 문구에도 미네랄 효능 표현 금지. 점수는 '참고용 자가진단'이라는 안내를 유지한다

## 명령
- `npm run dev` 개발 서버 · `npm run build` 배포 빌드 · `npm run build:preview` 해시 라우터 정적 미리보기
