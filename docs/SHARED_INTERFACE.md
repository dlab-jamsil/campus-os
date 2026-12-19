# 공통 인터페이스 스타일

계약 버전: **Campus Interface 1** (2026-11-04)

캠퍼스 운영과 Python 학습은 색상이 다른 같은 제품군이다. 차분한 작업 화면, 읽기 쉬운 한국어, 예측 가능한 조작을 공유한다. 시간표와 코드 편집기의 업무 구조와 정보 밀도는 각 서비스가 소유한다.

## 기준과 변경

이 문서는 캠퍼스 프론트엔드 저장소와 `python-practice`의 `docs/SHARED_INTERFACE.md`에 같은 버전으로 보관한다. 공통 규격 변경은 양쪽 이슈·PR을 연결하고 두 문서와 실제 토큰을 함께 검토한다. 서로의 저장소를 런타임에 읽거나 CSS를 원격으로 가져오지 않는다.

- 캠퍼스 토큰 소유자: `src/styles/tokens.css`. 페이지와 기능은 기존 CSS Module을 유지한다.
- Python 토큰 소유자: `static/base.css`. 화면 규칙은 `auth.css`, `public.css`, `admin.css`, `student/`의 기존 소유 파일에 둔다.
- 제품 정책·접근성·실제 동작이 스타일 제안보다 우선한다. 기존 디자인 문서는 이 계약의 서비스별 적용 방법을 보충한다.

## 공유하는 규격

| 역할 | 공통 토큰·값 | 사용 기준 |
| --- | --- | --- |
| UI 글꼴 | `--font-ui`: system-ui → Apple SD Gothic Neo → Noto Sans KR → Malgun Gothic → sans-serif | 실제 CSS에는 플랫폼 fallback도 포함한다. 코드·교안 본문 전용 글꼴은 유지한다. |
| 본문 | `--text-body: 1rem`, `--leading-body: 1.6` | 입력값과 읽는 본문. 브라우저 글자 확대를 허용한다. |
| 보조 문구·컨트롤 | `--text-body-sm: .875rem` | 레이블과 버튼. 제목은 700, 버튼·레이블은 600을 기본으로 한다. |
| 메타데이터 | `--text-caption: .75rem` | 짧은 메타데이터에 한정한다. 중요한 안내를 작게 숨기지 않는다. |
| 페이지·섹션·소제목 | `--text-title: 1.5rem`, `--text-title-sm: 1.25rem`, `--text-heading: 1rem` | 작업 화면의 위계. 제목 행간 1.35, 기본 자간 0. 공개 소개 페이지의 큰 제목은 별도 용도다. |
| 간격 | `--space-1/2/3/4/5/6/8`: 4/8/12/16/20/24/32px | 레이블–입력 8px, 필드 사이 16px, 패널 내부 20–24px. 조밀한 업무는 같은 스케일의 작은 단계로 조절한다. |
| 컨트롤 | `--control-height: 40px`, `--control-touch-height: 44px` | 기본 버튼·입력 최소 높이. 터치와 인증 폼은 44px 이상. 여러 줄 내용은 높이가 늘어날 수 있다. |
| 모서리 | `--radius-control: 6px`, `--radius-panel: 8px` | 버튼·입력은 6px, 일반 패널은 8px. pill은 상태·필터·티어에 한정한다. |
| 포커스 | `--focus-width: 2px`, `--focus-offset: 2px` | 색상은 각 서비스가 정한다. 키보드 초점은 즉시 보이고 인접 영역에 잘리지 않는다. |
| 반응 | `--motion-fast: 140ms`, `--motion-enter: 180ms`, `--ease-settle: cubic-bezier(.2,.8,.2,1)` | 상태 설명에만 사용한다. 처리·포커스에 인위적 지연을 넣지 않고 reduced motion에서 이동 효과를 없앤다. |

## 서비스가 유지하는 것

색상값, light/dark 테마, 로고, 코드 구문 강조와 에디터 동작은 서비스별이다. 색상 토큰 이름을 억지로 바꾸지 않는다. 주 작업·선택·위험 상태라는 **역할**을 같게 적용하되 값은 다를 수 있다. 상태는 색만으로 전달하지 않는다.

캠퍼스는 운영 목록과 시간표의 밀도를, Python은 문제·설명·편집기의 읽기 공간을 유지한다. 같은 스타일은 같은 페이지 배치나 같은 메뉴 개수를 의미하지 않는다. 계정 통합, 서비스 전환 URL과 인증 연동은 별도 제품·API 작업이다.

## 상태와 작업 흐름

- 기본·hover·키보드 focus·disabled·pending을 구별한다. 장식 때문에 정상 조작을 늦추지 않는다.
- 입력 오류는 해당 폼 가까이 두고 안내가 길어져도 버튼이나 인접 필드를 밀어 겹치지 않게 한다.
- 저장 성공은 실제 응답 뒤 알리고 실패하면 입력과 복구 경로를 유지한다.
- loading·empty·error는 서로 다른 상태다. 실제 동작이 없는 성공 안내나 외부 서비스 연결을 만들지 않는다.
- 선택·탭·목록 이동은 기존 URL, 뒤로가기, 초점 복귀 계약을 유지한다.

## 스킬 사용

1. 기존 제품·디자인 문서와 이 계약을 먼저 읽는다. `impeccable`은 시각 위계와 공통 패턴을 정리하는 역할이다.
2. 모션·팝오버·반복 조작 등 구체적인 문제가 있을 때만 `emil-design-eng`를 참고한다. 예제의 확대·등장 애니메이션을 일괄 적용하지 않는다.
3. `web-design-guidelines`로 변경 범위의 접근성·폼·탐색·반응형을 검토한다. 한국어 문구에는 저장소의 작성 기준을 적용한다.
4. `frontend-design`은 새 시각 방향이 필요한 경우, `ui-ux-pro-max`는 특정 UX 조사에 선택적으로 사용한다. `hallmark`의 테마·scaffold를 기존 앱에 자동 적용하지 않는다.

스킬 설치 여부와 무관하게 이 문서와 기존 검증으로 작업할 수 있어야 한다. 스킬은 저장소의 필수 검증이나 전달 범위를 바꾸지 않는다.

## 적용과 검증

공통 foundation과 버튼·패널, 로그인·설정, Python 학습 셸부터 적용한다. 기존 페이지의 전용 스타일은 소유 파일에서 점진적으로 이 계약에 맞추며, 강제 override 파일이나 전면 프레임워크 전환을 추가하지 않는다.

1280×720, 768px 태블릿, 390×844에서 실제 브라우저로 확인한다. 인접 컨트롤의 높이·간격, 긴 한국어, 키보드 포커스, 200% 글자 확대와 reduced motion을 함께 확인한다. Python은 light/dark 모두 확인한다. 스크린샷과 실제 geometry 검사에 더해 저장소가 요구하는 기능·DB 검증을 수행하고 mock과 실제 DB 근거를 구분한다.

## 등하원 알림 (#78, backend #468)

오늘 출결에 checkedOutAt(UTC 시각), attendanceNotice와 departureNotice(종류 kind, 상태 status, 실패 건 deliveryId)가 추가된다. 없으면 null이다. canCheckout이 true인 행은 PUT /v1/attendance/enrollments/{enrollmentId}/sessions/{sessionId}/checkout 에 version을 보내고 명단을 갱신한다. 실패 건은 기존 메시지 재시도 권한과 API를 따른다.

백엔드 #468과 V106을 먼저 배포한다. 태블릿은 보호자 조회와 학생 후보 조회에 모두 includeCheckout=true를 보내고 studentName과 과정, 시작 시각을 표시한다. action이 CHECK_IN이면 check-in, CHECK_OUT이면 한 번 더 확인하고 check-out을 호출한다. DONE이면 하원 완료로 표시한다. 같은 응답의 studentKey로 처리한 학생을 제외하고 형제자매를 이어서 선택한다. 입력·선택 중 30초간 조작이 없거나 완료 후 5초가 지나면 초기화한다. 최근 두 건은 가린 이름으로 화면 메모리에만 남긴다.
