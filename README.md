# Campus OS Frontend

학원의 수업·출결·학생/보호자·피드백·교안 운영을 위한 React 프론트엔드입니다.

현재 저장소는 운영 UI와 API 계약을 함께 구현하는 프론트엔드입니다. 인증 세션, 시간표,
오늘 출결, 학생·보호자 조회/수정, 강사 capability, 학생 계정 lifecycle, 학기 피드백,
운영기록, 캠퍼스 운영 설정, 교안/자료·실행·제출·튜터링, 진단평가, 문자 캠페인과 대회 정보는
실제 백엔드 API에 연결합니다. 타자 연습 기록은 의도적으로 현재 브라우저 세션에만 두며,
결제 관리와 문자 공급자 전송은 외부 계약이 완료될 때까지 미연동 상태를 명시합니다.

## 빠른 시작

Node.js 24를 사용합니다.

```bash
npm install
npm run dev
```

화면은 기본적으로 `http://127.0.0.1:5173`에서 열립니다.

### 로컬 개발 계정

백엔드를 `local` 프로필로 실행하면 아래 개발 계정을 사용할 수 있습니다. 개발 서버에서만 로그인 입력을 채우는 계정 버튼이 표시되며 production build에는 표시되지 않습니다.

| 역할 | 아이디 |
| --- | --- |
| 관리자 | `admin` |
| 강사 | `young` |
| 학생 | `sample-student` |

다른 프로젝트가 기본 API 포트인 8080을 사용하면 백엔드를 별도 포트로 실행하고
`VITE_API_PROXY_TARGET=http://127.0.0.1:18080 npm run dev`처럼 연결 주소를 지정합니다.
로그인은 백엔드가 해당 프론트 주소를 CORS 허용 목록에 포함해야 합니다.

## 검증 명령

```bash
npm run typecheck   # TypeScript
npm run build       # production build
npm run ui:check    # AI 티를 키우는 UI 패턴 가드레일
npm run flow:check  # 가짜 저장·이동 회귀 검사
npm run arch:check  # 계층, 파일 크기, CSS 소유권 검사
npm run deploy:check # Cloudflare Pages 라우팅·API proxy 배포 설정 검사
npm run test:api    # 공통 API transport 계약
npm run test:e2e    # Playwright 핵심 사용자 흐름
npm run verify      # 위 검사를 모두 실행
```

기능 변경은 `npm run verify` 통과를 완료 기준으로 봅니다.

## 기여와 협업

모든 변경은 이슈 번호가 포함된 브랜치와 Pull Request로 진행합니다. 큰 목표는 부모
이슈로 관리하고, 독립적으로 검증할 수 있는 하위 이슈마다 별도 브랜치와 worktree를
사용합니다. 커밋과 PR 제목은 `<type>: <summary>` 형식을 따릅니다.

프론트와 백엔드가 함께 바뀌는 작업은 양쪽 저장소에 이슈를 만들고 API 계약과 의존성을
서로 연결합니다. 브랜치, 커밋, 이슈 및 PR 작성법과 완료 기준은
[기여 가이드](CONTRIBUTING.md)를 확인하세요.

## 코드 구조

```text
src/
  app/        앱 셸, 라우팅, 세션, 전역 데이터 조립
  pages/      URL과 메뉴에 대응하는 화면
  features/   출결 체크, 피드백 작성 같은 사용자 업무
  entities/   도메인 타입, 설정, fixture, 세션 모델
  shared/     도메인을 모르는 공용 UI와 유틸리티
  styles/     토큰, 기본값, 공용 UI와 복합 편집 UI 스타일
tests/e2e/    Playwright 사용자 흐름
scripts/      UI·플로우·아키텍처 가드레일
```

의존성 방향은 아래 한 방향만 허용합니다.

```text
app → pages → features → entities → shared
```

페이지는 여러 feature를 조립할 수 있지만 feature가 page나 app을 import하면 안 됩니다. 자세한 기준은 [Frontend Architecture](docs/FRONTEND_ARCHITECTURE.md)를 확인하세요.

## 상태와 백엔드 경계

- 로그인 결과는 단순 역할이 아니라 사용자 ID와 담당 범위를 가진 세션 객체입니다.
- 서버 조회와 변경 명령은 `src/app/state`의 도메인별 `use*State.ts`가 소유하고, `useLmsData.ts`는 이를 조립합니다.
- 조회는 `{ data, isLoading, error }`, 변경은 `{ execute, isPending, error }` 형태의 비동기 명령으로 노출하며 React state setter를 화면에 전달하지 않습니다.
- 페이지와 feature는 fixture나 통신 구현을 직접 참조하지 않고 필요한 데이터와 typed callback을 받습니다.
- 출결, 피드백, 시간표, 학생, 권한 데이터에 `localStorage`를 진짜 저장소처럼 사용하지 않습니다.
- 백엔드 연결 시 해당 도메인 상태 훅의 fixture 명령을 API repository로 교체하고 서버에서도 권한을 검증합니다.

## 브랜드 설정

학원명·로고·연락처처럼 특정 학원을 알 수 있는 값은 저장소에 두지 않고 빌드 환경 변수
`VITE_BRAND_*`에서 읽습니다. 화면은 `src/shared/config/brand.ts`, `index.html`의 제목·설명·파비콘은
`build/brand-plugin.ts`가 같은 값을 사용합니다. 값이 없으면
`예시 학원`과 글자 로고로 보이고, 번호·주소·카카오 링크·학원 그림은 숨깁니다.

| 변수 | 용도 | 비어 있을 때 |
| --- | --- | --- |
| `VITE_BRAND_NAME` | 학원명(제목, 로그인, 공개 커리큘럼) | `예시 학원` |
| `VITE_BRAND_SHORT_NAME` | 메뉴·키오스크·안내 문구의 약칭 | 학원명 |
| `VITE_BRAND_CAMPUS_NAME` | 캠퍼스·지점 이름 | 줄 숨김 |
| `VITE_BRAND_LOGO_URL` | 로고 이미지와 파비콘 | 첫 글자 로고 |
| `VITE_BRAND_PRIMARY_COLOR` | 강조 색 `--brand` | 제품 기본 주황 |
| `VITE_BRAND_PHONE` | 보호자 화면 대표번호 | 전화 버튼 숨김 |
| `VITE_BRAND_KAKAO_URL` | 보호자 화면 카카오 채널 | 카카오 버튼 숨김 |
| `VITE_BRAND_ADDRESS` | 주소 | 줄 숨김 |
| `VITE_BRAND_PUBLIC_ORIGIN` | 공개 주소 | 사용 안 함 |
| `VITE_PYTHON_PRACTICE_ORIGIN` | 학생 외부 교안의 Python 연습 바로 로그인. 연습 서비스의 캠퍼스 로그인 배포와 학생 계정 연결 준비가 끝난 뒤에만 API와 동일한 HTTPS origin을 마지막 슬래시 없이 지정한다. 비우고 다시 빌드하면 원래 링크로 복구한다. | 비활성 |
| `VITE_BRAND_LEARNING_SITES` | 등록된 HTTPS 외부 교안의 호스트별 아이콘 경로. 기존 고정 링크는 전환 전에 교안 → 외부 교안 등록에서 주소와 공개 범위를 저장한다. 설정만으로는 노출되지 않는다. | /favicon.ico |
| `VITE_BRAND_ASSET_BASE_URL` | 학원 그림의 기준 주소 | 그림 없이 표시 |

`VITE_BRAND_ASSET_BASE_URL` 아래에는 `images/lessons/celebration.png`(전체 정답 축하 그림),
`images/curriculum/3in_all.png`(공통 입문 도구 그림), `images/curriculum/scratch.png`·`entry.png`·`codiny.png`
(도구 로고)를 둡니다. 저장소에는 이 그림들을 두지 않습니다.

공통 HTTP transport는 `src/shared/api`에 있습니다. 로컬에서는 `.env.example`을 참고해
`VITE_API_BASE_URL`을 설정합니다. 값이 없으면 같은 origin의 `/api`를 사용합니다.

- page와 feature에서 `fetch`를 직접 호출하지 않고, 도메인 repository가 공통 client를 사용합니다.
- client는 JSON 요청·응답과 `204`/`205` 무본문 응답을 지원합니다.
- 모든 요청에 `x-request-id`를 보내며 서버가 반환한 ID를 응답과 오류에 보존합니다.
- `401`, `403`, 입력 검증, 서버, 네트워크, 시간 초과, 호출자 취소 오류를 `ApiError`로 정규화합니다.
- 백엔드는 access/refresh token을 JSON으로 반환합니다. 보호 API에는 access token을 Bearer header로 보내고 refresh/logout에는 refresh token을 JSON body로 보냅니다.
- access token은 메모리에만 유지하고, 회전하는 refresh token은 `sessionStorage`에 보관해 새로고침만 복원합니다. 학원 공용 기기에서 브라우저를 닫은 뒤 장기 세션이 남지 않도록 refresh token을 `localStorage`에 저장하지 않습니다.
- 로그인·갱신·로그아웃에는 세션 세대 번호를 적용해 이전 비동기 응답이 로그아웃 뒤 토큰을 되살리거나 새 로그인 토큰을 덮어쓰지 못하게 합니다.
- 직원 계정은 서버 역할 계약에 따라 대시보드와 운영기록을 기본 제공하고, capability가 있을 때만 시간표·출결·학생·교안 화면을 추가로 엽니다.
- 메뉴뿐 아니라 화면의 데이터와 mutation callback에도 같은 capability 경계를 적용합니다. 담당 수업 API 연결 전 실제 강사 대시보드는 공용 fixture roster를 노출하지 않습니다.
- 학생 목록과 상세는 서버 pagination·campus·담당 강사 scope를 사용합니다. 학생, 보호자 관계, 보호자, 수강, 반, 과정, 강사와 단계의 stable ID를 이름 대신 변경 키로 보존합니다.
- 강사는 담당 학생의 마스킹 projection만 읽고 기본정보를 수정하지 않습니다. 관리자와 허용된 직원의 기본정보 저장과 보호자 관계 저장은 별도 API 명령입니다.
- 학생 자격증은 캠퍼스별 종류와 학생별 준비·예정·취득 이력을 분리해 관리합니다. 관리자와 직원은 종류를 관리하고, `STUDENT_RECORDS` 권한이 있는 담당 강사는 담당 학생의 이력만 변경하며 모든 수정·삭제는 서버 version을 사용합니다.
- 강사 capability는 전체 집합 PUT의 DB 응답을 해당 강사에 즉시 반영한 뒤 목록을 다시 조회합니다. 목록 재조회가 실패해도 저장 응답을 다음 전체교체 기준으로 유지합니다.
- 피드백은 학생 이름이 아니라 `enrollmentId + semesterId + phase`로 저장하며, 과정·작성자
  snapshot과 version을 보존합니다. `409` 충돌은 최신 서버 내용을 먼저 보여주고,
  전송 결과 `UNKNOWN`은 성공으로 표현하지 않습니다.
- 전화·카카오톡·대면 같은 별도 연락은 문자 delivery와 구분된 append-only 이력으로
  저장하며, 문자 전송 또는 별도 연락 중 하나가 있으면 해당 학기 단계의 연락 완료로
  집계합니다.
- 운영기록은 서버 pagination과 캠퍼스·담당 범위를 그대로 사용합니다. 관련 학생과 멘션
  계정은 stable ID로 전송하며, 저장·확인 성공 안내는 서버 응답 뒤에만 표시합니다.
- 로그인 세션 권한은 관리자 화면의 PUT 응답으로 추정하지 않습니다. 보호 요청의 `403` 뒤 원 요청을 재시도하지 않고 `/accounts/me`를 한 번 재검증하며, 창으로 돌아올 때도 30초 간격으로 재검증해 서버가 부여·회수한 capability를 메뉴와 요청 범위에 반영합니다.
- 학생 계정 목록·검색·발급·잠금·임시 비밀번호 재발급은 서버의 account/student ID와 version을 사용합니다. 임시 비밀번호는 command 성공 직후 앱 전역의 일시적 창에만 두어 화면 이동 중에도 보존하고, 닫거나 새로고침한 뒤 복원하거나 브라우저 저장소에 남기지 않습니다.
- 관리자 설정에서 캠퍼스 설정 PATCH의 `aiAssist`로 용도·계정별 직전 24시간 한도·월 예산을 저장합니다. `/v1/ai-assist/status`와 `/v1/ai-assist/usage`로 공급자 준비 상태와 한국 시간 이번 달 집계를 확인합니다. 월 예산은 달러당 1,000,000 단위이며 예약액을 포함합니다. 활성화 전 개인정보 처리방침에 AI 처리·국외 이전 고지와 별도 법률 검토가 필요합니다.
- 캠퍼스 운영 설정은 관리자에게만 요청하며 요청 body에 `campusId`를 보내지 않습니다. 미설정 학기 주수와 11주 제안값, 마스킹된 문자 발신번호와 실제 provider 준비 상태를 구분하고 revision 충돌 시 서버 값을 다시 불러옵니다.
- 리포트 템플릿은 관리자 설정 화면에서 초안 블록을 고쳐 게시하고 유형별 캠퍼스 기본·과정 지정 적용 범위를 저장합니다. 게시본은 읽기 전용이며 version 충돌 시 작성 내용을 유지한 채 최신 상태를 다시 읽습니다([API 계약](docs/API_CONTRACTS.md#리포트-템플릿)).
- 진단평가는 초안·게시본을 분리하고 평가와 응시의 서버 version을 보존합니다. 학생 답안은 문항별로 저장하며 정답과 참고 답안을 학생 응답에 요구하지 않습니다. 코드 답안은 브라우저나 서버에서 실행하지 않고 선생님의 수동 검토가 끝난 뒤 최종 점수와 추천 단계를 표시합니다.
- 문자 캠페인은 서버의 캠퍼스·학생·보호자 관계 범위를 사용합니다. 클라이언트가 전화번호 배열이나 캠퍼스 ID를 보내지 않으며 예약, 수신자별 마스킹 결과, 명시적인 실패 재시도와 템플릿 version을 보존합니다.
- 로그인 응답이 최초 비밀번호 변경을 요구하면 업무 requester를 열지 않고 변경 화면만 제공합니다. 변경 성공 후 기존 access/refresh token을 모두 버리고 새 비밀번호로 다시 로그인합니다.
- 쿠키 인증을 사용하지 않으므로 공통 client에 cross-origin `credentials: "include"`를 설정하지 않습니다. 토큰 저장·주입·회전은 세션 계층이 소유합니다.
- 학생·출결 같은 endpoint 계약은 공통 transport에 두지 않습니다.

프론트와 백엔드 origin이 다르면 서버 CORS 설정에서 `x-request-id` 응답 헤더를
`Access-Control-Expose-Headers`에 포함해야 브라우저가 서버 발급 ID를 읽을 수 있습니다.

## 배포

전체 커리큘럼 안내의 정식 주소는 로그인 없는 `/public/campuses/{id}/curriculum`이다. 기존 `/curriculum-guide/`는 빌드 설정 `VITE_PUBLIC_CURRICULUM_CAMPUS_ID`가 있으면 정식 주소로 이동하고, 없으면 새 링크 안내만 표시한다. 전환 정책은 [공개 커리큘럼 안내](docs/PUBLIC_CURRICULUM_GUIDE.md)를 따른다.

프론트는 GitHub 저장소와 연결한 Cloudflare Pages, API는 Cloud Run 배포를
기준으로 준비되어 있습니다. Pages Function이 `/api` 요청을 Cloud Run으로 전달하므로
브라우저에는 백엔드 주소가 포함되지 않고 cross-origin CORS에 의존하지 않습니다.
개발 공유 배포는 Preview와 기본 `pages.dev` 주소를 Cloudflare Access로 보호합니다.
프로젝트 설정, 환경 변수, 배포 순서와 smoke 기준은
[Deployment Guide](docs/DEPLOYMENT.md)를 확인하세요.

Docker 백엔드와 실제 개발 계정의 로그인·새로고침·로그아웃을 함께 확인하려면 백엔드를
실행한 뒤 `VITE_API_BASE_URL=http://127.0.0.1:18080/api npm run dev -- --port 4173`으로
프론트를 열고 다른 터미널에서 `npm run smoke:live-auth`를 실행합니다.

백엔드의 `integration-demo` seed와 시간표 권한 계약까지 확인하려면 #61과 #62가 포함된
백엔드를 실행한 뒤 `npm run smoke:live-schedule`을 실행합니다. 기본값은
`http://127.0.0.1:18080/api`, `young/demo`, `2026-08-17`–`2026-11-17`이며
`API_BASE_URL`, `SCHEDULE_LOGIN_ID`, `SCHEDULE_PASSWORD`, `SCHEDULE_FROM`,
`SCHEDULE_TO` 환경 변수로 바꿀 수 있습니다.

실제 출결 조회 계약은 `npm run smoke:live-attendance`로 별도 확인합니다. 기본값은
`young/demo`와 실행 시점의 한국 날짜이며 `API_BASE_URL`, `ATTENDANCE_LOGIN_ID`,
`ATTENDANCE_PASSWORD`, `ATTENDANCE_DATE` 환경 변수로 바꿀 수 있습니다. 이 smoke는
운영 데이터를 변경하지 않고 오늘 출결의 식별자·집계·페이지 계약만 검증합니다.

학생 상세 화면은 `npm run smoke:live-student-detail`로 확인합니다. 기본값은 `FRONTEND_URL=http://127.0.0.1:5173`이며
시드 보호자 번호는 저장소에 두지 않으므로 `STUDENT_DETAIL_GUARDIAN_PHONE`을 주면 그 값과 정확히 비교하고,
없으면 대표 보호자 정보에 휴대폰 번호 형식이 있는지만 확인합니다.

## CSS 구조

새 페이지와 feature 스타일은 컴포넌트 옆의 `*.module.css`가 소유합니다. 앱 셸도 `src/app/App.module.css`, 공용 상태 배지와 정보 타일도 각 컴포넌트의 Module로 분리되어 있습니다.

전역 진입점은 `src/styles/index.css` 하나이며 다음 순서로만 구성됩니다.

```text
tokens → base → shared components → shared compositions → utilities
```

- `styles/components`: 버튼, 패널, 모달, 편집 필드처럼 여러 도메인이 함께 쓰는 공용 UI
- `styles/compositions`: 교안 작성, 진단 테스트, 수업 기록처럼 여러 형제 컴포넌트가 한 DOM 계약을 공유하는 복합 UI
- `*.module.css`: 한 페이지나 컴포넌트만 소유하는 화면 스타일과 상태

과거의 `src/styles.css`, `refinement.css`/`compatibility.css`는 모두 제거했습니다. 가드레일은 이 파일들이 다시 생기거나 전역 스타일 한 파일이 400줄을 넘으면 실패합니다.

포트폴리오의 실제 파일 업로드·재생과 실행 지원 범위는 [포트폴리오 미디어와 실행 경계](docs/PORTFOLIO_MEDIA.md)를 따른다.

## 문서 안내

커리큘럼 v12의 고정 보드·초안/게시·학생 배치 계약과 보호자 연결 범위는
[CURRICULUM_V12.md](docs/CURRICULUM_V12.md)에 정리했습니다. 병렬 worktree의 브라우저 검증은
`PLAYWRIGHT_PORT=4192 npm run test:e2e`처럼 전용 포트를 지정하면 다른 checkout의 서버를 재사용하지 않습니다.
부모님용 공개 안내는 `/public/campuses/:campusId/curriculum`이며 관리자 초안 저장·게시 후
로그인 없이 열 수 있습니다. 우리 아이의 개인 위치를 포함하는 보호자 인증 연결은 별도 후속 작업입니다.

| 문서 | 역할 |
| --- | --- |
| [LMS 기획서](LMS_기획서.md) | 제품 전체 요구사항 |
| [Product Decisions](docs/PRODUCT_DECISIONS.md) | 이미 결정한 제품 정책 |
| [Frontend Architecture](docs/FRONTEND_ARCHITECTURE.md) | 계층, 상태, 라우팅, 백엔드 경계 |
| [API Contracts](docs/API_CONTRACTS.md) | OpenAPI 소비, DTO·mapper, pagination·오류 계약 |
| [Frontend Conventions](docs/FRONTEND_CONVENTIONS.md) | 네이밍과 구현 규칙 |
| [Design Concept](docs/DESIGN_CONCEPT.md) | 시각 방향과 제품 인상 |
| [Writing Guidelines](docs/WRITING_GUIDELINES.md) | UI 문구와 정보 밀도 |
| [UI Acceptance Protocol](docs/UI_ACCEPTANCE_PROTOCOL.md) | AI 생성 UI의 완료 판정 기준 |
| [AI Workflow](docs/AI_WORKFLOW.md) | 바이브코딩 요청·검토·검증 절차 |
| [AGENTS.md](AGENTS.md) | 코딩 에이전트가 자동으로 따라야 할 규칙 |
| [Contributing](CONTRIBUTING.md) | 이슈, 브랜치, 커밋, PR과 CI 규약 |

## 현재 제한

- 학생 계정의 교안/자료는 서버가 현재 수강 과정·반·단계 범위와 학생 공개 상태로 제한한 목록만 표시합니다.
- 교안 코드 실습의 실시간 튜터링은 담당 강사와 해당 학생만 같은 코드를 편집하며, 접속 인원 표시와
  일시적인 연결 끊김 복구를 지원합니다.
- 출결·학생/보호자·강사 권한·피드백·운영기록·교안·진단평가·문자 캠페인 변경은 서버에 유지되며, 아직 연결하지 않은 일부 운영 데이터만 새로고침 후 초기화됩니다.
- 보호자 전화번호 기반 태블릿 출석은 출결 권한 계정이 `/kiosk` 전용 화면을 열어 사용합니다. 별도 장치 credential은 아직 없으며 현재 로그인 계정의 캠퍼스·담당 범위와 권한을 서버가 다시 검증합니다.
- 실제 문자 발송 공급자는 아직 연결되지 않았습니다. 교안 첨부 파일은 서버가 발급한 제한 시간 업로드 주소로 전송하고, 저장소가 확인한 완료 파일만 교안 단원에 연결합니다.
- 현재 캠퍼스 설정 PUT은 전체교체지만 조회는 문자 발신번호 원문을 반환하지 않습니다. 기존 발신번호를 유지하면서 다른 값만 저장하려면 번호를 다시 입력해야 하며, 입력 없이 번호를 보존하는 PATCH/preserve 계약은 백엔드 후속 개선이 필요합니다. 화면은 마스크를 원문처럼 전송하지 않고 명시적 설정 해제만 `null`로 보냅니다.
- 클라이언트 권한 가드는 UX 방어이며 보안 경계가 아닙니다.

이 제한을 UI에서 성공한 것처럼 숨기지 않습니다. 실제 동작이 없는 버튼은 구현하거나 제거하고, 서버 연결이 필요한 동작은 프로토타입임을 명시합니다.

교안은 연속된 문서 본문과 문제·코딩 탭으로 작성하고 학습합니다. 글자 서식·정렬·표·이미지 자르기를
지원하며 기존 일반·Markdown 편집도 유지합니다. 미완성 제목·문제·정답도 자동 저장하고 현재 계정·캠퍼스의
브라우저 복구 사본을 남깁니다. 준비된 채점 문제를 모두 맞히면 축하하며 페이지 이동은 항상 가능합니다.
챕터의 모든 페이지를 PDF로 저장할 수 있고 정답·코드 채점 기준은 편집 권한 계정이 선택한 경우에만 포함합니다.
Markdown ZIP은 첨부 원본을 보관하지만 새 문서 서식을 완전히 복원하는 백업은 아닙니다.
사용 흐름과 제한은 [교안 편집과 학습 상태](docs/LESSON_AUTHORING.md)를 참고하세요.

## 학생 등록과 계정 전달

학생 관리 → 학생 등록 → 여러 명 등록에서 한 줄에 한 명씩 입력합니다. 빈 행은 건너뜁니다. 전체 정보 → 수정하기에서는 이름, 학교, 학년, 대표 보호자와 결제 연락처, 학생 연락처와 이메일, 비고를 한 번에 수정할 수 있습니다. 수업 배정과 외부 계정은 기존 화면에서 관리합니다.

행별로 순서대로 저장하므로 일부만 성공할 수 있습니다. 완료한 행은 다시 보내지 않습니다. 등록 결과를 확인할 수 없는 행은 학생 목록을 조회한 뒤 누락된 경우에만 새로 입력하세요. 여러 명을 등록한 뒤에는 학생 상세에서 각 계정을 발급합니다.

관리자는 학생 등록 직후 상세의 로그인 계정 영역에서 해당 학생만 발급할 수 있습니다. 최초 반 배정은 등록과 함께 저장되며, 계정 발급이 실패해도 학생을 다시 등록하지 않습니다. 임시 비밀번호 창에서 접속 주소·첫 로그인 안내를 복사해 직접 전달합니다. 이미 발급한 계정은 계정 관리에서 잠금 해제와 비밀번호 재발급을 처리합니다. 변경 이력 보기는 관리자에게 캠퍼스 전체 계정 변경 기록을 페이지 단위로 제공합니다.

계정 관리의 `관리 → 계정 삭제`에서 학생·강사·관리자 로그인 계정을 삭제한다. 대상과 기록 보존 범위를 확인한 뒤 서버 삭제가 성공하면 목록에서 제외된다. 본인 관리자 계정은 삭제할 수 없다. 학생·수강·학습 기록과 강사의 작성 기록은 보존하며, 삭제한 학생 계정은 학생 상세의 로그인 계정 영역에서 새로 발급할 수 있다.

Python 실시간 입력·Tkinter/turtle 실행 화면과 전용 러너 연결은 [교안 실행 세션](docs/LESSON_CODE_SESSION.md)을 참고합니다.

## 공통 UI 스타일

캠퍼스와 Python 학습 서비스는 [공통 인터페이스 스타일](docs/SHARED_INTERFACE.md)의 글자·여백·컨트롤 규격을 공유하며 색상과 업무 화면 구조는 각각 유지합니다.

## AI Studio 학생 로그인

캠퍼스와 Studio가 같은 상위 도메인의 HTTPS 주소를 사용할 때 학생 세션을 공유할 수 있습니다.
캠퍼스 Pages Functions에 `CAMPUS_ORIGIN`과 `STUDIO_ORIGIN`을 경로나 끝 슬래시 없이 설정합니다.
기존 API 프록시를 유지하고, 백엔드의 Studio 연결 설정 및 `STUDENT_SSO_ENABLED`를 먼저 적용합니다.
두 사이트를 `VITE_STUDENT_SSO=true`로 빌드하고 캠퍼스 빌드에 VITE_CAMPUS_ORIGIN을 CAMPUS_ORIGIN과 동일하게 지정합니다. 캠퍼스는 기본 API 경로 `/api`를 사용합니다.
기본값은 꺼짐입니다. 연결을 중단할 때는 양쪽 빌드에서 먼저 끕니다.

캠퍼스에서만 HttpOnly 쿠키를 보관합니다. Studio에는 허용된 학생의 표시 이름과 계정 및 세션 구분값만 전달됩니다.
공유 세션은 최대 2시간이며 한쪽에서 로그아웃하면 다른 탭도 다시 활성화될 때 또는 다음 30초 주기에 확인합니다.
교직원과 임시 비밀번호 계정은 자동 연결하지 않습니다.
