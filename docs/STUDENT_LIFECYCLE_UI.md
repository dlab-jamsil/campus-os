# 재원생 읽기·편집과 상태 변경

## 구현 기준

이슈 #489, 부모 #483. 현재 기반은 FE #485와 #504가 병합된 main
`d34ded4e91dccadc0379f110457e951aa00b8e7c`, API는 BE #387
`790594f12ae7fd76a4c881370be66b1c6818558a`의 controller/DTO 및
`docs/STUDENT_LIFECYCLE_API.md`를 확인했다. FE #485는 병합되었으며 PR base는 main이다.
2026-12-02 위 BE SHA의 `StudentProfileRequest`, `StudentController`, 서비스,
OpenAPI snapshot과 문서를 확인해 기본정보 status 생략 계약을 연결했다.
coordinator가 Java 21 전체 588개·실제 OpenAPI 3개·PostgreSQL 국소 32개 및
snapshot 일치 성공을 전달했다. 이는 BE 검증 근거이며 FE의 실제 서버 통합 검증은 아니다.

로컬 v12의 `a-students`, `a-student-edit`, `a-confirm`, `a-hold`, `a-join`,
`pattern`을 Orca 브라우저에서 직접 렌더링했다. 구현 전에 고정한 특징:

- 검색·학년·상태는 목록 필터다. 선택 행은 옅은 면으로 표시하며 학생 이름에 버튼 장식을 붙이지 않는다.
- 목록 옆 읽기 패널에서 같은 위치의 기본정보 편집으로 전환한다. 상태 변경은 별도 영향 확인을 거친다.
- 퇴원일부터 회차 명단에서 제외한다. API에는 퇴원일 전날을 마지막 수업일로 전달한다.
- 휴원은 시작일·복귀일·자리 유지, 퇴원은 퇴원일과 보존 기록, 합류는 첫 수업 회차를 보여 준다.
- 먹색 탐색·흰 표면·6/8px 모서리를 유지한다. 장식 원과 왼쪽 강조선을 추가하지 않는다.
- 관리자와 허용 직원은 상태를 변경하며 담당 강사는 조회한다. 오류·지연·빈 결과를 성공처럼 표시하지 않는다.

이후 이슈가 참조하는 [v14 기준 문서](https://github.com/dlab-jamsil/dlab-jamsil-campus/blob/70450b34787fca4a6ebd7034469960d68deb9d0c/docs/design/2026-12-v14/IMPLEMENTATION.md)도 확인했다.
위 여섯 화면의 HTML 구간은 보존된 v12와 이 SHA의 v14에서 동일하다.

## 서버 계약

Bearer 인증, `/api` base에 아래 경로를 붙인다. 날짜는 Asia/Seoul의
`YYYY-MM-DD`, 이력 시각은 UTC instant다. 전용 상태 변경 명령은 200 lifecycle을
반환한다. 기본정보 PUT은 200 StudentResponse, 일괄 등록 POST는 기존 등록 결과를 반환한다.

| 요청 | 경로 | 본문 |
| --- | --- | --- |
| GET | `/v1/students/{id}/lifecycle` | 없음 |
| POST | `/v1/students/{id}/pauses` | studentVersion, startDate, returnDate(nullable), holdSeat, reason(nullable), idempotencyKey |
| POST | `/v1/students/{id}/withdrawals` | studentVersion, lastClassDate, reason(nullable), idempotencyKey |
| POST | `/v1/students/{id}/returns` | periodId, version, returnDate(오늘), transfers(enrollmentId/targetClassId), idempotencyKey |
| POST | `/v1/students/{id}/status-cancellations` | periodId, version, idempotencyKey |
| GET | `/v1/academic/classes/{id}/seat-holds?from=&to=` | 날짜 포함 구간, 최대 2년 |
| PUT | `/v1/students/{id}` | 기본정보는 status 생략, 명시 등록·전환은 status=ACTIVE 및 필요 시 confirmRegistration |
| POST | `/v1/students` | 기존 일괄 등록 본문 + firstClassDate |

전용 상태 변경 권한은 ADMIN 또는 STUDENT_RECORDS+SCHEDULE_EDIT STAFF다.
기본정보 편집·일괄 등록은 기존 ADMIN/STAFF 권한을 유지한다. 담당 INSTRUCTOR는
STUDENT_RECORDS로 마스킹 조회만 한다. 범위 밖은 404, 인증 401, 권한 403,
입력 오류 400, 버전·기간·복귀·멱등키 충돌은 409, 서버 오류는 500이다.
사유는 선택이며 최대 500자다. 배열의 빈 값은 `[]`이며 기간의 returnDate/endDate,
failureCode/reason, 이력 actorAccountId/failureCode와 수강 effectiveTo/sourceEnrollmentId는 nullable이다.

시작 포함·복귀 미포함이며 미래 예약은 현재 상태를 바꾸지 않는다. 자동 복귀는 서버의
60초 주기 처리다. 실패 시 휴원을 유지하고 실제 복귀일을 별도로 기록한다. 자리 유지는
경고이며 정원 제한이 아니다. 같은 명령 재시도에는 같은 키와 본문을 유지한다.
퇴원은 기록을 보존하고 재원 복귀만으로 종료된 수강을 되살리지 않는다.

피드백 단계의 dueDate/eligible/SKIPPED는 BE #379에서 추가되었다. 기존 작성·전송 이력은
유지하며 대상 제외를 작성 필요로 표시하지 않는다. FE #496은 이 필드를 이어서 사용한다.

기본정보 PUT의 status 생략/null은 잠금 이후 현재 상태를 유지한다. 저장 직전 GET으로
경쟁을 숨기지 않는다. 정식 등록은 status=ACTIVE+confirmRegistration=true,
대기→재원은 status=ACTIVE를 별도 확인 후 보낸다. 생성 status는 필수다.
초기 대기 등록을 유지하며 휴원은 등록 이후 기간과 영향을 확인하는 전용 액션으로 처리한다.

## 검증과 시안 비교 근거

foundation `06114ef`를 일반 merge의 fast-forward로 반영했다. 알려진 상태 전체
매칭·회귀·디자인 문서·CHANGELOG 네 파일이 바뀌었으며 #489의 미커밋 수정과
캡처는 보존했다. 문구 전체 매칭으로 바뀐 배지 계약에 맞춰 `복귀 확인 필요`는
호출부에서 처리 필요 tone을 명시했다. 앞선 국소 검증 수치는 이 통합 이전의 결과이며 전체 검증으로 승계하지 않는다.

Orca의 로컬 Vite + 테스트 전용 HTTP fixture에서 1280×720, 768×1024,
390×844를 비교했다. 캡처는
작업자 로컬 캡처 폴더(저장소 밖, `students-489/final-d34ded4/`)
아래 `a-students-list-*`, `a-students-read-*`, `a-student-edit-*`, `a-hold-*`,
`a-confirm-*`, `a-join-*` PNG다. 패널/시트, 날짜 입력 정렬, 선택 행,
같은 위치의 편집과 보존 기록 확인을 검사했다. 좁은 화면은 한 패널로 전환하고
등록/휴원 시트는 스크롤하면서 확인 버튼에 접근한다.

시안의 밀도보다 제품의 글자·컨트롤 크기를 우선했다. 40px 기본·44px 모바일 입력,
기존 학생 계정 전달/보호자 연락/학습/전체 정보 보기를 유지했다. 시안의 보호자 링크
폐기·복귀 알림 예약은 이 API 계약에 없으므로 완료 기능으로 표시하지 않았다.

- 통합 후 성공: foundation `06114ef` + #489 수정에서 Node 24 타입 검사와 학생 lifecycle·상태 배지 Chromium 25개(소유 Vite 5189, worker 1). 로그 `/private/tmp/campus-os-489-foundation-06114ef-targeted.log`.
- 통합 전 성공: Node 24 타입·UI·아키텍처 검사, 새 lifecycle API 4개, 학생·연락·계정·일관 흐름 Chromium 65개, 모바일 44px와 200% 글자 확대 1개.
- Chromium은 mock API로 요청/응답·권한별 화면·직접 URL·입력 보존·멱등 재시도·버전 충돌·합류 회차·상태 생략을 확인했다. 서버 권한/DB 보존을 증명하는 검사는 아니다.
- 국소 실행 중 기본 브라우저 바이너리 누락과 공유 4173에서 다른 HTTP 응답/연결 종료를 겪었다. 프로젝트 버전 Chromium을 임시 경로에 설치하고 소유 Vite 5189에서 위 회귀를 재검증했다.
- 전체 첫 실행: Node 24.22.2, `CI=true npm run verify`, Chromium worker 2, 4173. 타입·빌드·가드레일·API 260개 성공, Chromium 622개 성공·4개 실패로 exit 1이다. 로그 `/private/tmp/campus-os-489-verify-06114ef.log`이며 전체 성공으로 보고하지 않는다.
- 보정 후 국소 성공: 아래 네 실패와 인접 모바일 입력 검사를 전용 5189에서 worker 1로 실행해 Chromium 5개 통과했다. 로그 `/private/tmp/campus-os-489-verify-repairs.log`.
- 최종 통합 성공: main `d34ded4`를 일반 merge한 `59b9c7918a2d34a37fe4cfd83a6f34e21cbc5c3a`에서 Node **24.22.2**, `CI=true PLAYWRIGHT_PORT=4173 npm run verify`, Chromium worker 2·retries 0. 타입·빌드·가드레일·API **260개**·Chromium **631개** 모두 성공(exit 0)했다. 이전 네 실패 단언도 이 실행에서 통과했다. 소스는 검사 중 변경하지 않았으며 이후 변경은 검증 문서뿐이다. 로그 `/private/tmp/campus-os-489-verify-d34ded4.log`는 최종 캡처 폴더에도 보존한다.
- 미실행: 운영 API/실제 보호자 문자, FE의 실제 DB 통합. BE #387의 V73 및 서버 배포, 독립 시안·기획 리뷰는 FE 반영 전 의존성이다. 원격 CI는 이 작업에서 조회·대기하지 않으며 coordinator의 후속 확인 대상이다.

### 첫 전체 검사 실패와 보정 근거

| 기존 검사 | 실패 원인 | 보정 후 유지하는 단언 |
| --- | --- | --- |
| `form-control-baseline`의 전체 학년 placeholder | 입력창을 학년 select로 바꾼 업무 계약을 따라가지 못함 | `학년 필터`·`학생 상태 필터`의 role/name으로 찾고 데스크톱 40px·모바일 44px, 테두리·모서리를 그대로 검사 |
| `page-layout-audit` 학생 등록 1280/390 | 오른쪽 시트 진입의 12px translateX 시작 프레임을 측정 | 공통 helper에서 실제 `getAnimations().finished`를 기다린 뒤 기존 화면 경계·overflow 단언을 동일하게 적용; 허용 오차를 늘리거나 애니메이션을 끄지 않음 |
| `ux-249` 보호자 입력 정렬 | 기존 넓은 중앙 모달의 3열 전제가 시트의 2열로 변경됨 | 관계·연락처의 같은 상단 정렬과 비겹침을 검사; 필수 학년/반, 전화번호 오류, Escape 초안 보존은 유지 |

`a-join`은 480px 오른쪽 drawer와 2열 `.fgrid`를 사용한다. 제품에서는 기존 별도
보호자 관계·연락처·메모 입력을 보존하면서 최대 560px 시트의 2열,
520px 이하의 1열로 구성했다. 이는 시안의 보호자 한 줄 표현을 그대로 복제해
기존 등록 데이터를 잃는 것을 피하고 실제 필수 입력을 유지하기 위한 차이다.
인접 필드 정렬·모바일 44px·200% 글자 확대 검사를 삭제하지 않았다.

### main 통합

2026-12-03 coordinator 지시에 따라 `origin/main`의 `f21b9d3`를 일반 merge했다.
통합 merge SHA는 `b14374f45906ea2e20dfd9307871618ad9a98980`이다.
공통 foundation의 squash 이력 때문에 생긴 CHANGELOG·DESIGN_CONCEPT·actions.css
충돌은 승인된 main 계약으로 해결했고, 학생 구현을 재적용하면서 CHANGELOG 양쪽 항목을 보존했다.
33개 기존 작업 파일과 캡처는 보존했다.

`a-students`의 목록 학생 등록 진입만 `button-brand`를 명시한다. `a-join` 등록,
`a-student-edit` 저장, 휴원·퇴원·복귀 확인은 시안의 먹색 버튼을 유지한다.
이후 `origin/main`의 `d34ded4`를 일반 merge한 SHA는
`59b9c7918a2d34a37fe4cfd83a6f34e21cbc5c3a`다. CHANGELOG 충돌의 학생·E2E 안정화 항목을
모두 보존했다. 이 통합 상태에서 위 전체 검증을 완료했다.

새 기본 버튼색의 최종 Orca 캡처 18개와 합류 회차 스크롤 보충 3개를
`students-489/final-d34ded4/`에 갱신했다. 1280×720·768×1024·390×844에서
목록/읽기/편집/휴원/퇴원/등록의 인접 정렬·줄바꿈·overflow와 확인 버튼을 직접 확인했다.
이전 `06114ef` 캡처와 실패 trace는 상위 폴더에 그대로 보존했다.
최종 검증 결과와 전달·배포 경계는 [PR 검증 항목](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/516)에 기록한다.
