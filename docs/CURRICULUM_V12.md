# v12 커리큘럼 보드 (#492)

## 구현 전 확인한 시안

2026-12-02 로컬 `reference-v12/screens.html`을 Orca 브라우저로 열어
`a-curriculum`, `a-curriculum-detail`, `a-curriculum-edit`, `a-placement`,
`s-curriculum`, `p-curriculum`, `p-curriculum-detail`을 확인했다.

- PC는 공통 입문에서 위의 AI Studio와 오른쪽 Python으로 갈라지는 공간 배치다.
  AI Studio 2 → M4 점선, Python AI Studio 3 → M4 합류와 아래 데이터 트랙을 보존한다.
- 모바일은 공통 입문 아래 두 열이며 왼쪽 AI Studio·메이커, 오른쪽 Python·데이터로
  이어진다. 연결은 PC와 같은 그래프에서 렌더링한다.
- 11개 원본 ID와 5개 트랙 파스텔을 유지한다. 완료해도 바탕색을 지우지 않고 현재는
  주황 실선, 다음은 먹색 점선, 완료는 문구로 표시한다.
- 현재 과정 요약, 배우는 내용 보기, 카드의 누름 단서와 레벨업 조건 꼬리표·문장을
  유지한다. 상세에서 단계별 주제·목표를 읽은 뒤 같은 과정의 편집을 연다.
- 편집은 카드·상세·단계·시간표·대회·연결 순서다. 초안 미리보기와 학생에게 보이는
  게시본을 분리하며 무동작 과정·트랙 추가 버튼을 두지 않는다.
- 기존 학생 위치와 학습 이력을 지우지 않는다. 배치는 게시된 과정만 사용하고
  저장·게시·배치의 충돌 시 작성 내용을 보존한다.

## 선행 계약

- FE #485: `feature/484-design-foundations`, `555597c07a067a6813ad16ac370dcece5c1214a0`.
  최초 확인한 `42b780b`에서 테스트 분리·정리를 추가한 coordinator 확정 head로 fast-forward했다.
  이 브랜치가 PR base이며 #487의 대시보드 변경을 포함하지 않는다.
- BE #385 (#381): `feature/381-curriculum-api`, `7dac1b287c3e2ae173dc30ce0c33ecfaa4b2b280`.
  실제 `CURRICULUM_BOARD_API.md`, controller, domain record와 application model을 확인했다.
- 보호자 세션·URL 연결은 BE #383 / FE #494가 담당한다. 인증되지 않은 studentId로
  개인 위치를 조회하지 않는다.

## 화면의 판단 기준

학생은 30초 안에 현재 과정과 다음 과정의 조건을 확인하고 배우는 내용을 연다.
관리자는 보드에서 과정을 고르고 내용을 읽은 뒤 초안을 편집한다. 주 강조는 현재 과정의
주황 테두리이며 트랙 색은 분류 정보다. 상세 목표·시간표·대회는 과정을 연 뒤 보여준다.
미게시·미배치·조회 실패를 구분하고 권한 없는 편집·게시 요청을 만들지 않는다.

## 고정 연결과 편집의 범위

coordinator의 2026-12-02 확인에 따라 시안의 연결 탭은 원본 화살표 조회와 LMS 수업·공개
대회 연결을 안내한다. 수업 연결은 시간표 탭, 대회 연결은 대회 탭에서 편집한다.
화살표 추가·삭제·방향·배치는 편집하지 않으며 해당 컨트롤도 제공하지 않는다.
수강 중인 반이 게시된 과정에 연결되면 학생과 보호자, 교직원 화면에 자동으로 표시한다.
수강 과정 목록(`enrolledNodeIds`)과 직접 지정한 현재 과정은 중복을 제거해 모두 표시한다.
시간표의 수업 편집에서 공개 보드의 단계(`curriculumNodeId`)를 지정하면 해당 반에는 과정 기본값보다 우선한다. 기본값을 선택하면 빈 문자열로 수업 지정을 해제한다. 목록에는 수강 중인 단계와 직접 지정한 단계를 구분해 표시한다.
한 학생이 두 과정을 들으면 각 과정에서 한 번씩 찾을 수 있다. 전체 인원에는 한 번만 포함한다.
반 이동이나 종료 시 수강 과정은 다시 조회할 때 갱신하고, 직접 지정한 과정과 이력은 유지한다.
기존 응답에 수강 과정 목록이 없으면 단일 위치를 사용한다.

학생 현재·다음·완료 배치는 별도 API를 사용한다. 다음 과정은 현재의 직접 연결에서만 고른다.
일괄 배치에서는 각 학생의 완료 목록을 유지하고 새 현재·다음과 겹치는 항목만 제외한다.

기존 `/curriculum`은 새 보드, `/curriculum?view=catalog`는 기존 수업 기준정보·로드맵 관리다.
기존 관리 권한과 동작을 보존한다. 학생 `/progress`는 새 보드를 먼저 보여주고, 기존
학습 이력은 접을 수 있는 영역에서 교안 진입과 함께 제공한다. 기존 learning-paths 행을
수정하거나 이름만으로 새 보드 과정에 매칭하지 않는다.

## 확인한 API 계약

모든 경로는 shared API client의 `/api` 아래에 있다. domain repository가 응답을 검증하고,
`useLmsData → useCurriculumBoardState`가 계정·캠퍼스·역할 범위별 조회와 변경을 관리한다.
클라이언트 메뉴와 명령 차단은 사용자 경험을 위한 것이며 서버 권한을 대신하지 않는다.

| Method / path | 요청·응답 및 권한 |
| --- | --- |
| GET `/v1/curriculum/draft` | 관리자; `{revision,publishedRevision,content,layout,bindings}` |
| PUT `/v1/curriculum/draft` | 관리자; `{revision,content,bindings}` → 새 초안. layout은 전송하지 않는다. |
| POST `/v1/curriculum/publish` | 관리자; `{revision,publishedRevision}` → 게시 포인터가 갱신된 초안 |
| GET `/v1/curriculum/history` | 관리자; `{id,action:SAVED\|PUBLISHED,revision,previousPublishedRevision,actorAccountId,changedAt}[]` |
| GET `/v1/public/campuses/{campusId}/curriculum` | 공개 게시본 `{revision,content,layout,linkedContests}`. 개인 배치·bindings·감사 없음 |
| GET `/v1/curriculum/course-map` | 교직원 전용. 게시된 과목별 `{nodeId,title,courseIds:number[]}[]`. 게시 전에는 빈 배열 |
| GET `/v1/curriculum/timetable` | 인증; 게시한 수업 연결의 실제 ACTIVE 반을 투영한 시간표 |
| GET/PUT `/v1/curriculum/students/{id}` | 조회: 같은 캠퍼스 관리자·STUDENT_RECORDS 담당 강사·학생 본인; 변경: 관리자·담당 강사 |
| PUT `/v1/curriculum/students/batch` | `{items:[{studentId,placement}]}`; 1~100명 원자적 변경. 직원에게 배치 UI를 제공하지 않는다. |

`bindings`는 `{nodeId,courseIds:number[],contestIds:number[]}[]`다. UI는 stable ID를 선택하며
한 LMS 수업은 한 보드 과정에만 연결한다. 반 이름·시간을 중복 입력하지 않는다. 시간표 응답은
`nodeId,courseId,courseName,semesterId,startsOn,endsOn,dayOfWeek,startTime,durationMinutes,timezone`이다.
날짜는 YYYY-MM-DD, 시간은 HH:mm:ss, endsOn은 nullable이며 timezone은 캠퍼스 설정이다.
관리자 보드의 수업·교안 탭은 초안 연결, 미리보기의 시간표와 학생 화면은 게시된 연결을 사용한다.
강사는 기본 학기의 담당 수업을 확인한다. 시간표 조회 권한이 없는 직원에게는 게시된 시간 안내를 제공한다.

### 기존 과정 연결 이전

1. 백엔드를 먼저 반영한다. 배포 자체는 데이터를 변경하지 않는다. 관리자가 기존 게시본과 저장된 초안의 차이를 확인한다. 게시하면 초안의 다른 변경도 함께 반영된다.
2. 과정 보드에서 미연결 과정을 연다. 앞뒤 공백, 연속 공백, 영문 대소문자와 유니코드 정규화를 적용한 이름이 양쪽에서 유일하고 운영 중인 미연결 과정만 일괄 연결 후보가 된다. 이름이 다르거나 중복되면 과목을 선택해 기존 과정을 직접 지정한다.
3. 기존 과정이 여러 개 연결된 과목은 그대로 둔다. 한 과정에 속한 반과 교안이 함께 표시된다. 기존 과정이 없는 과목에만 수업 설정을 새로 만든다. 수업 설정 생성과 수업·교안 편집은 보드 게시와 별도로 저장된다.
4. 초안을 저장하고 과목별 수업·교안, 기존 대회 연결을 검토한다. 게시 전에는 이전 게시본이 유지된다. 게시 후 시간표와 기존 학습 단계에서 계산되는 학생 위치를 점검한다. 저장된 학생 배치나 교안 공개 범위는 변경하지 않는다.
5. 잘못 연결된 경우 기존 연결로 되돌린 초안을 저장하고 다시 게시한다. 이전 게시 이력을 삭제하거나 수업과 교안을 재생성할 필요가 없다.

placement는 `{revision,currentNodeId,currentStageIndex,nextNodeId,completedNodeIds}`다.
현재·다음·단계는 nullable, 단계는 0부터, 완료는 빈 배열을 허용한다. 조회에는 studentId,
nullable legacyCurrentStageId와 최근 100건 history가 추가된다. 새 보드 배치 전에는 서버의
기존 이력 projection만 사용한다. 감사 changedAt은 UTC ISO-8601이며 화면은 한국 시각으로 표시한다.
상세의 선택 필드는 명시적인 null을 허용하고 목표·단계 목표는 `[제목, 설명]` 튜플이다.

400은 입력·참조 오류, 401은 세션 경계, 403은 권한, 404는 없는 참조 또는 미게시,
409는 revision 충돌, 500/통신 실패는 저장 실패다. 공개 조회 404만 미게시로 구분한다.
초안·게시 충돌에서는 작성 내용을 유지하고 명시적으로 버린 뒤 최신 초안을 받는다.
배치 충돌에서는 입력을 유지한 채 최신 revision을 다시 받아 확인 후 저장한다.
저장 응답이 성공하기 전에는 성공 안내를 표시하거나 게시본을 변경하지 않는다.

## 보호자 화면 연결 지점

### 바로 공유하는 공개 안내

로그인 없이 `/public/campuses/:campusId/curriculum`을 직접 열고 새로고침할 수 있다.
실제 캠퍼스 ID가 1인 경우 `/public/campuses/1/curriculum`이다. 관리자 보드·게시본 화면에서
현재 캠퍼스의 공개 주소를 열거나 복사한다. 최초에는 **초안 저장 후 게시**해야 내용이 보이며,
게시 전 공개 주소는 준비 중 안내를 제공한다. 이는 운영 배포 완료를 뜻하지 않는다.

이 진입은 인증 App과 세션 복원을 마운트하지 않고 shared anonymous client로 기존 공개
GET만 호출한다. `credentials: omit`, 인증 헤더 없음이며 timetable·학생 위치·초안·bindings를
조회하지 않는다. 학생 이름·현재/다음/완료·미배치 문구도 표시하지 않는다. 카드와 상세는
같은 컴포넌트를 사용하되 인증이 필요한 시간표와 편집 동작은 숨긴다. 임의 student/edit query는
권한이나 조회 범위에 영향을 주지 않는다. 미게시 404와 통신/서버 오류를 구분하고 재시도한다.

### 우리 아이 위치를 포함하는 후속 연결

`features/curriculum-board/CurriculumBoard`와 `CurriculumDetail`은 순수 표시 컴포넌트다.
FE #494는 검증한 보호자 세션이 반환하는 게시본·개인 placement projection을 전달해야 한다.
이 PR은 보호자 세션을 만들거나 임의 studentId로 개인 위치를 조회하지 않는다. 보호자 상세는
`onEdit`을 전달하지 않는다. 개인 세션 없이 볼 수 있는 공개 게시본과 개인 위치를 구분한다.

2026-12-02 추가 전달된 `PARENT_V14_DELTA.md`와 `MERGE_REVIEW.md`를 확인했다.
v14의 보호자 하단 탭은 **홈 / 리포트 / 커리큘럼 / 포트폴리오 / 일정**이다. #492는 개인
보호자 셸·하단 탭을 소유하거나 구현 예제로 제공하지 않는다. #494가 이 탭과 학생 이름을
관리하며 검증한 보호자 projection을 `CurriculumBoard`의 `board`·`placement`에 전달한다.
선택한 node ID는 `onOpen`으로 받아 `CurriculumDetail`을 연다. 보호자 상세에는 `onEdit`을
넘기지 않으며, 보호자 세션의 별도 시간표 계약이 없으면 `showTimetable={false}`를 유지한다.
일반 인증용 timetable/student API를 보호자 세션으로 임의 호출하지 않는다.
리포트·보강 예약·일정은 이번 공개 보드 범위에 추가하지 않았다.
최종 통합 화면과 검증 범위는 [화면 요약](reviews/492-curriculum/REPORT.md)에 남겼다.

## 테스트 자료

`tests/api/fixtures/curriculum-v12.json`은 승인된 로컬 data.js에서 교육 내용·고정 좌표·화살표를
추출했다. 원본 SHA-256은 `895654ba46bb66aaa574aaeb25224b90484cf34eb535580d14db5a1466e71fe8`이다.
원본 임시 시간표는 제외했다. 테스트 계정·시간표·배치는 Playwright mock에서만 사용한다.
제품 코드에 fixture fallback, authoritative localStorage 또는 가짜 저장 성공을 추가하지 않는다.
병렬 worktree 검증은 `PLAYWRIGHT_PORT=4192`처럼 별도 포트를 지정한다. 이 경우 기존 서버를
재사용하지 않고 strictPort로 해당 checkout의 Vite 서버를 실행한다.
