# 프론트엔드 작업 규칙

## 1. 기술 스택

- React
- TypeScript
- Vite
- 화면·기능 스타일은 CSS Modules, 토큰·리셋·앱 셸·공용 UI primitive는 전역 CSS 사용
- 아이콘은 `lucide-react` 사용

## 2. 파일 구조

```text
src/
  app/
  pages/
  features/
  entities/
  shared/
  styles/
```

- `pages`: 메뉴와 URL에 대응하는 화면 조립
- `features`: 사용자가 수행하는 독립 업무
- `entities`: 학생, 강사, 출결 같은 도메인 모델과 설정
- `shared`: 도메인을 모르는 공통 UI와 유틸리티
- 상세 의존성 규칙은 `FRONTEND_ARCHITECTURE.md`를 따른다.

## 3. 네이밍

- 컴포넌트: `PascalCase`
- 함수와 변수: `camelCase`
- 타입: `PascalCase`
- CSS Modules key: `camelCase`
- 공용 전역 CSS class: `kebab-case`
- 반 데이터는 `ClassGroup`으로 부른다.
- 학기는 `Term`, 쉬는 주간은 `TermBreak`, 학생 공개 교안/자료는 `LessonMaterial`로 부른다.

## 4. UX 용어 규칙

- `강의 개설` 대신 `반 만들기`를 사용한다.
- `강의`보다 `수업`, `시간표`, `수업 타임`, `공지`, `교안/자료`를 우선 사용한다.
- `진행 중인 반`이라는 표현은 피하고, `토요일 수업`, `수업 시간표`, `강사별 배정`을 사용한다.
- 교안/자료 관리는 학생 공개 자료실 성격으로 표현한다.
- 모든 수업이 교안을 반드시 연결해야 하는 것처럼 보이지 않게 한다.
- 대시보드에는 전체 출석부를 넣지 않고, 오늘 미도착·결석·문자 실패처럼 확인이 필요한 출결만 요약한다.
- `결제 관리`는 후속 기능으로 메뉴에서 숨긴다. 기존 직접 URL의 권한·준비 상태 안내는 유지하며 임시 결제 데이터를 표시하지 않는다.
- 학기 관련 문구에는 `11주`, `시작일`, `쉬는 주간`, `예상 종료일`을 명확히 쓴다.

## 5. 컴포넌트 원칙

새 UI를 만들기 전에 [공용 UI](../src/shared/ui)와 해당 기능의 사용 예를 검색한다. 먼저 기존 컴포넌트를 쓰고 필요한 동작이 빠졌다면 공용 동작과 화면별 데이터 처리를 구분해 확장한다. 별도 구현이 필요할 때는 PR에 기존 컴포넌트로 처리하기 어려운 동작을 적는다.

| 사용자 작업 | 먼저 확인할 컴포넌트 | 선택 기준 |
| --- | --- | --- |
| 검색어로 목록 좁히기 | [SearchField](../src/shared/ui/SearchField.tsx) | 검색어 지우기와 입력 초점 복귀를 공유한다. |
| 대회·자격증 기록에 한 명 지정 | [StudentRecordPicker](../src/features/student-records/StudentRecordPicker.tsx) | 서버 검색 후 선택한 학생을 고정하고 변경 버튼을 제공한다. |
| 담당 명단에서 한 명 선택, 학생 필터 | [StudentSearchSelect](../src/shared/ui/StudentSearchSelect.tsx) | 동명이인 표시와 전체 해제를 공유한다. 단순 드롭다운은 쓰지 않는다. |
| 수업이나 긴 목록에서 하나 선택 | [SearchableSelect](../src/shared/ui/SearchableSelect.tsx) | 학생 검색도 이 입력의 한글 조합, 초점, 키보드 이동, 재시도를 공유한다. |
| 여러 학생 포함·제외 | [MessageTargetPicker](../src/pages/messages/MessageTargetPicker.tsx) 등 해당 기능의 명단 | 검색과 선택을 분리한다. 여러 명을 연속 배정하거나 본문에 학생을 언급할 때는 해당 편집 동작을 유지한다. |
| 짧은 고정 선택지, 일반 입력 | [FormControls](../src/shared/ui/FormControls.tsx), SegmentedControl | 학생 상태처럼 값이 한정된 조건에 사용한다. |
| 화면 전환, 목록 이동, 상태 표시 | PageTabs, Pagination, StatusBadge, AsyncStateNotice | 기존 키보드 조작과 읽기 순서, 오류 복구 방식을 확인한다. |

- 같은 형태가 2회 이상 반복되면 컴포넌트로 분리한다.
- MVP 프로토타입 단계에서는 과한 추상화를 피한다.
- 화면 상태는 페이지가 unmount되어도 유지되어야 하면 `App` 또는 도메인 store가 소유한다.
- 저장, 등록, 수정, 확인 버튼은 실제 상태 변경에 연결한다. 기능이 없다면 비활성 상태와 이유를 표시하거나 제거한다.
- 화면 이동은 공용 `UnsavedChangesProvider`에서 차단한다. 인라인 편집기는 `useUnsavedChanges`에 변경 여부를 등록하고 편집 영역의 `onFocusCapture`에 `rememberField`를 연결한다. 내용을 잃는 대상 전환은 `confirmDiscard`의 두 번째 인자로 결과에 맞는 본문과 확인 버튼 문구를 전달한다. 생략하면 창 닫기 문구를 쓴다. 화면 이동과 새로고침은 작성 중인 편집기가 하나라도 있으면 막지만, `useUnsavedChanges`가 돌려주는 `confirmDiscard`는 그 편집기의 변경 여부만 보고 확인한다. 직접 초안을 갖지 않고 하위 편집기를 바꾸거나 닫는 상위 화면(보드, 탭, 오류 복구)은 `useDiscardConfirmation`으로 열린 편집기 전체를 확인한다.
- 작성 창은 `shared/ui/DraftModal`에 저장할 입력값을 전달하고 하단 취소에는 `DraftCancelButton`을 사용한다. 변경 시 닫기 전에 확인하며 저장 성공 시에는 직접 닫는다. 별도 이탈 확인이 있는 편집기에는 중복 적용하지 않는다.
- 모달은 `shared/ui/Modal`을 사용해 ESC 닫기, 포커스 복귀와 배경 스크롤 잠금을 공유한다.

## 6. CSS 규칙

- 색상, radius, focus ring 같은 핵심 값은 `styles/tokens.css`에서만 선언한다.
- 페이지와 기능 컴포넌트는 같은 폴더의 `*.module.css`를 직접 소유한다.
- 한 CSS Module은 350줄을 넘기지 않고, 넘기기 전에 하위 컴포넌트 단위로 나눈다.
- catch-all `styles.css`나 뒤에서 덮는 `refinement.css`/`compatibility.css`를 만들지 않는다.
- 둘 이상의 도메인이 공유하는 UI만 `styles/components`, 형제 컴포넌트가 같은 DOM 계약을 공유하는 복합 UI만 `styles/compositions`에 둔다.
- `:global`은 공용 primitive와 결합해야 할 때만 제한적으로 사용한다.
- 텍스트 입력·select·textarea의 높이(`--control-height`), 테두리(`--control-border`), 모서리, 배경, 비활성 상태는 `styles/base.css`의 `:where()` 기준이 소유한다. Module에는 너비·간격과 의도적으로 다른 밀도(예: 시간표 칸 안의 편집, 900px 미만의 44px 터치 높이)만 적는다.
- 한 줄 select의 화살표는 `styles/base.css`가 `--select-chevron`으로 그린다. Module에서 select 배경을 바꿀 때는 `background` 축약 대신 `background-color`를 쓰고, 어두운 표면은 `--select-chevron: var(--select-chevron-on-dark)`로 바꾼다. 라디오·체크박스는 선택 카드 테두리와 같은 `--brand` accent를 쓴다.
- radius는 기본 8px 이하로 사용한다.
- 목록 필터 토글은 `shared/ui/FilterChip`을 쓴다. pill 모양은 상태 배지와 이 필터 칩에만 쓴다.
- 레이아웃은 `grid`와 `flex`를 우선 사용한다.
- 모바일에서는 사이드바가 상단 메뉴처럼 접히도록 한다.
- 카드 내부 텍스트가 버튼이나 다른 UI와 겹치지 않게 min-width와 responsive grid를 함께 쓴다.
- viewport width 기반 폰트 크기 계산은 사용하지 않는다.
- letter-spacing은 기본 0을 유지한다.

## 7. 접근성

- 관리 화면의 주 작업은 먹색 `primary-button`에 아이콘과 작업 이름을 함께 표시한다. 좁은 화면에서도 이름을 유지한다.
- 행마다 반복하는 아이콘 버튼은 `label`에 대상과 작업을 함께 적는다. 수업 명단 편집은 수업명과 요일·시각, 출결 상세는 학생 이름으로 구분한다.
- 아이콘 버튼은 닫기, 복사, 새로고침, 순서 이동, 반복 목록의 수정처럼 위치와 아이콘만으로 뜻이 분명한 보조 작업에만 사용한다.
- 저장, 등록, 제출, 게시, 발송, 상태 변경, 삭제 확인처럼 결과가 크거나 의미가 문맥에 따라 달라지는 작업은 텍스트 버튼을 유지한다.
- 공용 아이콘 버튼은 `shared/ui/IconButton`을 사용하고 `label`을 반드시 전달한다. IconButton은 마우스 호버와 키보드 포커스(`:focus-visible`)에서 `label`과 같은 툴팁을 보이고 Esc로 닫는다. 네이티브 `title`은 쓰지 않으며, 단축키처럼 문구가 다를 때만 `tooltip`을 넘겨 `aria-describedby`로 연결한다. 390px 폭에서는 터치 영역이 44px이다. 링크는 텍스트를 우선하며, 공간 제약으로 아이콘만 쓸 때는 `aria-label`과 `title`을 함께 둔다.
- 페이지·창 수준의 탭은 `shared/ui/PageTabs`(밑줄 탭) 하나만 쓴다. 방향키·Home·End 이동과 roving tabindex는 PageTabs가 맡고, 같은 영역 안의 보기 전환은 `SegmentedControl`을 쓴다. 다만 교안 편집 방식(문서·일반·MD)처럼 연결된 패널의 내용을 바꾸는 영역 안 모드 전환은 `features/lessons/LessonEditModeSwitch`처럼 세그먼트 모양의 `tablist`로 만든다. `SegmentedControl`은 `role="group"`과 `aria-pressed` 버튼이라 탭과 패널 연결(`aria-controls`·`tabpanel`)과 방향키 이동을 표현하지 못하기 때문이다. 보이는 글자와 접근성 이름이 다르면 옵션의 `ariaLabel`, 탭마다 패널을 두지 않으면 `controls`로 공유 영역 id를 넘긴다. 시간표 보기·문자 탭처럼 다시 찾아올 화면 상태는 주소 query에 남겨 뒤로 가기와 새로고침에서 복원한다. 탭 줄은 항상 한 줄·왼쪽 정렬이며 `space-between`이나 줄바꿈으로 펼치지 않는다. 넘치면 가로 스크롤과 넘치는 쪽 가장자리 흐림(`data-more-start`·`data-more-end`)으로 더 있는 탭을 알리고 활성 탭을 흐림 폭 안쪽으로 스크롤한다. 좁은 패널에서는 화면 모듈이 `--page-tab-gap`만 줄인다. 글꼴 폭은 OS마다 다르므로 픽셀 너비를 가정하지 않는다. 긴 라벨에는 옵션의 `shortLabel`을 주면 PageTabs가 실제 폭을 재서 전체 라벨이 8px 여백과 함께 들어가지 않을 때만 짧은 라벨(`data-compact`)로 바꾸고, 접근성 이름은 전체 라벨(숫자 배지가 있으면 개수 포함)로 유지한다. 음성 제어로 보이는 글자를 불러 고를 수 있도록(WCAG 2.5.3) 짧은 라벨은 전체 라벨 안의 글자만 쓴다(`포트폴리오`→`작품` 금지, `기록·상담`→`기록` 허용). 이 규칙을 어기면 PageTabs는 짧은 라벨을 쓰지 않고 개발 모드에서 오류를 남긴다.
- 아이콘은 `lucide-react`만 사용하고 버튼 안에 이모지 문자를 아이콘처럼 넣지 않는다.
- 검색 입력에는 명시적인 접근성 라벨을 둔다.
- 색상만으로 상태를 구분하지 않고 상태 텍스트를 함께 표시한다.
- 개수 배지는 0이면 표시하지 않는다. 메뉴 항목에는 가장 급한 건수 배지 하나만 보이고, 나머지 건수는 화면 낭독용 이름에 남긴다.
- 조회 오류는 `shared/ui/AsyncStateNotice`에 `onRetry`를 넘겨 배너 안에 재시도와 `오류 정보 복사`를 함께 둔다. 배너 밖에 단독 `다시 불러오기` 버튼을 두지 않는다. 연습 모드 같은 페이지 안내는 `shared/ui/InlineNotice`의 얇은 띠(아이콘+한 줄)를 쓴다.
- 터치 대상은 최소 40px 이상을 유지하고, 모바일의 주요 작업은 가능하면 44px을 확보한다.

## 8. 화면 밀도와 위계

- 전역 상단 제목 아래에서 같은 뜻의 제목, eyebrow, 장식 아이콘을 다시 반복하지 않는다.
- 설명 문구는 사용자의 다음 판단에 필요한 내용만 한두 문장으로 쓴다. 제품의 가치를 홍보하는 문구는 운영 화면에 넣지 않는다.
- 단일 목록을 카드 격자로 바꾸지 않는다. 반복 데이터는 행, 표, 분할 보기 중 비교에 적합한 형태를 선택한다.
- 한 영역에서 주요 작업은 하나만 강하게 표시하고, 보조 작업은 일반 버튼·아이콘 버튼·더보기 순으로 낮춘다.
- 카드 안에 상태 카드나 안내 카드를 다시 중첩하지 않는다. 구분이 필요하면 여백과 구분선을 먼저 사용한다.

## 9. 라우팅과 테스트

- 메뉴 이동은 `app/navigation.tsx`의 경로 정의와 React Router를 사용한다.
- 새 화면은 직접 URL 진입과 브라우저 뒤로가기를 지원한다.
- 로그인 결과는 역할 문자열이 아니라 사용자 ID와 담당 범위를 가진 세션 객체로 전달한다.
- 핵심 업무 흐름은 `tests/e2e`에 Playwright 테스트를 추가한다.
- 변경 완료 전 `npm run verify`를 통과시킨다.
- 브라우저 테스트는 고정 대기나 시간 제한 늘리기 대신 화면 상태(본문 표시, `data-media-state`, 이미지 `complete` 등)를 단계별로 기다린다. 교안 이미지는 `tests/e2e/support/lesson-media.ts`의 `expectLessonImageLoaded`를 사용한다.
- 불안정한 테스트는 CI와 같은 `--workers 2`로 `--repeat-each 10` 이상 돌려 재현과 수정을 확인한다. CI 설정의 `retries: 0`은 유지한다.
- 화면 전환 직후에는 바뀐 화면의 고유 요소(예: `학생 프로필 탭`)가 보일 때까지 기다린 뒤 조작한다. 라우터는 다음 화면을 transition으로 그리므로 그 사이 이전 화면도 조작할 수 있다. `isVisible()`처럼 기다리지 않는 확인으로 분기하기 전에도 대상 화면이 그려졌는지 먼저 기다린다.
- 색·테두리 같은 계산된 스타일은 `page.emulateMedia({ reducedMotion: "reduce" })`로 전환 효과를 끈 뒤 기대하는 토큰 값과 비교한다.
- 테스트의 화면 캡처 경로는 `tests/e2e/support/review-capture.ts`의 `reviewCapture()`로 만든다. 평소에는 `test-results/review-captures/`에 쓰고, 커밋할 리뷰 캡처는 `REVIEW_CAPTURE=1`(또는 각 spec의 전용 캡처 변수)로 켤 때만 `docs/reviews/`에 쓴다.
- 화면 lazy import는 `shared/lib/lazy-with-retry.ts`의 `lazyWithRetry`를 쓴다. 모듈 요청이 한 번 실패하면 0.3초 뒤 한 번 더 받고, 두 번째도 실패하면 기존 `화면을 불러오지 못했어요` 안내를 보인다. `npm run arch:check`가 `React.lazy` 직접 호출을 막는다.
- 워커(`new Worker(new URL(...))`)에서만 쓰는 패키지는 `vite.config.ts`의 `optimizeDeps.include`에 넣는다. 빠지면 개발 서버가 테스트 도중 의존성을 다시 묶는다.

## 10. 데이터 방향

- 결제 데이터는 별도 도메인 계약을 확정하기 전까지 정식 모델로 넣지 않는다.
- 학생에는 `paymentMemo` 정도의 간단 메모만 허용한다.
- 반 일정은 `Term.startDate`, `Term.defaultWeekCount`, `TermBreak[]`를 기준으로 계산하는 방향을 유지한다.
- 교안/자료는 여러 반에서 재사용할 수 있지만, 반 운영의 필수 조건으로 두지 않는다.
- 교안/자료에는 학생 공개 여부, 연결 반, 업로드한 강사, 파일 또는 링크 정보를 둔다.
- page와 feature에서 `fetch`를 직접 호출하지 않는다. 도메인 repository를 거쳐 `shared/api`의 공통 client를 사용한다.
- API 경로, 요청·응답 DTO 변환은 도메인 repository가 소유하며 공통 client에 특정 endpoint를 추가하지 않는다.
- `ApiError.details`는 검증되지 않은 서버 데이터이므로 그대로 화면에 출력하지 않는다.

## 11. 작업 전 확인

새 화면이나 기능을 만들기 전 다음 문서를 먼저 확인한다.

- `LMS_기획서.md`
- `docs/DESIGN_CONCEPT.md`
- `docs/FRONTEND_CONVENTIONS.md`
- `docs/WRITING_GUIDELINES.md`

## 12. MVP 우선순위

1. 대시보드
2. 학기 관리
3. 시간표
4. 학생/학부모 관리
5. 문자 발송
6. 교안/자료
## 페이지 제목과 작업 버튼

- 전역 상단 제목은 현재 페이지명을 한 번만 표시한다.
- 콘텐츠의 첫 섹션에서 전역 제목을 그대로 반복하지 않는다.
- 내부 제목은 `발송 기록`, `상담 파이프라인`처럼 페이지 안의 구체적인 영역을 구분할 때만 사용한다.
- 페이지 대표 작업 버튼은 전역 상단에 한 번만 둔다. 같은 `추가`, `등록`, `작성` 버튼을 첫 패널에 반복하지 않는다.
- 상세 화면에서는 선택한 학생명, 교안명, 테스트명처럼 현재 객체를 식별하는 제목을 사용할 수 있다.

## 오류 안내와 수명

- 저장 전 알 수 있는 입력 오류는 해당 입력칸의 안내와 `aria-invalid`·`aria-describedby`로 연결합니다. 여러 페이지를 한 번에 저장하면 첫 오류가 있는 페이지·탭·입력칸으로 이동합니다. 오류가 있는 초안을 임의로 지우거나 정상 저장으로 표시하지 않습니다.
- 변경 명령의 400/422, 409, 404 등은 작업을 수행한 폼·모달·행에서 설명합니다. `useActionFeedback` 또는 기존 지역 오류 상태를 사용하고 Promise rejection을 빈 catch만으로 숨기지 않습니다. 서버 `details`를 그대로 렌더링하지 않습니다.
- 서버·연결·시간 초과·잘못된 응답·인증/권한 예외는 화면 하단의 닫을 수 있는 토스트로 안내합니다. 실패 토스트는 자동으로 사라지지 않으며 수정·재시도·화면 이동 시 해제합니다. 열린 모달 또는 해당 작업 영역에서 복구 방법을 안내한 실패는 토스트를 중복 표시하지 않습니다. 지역 상태에서 직접 안내할 때는 `feedback.handled(cause)`로 해당 명령의 전역 안내를 해제합니다. 확인이나 선택이 필요하지 않은 실패로 새 모달을 띄우지 않습니다. 조회 실패는 해당 조회 영역의 재시도 동작을 유지합니다.
- 공통 명령 오류는 새 명령 시작 시 해제하며, URL 이동과 모달의 열기·닫기는 표시 세대를 변경합니다. 이전 세대에서 시작한 실패는 새 작업에 표시하지 않습니다. 취소는 실패 토스트에 올리지 않습니다. 실제 서버 요청 취소/데이터 반영과 오류 표시 수명은 별개입니다.
- 모달의 입력 변경 시 오류 해제는 입력의 `onChange` 이후 버블 단계에서 수행합니다. capture 단계에서 외부 저장소를 갱신하면 제어 입력이 이전 값으로 돌아갈 수 있습니다.
- 안내는 사용자가 하려던 일, 입력 보존 여부, 다음 행동을 설명합니다. 응답 형식·JSON·내부 필드명은 화면에 표시하지 않고 진단 정보로만 유지합니다. 완료 여부가 불확실한 시간 초과는 처리 여부를 먼저 확인하도록 안내합니다.
