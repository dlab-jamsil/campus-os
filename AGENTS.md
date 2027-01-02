# Repository instructions for coding agents

이 파일은 이 저장소에서 작업하는 AI 코딩 에이전트가 항상 따라야 하는 기준입니다.

## 작업 전 읽기

모든 작업:

1. `README.md`
2. `CONTRIBUTING.md`
3. `docs/FRONTEND_ARCHITECTURE.md`
4. `docs/FRONTEND_CONVENTIONS.md`
5. 관련 제품 정책이 있는 `docs/PRODUCT_DECISIONS.md`

UI 또는 문구 변경이면 추가로 읽습니다.

- `docs/DESIGN_CONCEPT.md`
- `docs/WRITING_GUIDELINES.md`
- `docs/UI_ACCEPTANCE_PROTOCOL.md`

바이브코딩 방식의 신규 기능이면 `docs/AI_WORKFLOW.md`도 확인합니다.

## 아키텍처 경계

- 의존성은 `app → pages → features → entities → shared` 방향만 허용합니다.
- URL/메뉴 화면은 `pages`, 사용자 업무는 `features`, 타입과 도메인 설정은 `entities`에 둡니다.
- feature는 다른 feature, page, app을 import하지 않습니다.
- shared는 어떤 도메인 entity도 알지 못해야 합니다.
- page/feature TSX는 350줄 또는 30,000자를 넘기기 전에 분리합니다.
- fixture에서 `typeof`로 UI 타입을 만들지 않고 named domain type을 사용합니다.

## 상태, 세션, 권한

- 여러 화면에서 유지되는 데이터와 변경 명령은 `app/state/useLmsData.ts` 경계를 통합니다.
- 로그인은 `AuthenticatedUser`를 만들며 활성 강사나 학생을 이름으로 하드코딩하지 않습니다.
- 메뉴 노출, 화면 렌더링, 데이터 필터, mutation에서 역할과 담당 범위를 함께 확인합니다.
- 클라이언트 권한만으로 보안을 보장한다고 표현하지 않습니다. 서버 API에서도 같은 권한을 검증해야 합니다.
- 출결·피드백·학생·시간표를 `localStorage`에 authoritative data로 저장하지 않습니다.
- page와 feature에서 `fetch`를 직접 호출하지 않고 도메인 repository가 `shared/api` client를 사용합니다.
- 공통 API client에 도메인 endpoint, 인증 토큰 저장 또는 DTO 추론을 추가하지 않습니다.

## CSS 규칙

- 새 화면/기능 스타일은 소유 컴포넌트 옆의 `*.module.css`에 작성합니다.
- 토큰은 `src/styles/tokens.css`, 진짜 공용 primitive만 전역 CSS에 둡니다.
- `src/styles/components`는 둘 이상의 도메인이 공유하는 primitive, `src/styles/compositions`는 여러 형제 컴포넌트가 동일한 DOM 계약을 공유하는 복합 UI에만 사용합니다.
- `src/styles.css`, `refinement.css`, `compatibility.css` 같은 catch-all 또는 override 파일을 다시 만들지 않습니다.
- CSS Module은 350줄 또는 30,000자를 넘기기 전에 하위 컴포넌트 단위로 나눕니다.
- 전역 CSS는 파일당 400줄을 넘기기 전에 책임 단위로 나눕니다.
- 새 전역 클래스보다 module의 local state 또는 semantic `data-*` 속성을 사용합니다.

## 제품 회귀 금지

- 강사는 본인 담당 데이터가 기본이고 시간표에서는 `내 시간표`와 `전체 시간표`를 모두 볼 수 있어야 합니다.
- 토요일 전담 강사는 토요일 시간표가 기본이며 토요일 보드의 첫 시간 열이 겹치거나 잘리면 안 됩니다.
- 강사는 수업 중 태블릿 미등록 학생의 출결을 직접 설정할 수 있어야 합니다.
- 피드백은 학기, 단계(초·중·마무리), 과정, 작성 강사가 드러나야 합니다.
- 저장/등록/전송 버튼은 실제 상태 변경과 연결합니다. toast만 띄우는 가짜 성공 동작을 만들지 않습니다.
- 권한 없는 URL은 해당 역할의 기본 화면으로 되돌립니다.

## 완료 기준

- 변경에 맞는 Playwright 흐름을 추가하거나 기존 흐름을 갱신합니다.
- `npm run verify`를 통과합니다.
- UI 또는 문구 변경은 실제 브라우저에서 1280×720과 390×844로 렌더링해 확인합니다. `npm run verify` 통과만으로 시각 검증을 대체하지 않습니다.
- 변경한 요소뿐 아니라 같은 행·열의 인접 요소까지 높이, 상단 정렬, 간격, 줄바꿈과 overflow를 비교합니다.
- 레이아웃 회귀 가능성이 있는 정렬·크기 계약은 가능한 경우 Playwright의 실제 bounding box 검증으로 고정합니다.
- 관련 정책이나 구조가 달라졌다면 README 또는 해당 docs도 함께 갱신합니다.
- 사용자가 요청하지 않으면 커밋, push, 배포를 하지 않습니다.

## GitHub 협업

- 공개 이슈·PR·댓글을 작성하거나 수정할 때는 게시 전 `.agents/skills/public-github-review/SKILL.md`에 따라 제목·본문·링크와 첨부 자료를 검토합니다.

- 모든 구현은 이슈와 연결하고, 브랜치는
  `feature|fix|docs|refactor|test|chore/<issue-number>-<slug>` 형식을 사용합니다.
- 커밋과 PR 제목은 `<type>: <summary>` 형식을 사용합니다.
- 부모 목표는 여러 하위 이슈로 나누고, 하위 이슈 하나당 별도 브랜치와 worktree를
  사용합니다.
- PR에 브랜치 번호와 같은 이슈를 `Closes #123` 또는 `Refs #123`으로 연결합니다.
  하위 작업이면 `Part of #<parent-issue-number>`도 적습니다.
- 모든 PR에서 `CHANGELOG.md`를 갱신하고 검증 결과와 위험을 요약합니다.
- UI 변경은 데스크톱·태블릿·접근성과 Playwright 회귀를 확인합니다.
- 자세한 작성과 병합 규칙은 `CONTRIBUTING.md`를 따릅니다.

## 공통 인터페이스 스타일

UI 작업은 `docs/SHARED_INTERFACE.md`의 공통 비색상 규격을 함께 읽습니다. 서비스별 팔레트와 도메인 흐름은 유지하고 기존 토큰·스타일 소유 파일에서 적용합니다. 디자인 스킬은 이 계약과 저장소의 검증·전달 규칙보다 우선하지 않습니다.

- 화면을 구현하거나 리뷰하기 전에 docs/FRONTEND_CONVENTIONS.md 5절에서 기존 컴포넌트와 사용 예를 확인합니다. 별도 구현은 공용 컴포넌트로 충족하기 어려운 동작을 PR에 기록합니다.
- 학생 선택은 단순 드롭다운을 사용하지 않습니다. StudentSearchSelect 또는 검색 가능한 명단을 쓰고 docs/UI_ACCEPTANCE_PROTOCOL.md의 사람·수업 선택 기준을 검증합니다.
