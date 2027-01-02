# 프론트엔드 API 계약 관리

## 계약의 기준과 소비 위치

백엔드의 Spring 컨트롤러와 Java response record에서 생성되는 OpenAPI가 wire 계약의
기준이다. 로컬 서버에서는 `http://localhost:8080/api/v3/api-docs`에서 JSON을 확인한다.
`/api`는 서버 context path이고 각 컨트롤러 경로는 `/v1`부터 시작하므로 프론트 요청은
`/v1/...`을 사용한다. 기본 `VITE_API_BASE_URL=/api`와 합쳐 최종 경로가
`/api/v1/...`이 된다.

도메인별 계약은 다음 위치에서만 소비한다.

```text
src/entities/<domain>/api/*-dto.ts       wire DTO와 런타임 parser
src/entities/<domain>/api/*-mapper.ts    화면 도메인 모델과 enum 라벨 변환
tests/api/fixtures/*.json                검토한 백엔드 응답 snapshot
tests/api/domain-contracts.spec.ts       parser와 mapper 계약 회귀
```

공통 HTTP client는 endpoint나 도메인 DTO를 알지 못한다. 페이지와 feature도 DTO를 직접
사용하지 않고, 후속 repository가 parser와 mapper를 거친 도메인 모델만 반환한다.

OpenAPI 전체에서 SDK를 자동 생성해 커밋하지는 않는다. 현재 백엔드가 버전 고정된 OpenAPI
artifact를 배포하지 않기 때문에 생성 결과가 환경마다 바뀌는 문제를 피하기 위한 결정이다.
대신 백엔드 API PR마다 OpenAPI diff를 확인하고, 변경된 DTO·parser·fixture·테스트를 같은
프론트 PR에서 함께 검토한다. 백엔드가 CI artifact를 고정하면 이 결정을 다시 검토한다.

## 현재 화면 조회 계약

### 인증

| 작업 | method와 path | 응답 |
| --- | --- | --- |
| 로그인 | `POST /v1/auth/login` | `TokenResponseDto` |
| 갱신 | `POST /v1/auth/refresh` | `TokenResponseDto` |
| 로그아웃 | `POST /v1/auth/logout` | `204 No Content` |
| 현재 계정 | `GET /v1/accounts/me` | `AccountResponseDto` |
| 최초 비밀번호 변경 | `PUT /v1/accounts/me/password` | `204 No Content` |

`POST /v1/auth/login`은 다섯 번째 로그인 실패로 잠기는 순간부터 잠금 해제 전까지 비밀번호를 구분하지 않고 `401 ACCOUNT_LOCKED`를 반환한다. 잠금 전 오입력은 `401 HTTP_401`을 유지한다. [연동 이슈](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/issues/589)

보호 API에는 access token을 Bearer header로 전송한다. refresh와 logout은
`{ "refreshToken": "..." }` JSON body를 사용한다. token 저장과 회전은 세션 계층이
소유하며 DTO mapper는 저장소를 선택하지 않는다. access token은 메모리에만 두고 회전한
refresh token은 `sessionStorage`에 즉시 교체해 새로고침을 복원한다. 여러 보호 요청의
`401`은 하나의 refresh 요청으로 합치고 한 번만 재시도한다. 재시도 후 `401`은 세션
만료로 처리한다. `403`은 현재 로그인 상태를 유지하고 원 요청을 재시도하지 않지만,
`GET /v1/accounts/me`를 한 번 재검증해 서버에서 회수되거나 부여된 capability를 세션에
반영한다. 창 focus/visibility 복귀 때도 30초 간격으로 같은 재검증을 수행한다.

로그인 응답의 `passwordChangeRequired`가 `true`이면 일반 업무 requester를 만들지 않고
`/change-password`만 표시한다. 변경 요청은 현재 임시 비밀번호와 공백 없는 ASCII 10~72자
새 비밀번호를 보내며, 영문과 숫자를 각각 하나 이상 포함해야 한다. 성공한 `204` 뒤에는
기존 access/refresh token을 모두 폐기하고 새 비밀번호로 다시 로그인한다. 이 상태의 refresh
`403`은 재시도하지 않고 사용할 수 없는 브라우저 refresh token을 제거한다.

### 학생 계정 lifecycle

- `GET /v1/accounts/students`는 `keyword`, `status`, `page`, `size`를 사용하며
  `items`, `page`, `size`, `totalElements`, `totalPages`를 그대로 소비한다.
- 항목의 `accountId`, `studentId`, `version`을 선택과 변경 키로 보존한다. `grade`,
  `lastLoginAt`, `instructorName`은 `null`일 수 있으며 fixture 값으로 채우지 않는다.
- `POST /v1/accounts/students/issue-pending`의 임시 비밀번호는 성공 응답에서 한 번만
  표시한다. `issuedCount: 0`은 정상 빈 결과다.
- `PUT /v1/accounts/students/{accountId}`는 `loginId`, `status`, 직전 조회의 `version`을
  보낸다. `409`이면 목록을 다시 조회해 최신 version을 반영하고 저장 성공으로 표시하지 않는다.
- `POST /v1/accounts/students/{accountId}/temporary-password`도 직전 `version`을 보내고,
  성공 응답의 임시 비밀번호만 앱의 일시적 modal 메모리에 둔다. 목록 재조회나 화면 이동,
  세션 만료가 발생해도 사용자가 명시적으로 닫기 전까지 유지하며 새로고침하면 폐기한다.
- 임시 비밀번호를 반환하는 두 command는 request cache를 `no-store`로 지정한다. 응답을
  query cache, fixture 또는 Web Storage에 복제하지 않는다.
- 모든 endpoint는 `ADMIN`에게만 열며 화면 가드와 별개로 서버의 현재 DB 계정 검증을
  권한 경계로 사용한다.

### 캠퍼스 운영 설정

- `GET /v1/campus/settings`, `PUT /v1/campus/settings`,
  `GET /v1/campus/settings/audits?limit=20`은 모두 `ADMIN` 전용이다. 현재 계정의 검증된
  캠퍼스를 사용하므로 query나 body에 `campusId`를 보내지 않는다.
- 조회의 `semesterDefaults.defaultWeeks: null`은 미설정 상태다.
  `suggestedDefaultWeeks`는 입력 제안이며 저장된 값처럼 화면에 표시하지 않는다.
- `sms.senderNumberMasked`만 표시하고 발신번호 원문, provider credential 또는 secret을
  상태, 로그, 감사 이력에 복제하지 않는다. `ready`는 `senderConfigured`와
  `providerConfigured`가 모두 참일 때만 참인 계약으로 검증한다.
- 알림 정책은 결석(`IMMEDIATE`, `AFTER_CLASS`), 보강(`IMMEDIATE`, `ONE_DAY_BEFORE`),
  피드백(`IMMEDIATE`, `MANUAL`)의 허용 timing을 명시적으로 매핑한다. 비활성 정책은 항상
  `{ enabled: false, timing: "DISABLED" }`로 보낸다.
- PUT은 직전 조회의 `version`을 보내며 `409`이면 canonical GET과 감사 이력을 다시 읽고
  저장 성공으로 표시하지 않는다. PUT 응답은 먼저 화면에 반영하므로 저장 성공 뒤 재조회만
  실패한 경우 저장 실패로 되돌리지 않고 별도의 다시 불러오기 상태를 제공한다.
- 현 백엔드 PUT은 전체교체인데 GET은 발신번호 마스크만 반환한다. 따라서 이미 발신번호가
  설정된 상태에서 다른 운영값만 저장해도 원문 번호 재입력이 필요하다. 프론트는 마스크를
  원문으로 보내거나 빈 값을 보존 의미로 해석하지 않는다. 원문 재입력 또는 명시적인
  `발신번호 설정 해제`만 허용하며, 부분 수정이나 preserve semantics는 후속 백엔드 계약으로
  해결해야 한다.
- 감사 이력은 stable audit/actor ID, 표시 이름 snapshot, revision, 변경 필드 코드와 ISO
  시각만 소비한다. 원문 변경값이나 발신번호를 추정하지 않는다.
- AI 목적(`aiAssist.purposes`, `GET /v1/ai-assist/usage`의 `purposes[].purpose`)은 서버가 새 값을
  추가해도 응답 전체를 버리지 않는다. 알려진 목적(`OPS_ASSISTANT` = `운영 도우미` 포함)만 체크박스로
  보여 주고, 모르는 목적은 저장할 때 켜진 그대로 돌려보내며 사용량 표에서는 `기타 AI 기능` 한 행으로
  합친다(성공률은 요청 수, 삽입률은 성공 건수로 가중). 설정 화면은 모르는 `campusBudgetState`를 소진으로 단정하지 않고
  `월 예산 상태를 확인할 수 없습니다`로 안내한다(작성 도우미 진입은 지금처럼 `EXHAUSTED`로 막는다).

### 리포트 템플릿

백엔드 `docs/REPORT_TEMPLATE_API.md`(dlab-jamsil-campus_backend#514)를 따른다. 화면은 관리자 전용
`설정 → 리포트 템플릿`·`리포트 적용 범위` 탭이다(`/settings?tab=report-templates&template={id}`,
`/settings?tab=report-bindings`).

- `GET /v1/report-templates`, `GET /{id}`, `POST`, `PUT /{id}/draft`, `POST /{id}/publish`,
  `GET·PUT /bindings`는 `ADMIN` 전용이다. 강사의 `GET /resolve`는 리포트 작성기(FE-7)가 소비한다.
- 블록 종류는 10종(`TEXT` 등)으로 고정하고 종류마다 허용된 `config` 속성만 보낸다. 빈 도움말은
  생략하고 `INTERNAL_NOTE`는 항상 `parentVisible: false`다. 블록 `key`는 종류 이름에서 만든
  내부 식별자로 화면에 표시하지 않고, 저장 뒤에도 바꾸지 않는다. 앱이 모르는 블록 종류는 원본을
  그대로 보존해 다시 보낸다.
- 초안 저장·게시는 템플릿 `version`을, 적용 범위 저장은 캠퍼스 단위 `version`을 보낸다.
  `409`이면 최신 상세(또는 적용 범위)를 다시 읽고 작성 중인 내용은 유지한다. 다시 저장하면
  최신 version으로 보낸다. `400`의 `schema.sections[n].…` 경로는 보낸 n번째 블록의 입력칸
  오류로 표시하고 경로 원문은 보여 주지 않는다.
- 게시본과 이전 게시본은 읽기 전용이다. 게시본에서 `새 버전 만들기`는 게시본 schema로 초안을
  저장해 다음 revision을 만든다. 적용 범위에는 게시본이 있는 같은 유형의 템플릿만 고를 수 있다.
- 템플릿 세부 문구는 하드코딩하지 않는다. 예시 구성은 블록 종류 이름을 라벨로 넣은 구조만
  제공한다. 로컬 검증은 `tests/e2e/support/report-template-fixture.ts` 모의 API를 사용한다.

### 시간표

`GET /v1/academic/schedule`

- 필수 query: `from`, `to` (`YYYY-MM-DD`, 최대 93일)
- 선택 query: `scope=mine|campus`, `instructorId`, `search`, `page`, `size`, `sort`
- 허용 정렬: `date,asc|desc`, `courseName,asc|desc`
- `sessionId`, `classId`, `courseId`, `studentId`는 화면 문자열이 아닌 stable ID다.
- `instructorId`와 `instructorName`은 미배정 수업에서, `room`은 강의실 미지정 수업에서
  `null`일 수 있다. 화면은 nullable `room`을 계약 오류로 막지 않고 `강의실 미정`으로 표시한다.
- 날짜는 ISO date, 시각은 초를 포함한 ISO local time으로 검증한다.
- 강사의 기본 `mine` 조회에는 담당 회차와 roster가 포함된다. 강사가 `campus`를 조회하면
  같은 캠퍼스의 전체 회차를 조회하되 모든 roster는 빈 배열이다.
- 화면은 100개씩 모든 페이지를 조회하고 `sessionId`별 실제 회차를 보존한다. 같은 반과
  시간이 반복되더라도 주간 칸 하나로 덮어쓰지 않고 날짜별 항목으로 표시한다.
- `GET /v1/academic/semesters`로 캠퍼스 학기 목록과 `version`을 조회하고, 사용자가 선택한
  학기의 시작일부터 92일 뒤까지를 한 조회 창으로 사용한다. 시간표 조회에는 `semesterId`를
  함께 보내 겹치는 기간의 다른 학기 회차가 섞이지 않게 한다. 오류 상태에서는 같은 학기,
  범위와 scope로 명시적으로 다시 시도할 수 있다.
- `GET /v1/academic/default-semester`로 캠퍼스 기본 시간표 학기를 조회한다. 시간표 화면의 학기
  선택은 현재 화면 조회만 바꾸며, 관리자가 `PUT /v1/academic/default-semester`를 실행했을 때만
  기본값을 변경한다. 대시보드와 학생 배정·상담·메시지 화면은 조회 중인 학기가 아니라 이
  기본 학기의 회차를 사용한다.
- `mine`과 `campus` 결과는 별도로 유지한다. 강사가 전체 시간표를 확인한 뒤 홈으로 돌아가도
  담당 수업 roster가 캠퍼스 범위의 빈 roster로 덮어써지지 않는다.
- 학생과 시간표 권한이 없는 직원은 화면 밖에서 시간표 API를 미리 호출하지 않는다. 강사의
  캠퍼스 범위 roster 비공개와 관리자의 캠퍼스 범위 roster 열람을 UI에서도 구분한다.
- 조회 결과가 0건이어도 시간표 자체를 빈 상태 문구로 대체하지 않는다. 평일은 월–금
  14:00–20:00, 토요일은 10:00–19:00의 기본 운영 슬롯을 먼저 표시하고 실제 회차의 시간대는
  추가 행으로 합친다. 강사별 열도 directory 또는 현재 계정으로 유지해 수업 추가 전 배치 형태를
  확인할 수 있게 한다.

시간표 관리 명령은 아래 계약을 사용한다. 백엔드 구현과 배포 의존성은
[backend#90](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/issues/90)에서 추적하며, 프론트는 요청 실패를 성공으로 대체하지 않는다.

- `POST /v1/academic/classes`는 `semesterId`, `courseId`, `name`, nullable `instructorId`,
  `dayOfWeek`, `startTime`, nullable `room`으로 반을 만든다. 반에는 정원 필드를 두지 않는다.
  성공 응답을 확인한 뒤
  시간표 조회를 갱신하며, 실패나 `409`를 성공으로 표시하지 않는다.
- `GET /v1/academic/classes/{classId}`는 편집할 반의 전체 값과 `version`을 반환한다.
  `PUT /v1/academic/classes/{classId}`는 생성 필드 전체와 직전 `version`을 보내 과정, 반 이름,
  강사, 요일, 시작 시각과 강의실을 수정한다. `409`이면 최신 상세와 시간표를 다시
  확인하게 하고 저장 성공을 표시하지 않는다.
- `GET /v1/academic/semesters`와 `GET /v1/academic/semesters/{semesterId}`는 시간표 선택과
  편집에 사용하는 학기 설정을 반환한다. `PUT /v1/academic/semesters/{semesterId}`는 이름,
  시작일, 제외일, 메모와 직전 `version`을 보내며, 제목 저장 후 목록에도 같은 이름을 반영한다.
- 최초 학기가 없는 캠퍼스에서는 `POST /v1/academic/semesters`로 빈 학기를 만든 뒤 해당 학기를
  즉시 선택한다. 이때 수업 추가는 활성화하고 원본이 필요한 시간표 복제는 생성 전까지 비활성화한다.
- `POST /v1/academic/semesters/{sourceSemesterId}/copies`는 대상 학기의 `name`, `startDate`,
  `excludedDates`, nullable `memo`를 받고 학기와 반·강사 배정을 하나의 transaction으로
  복제한다. 응답은 `{ semester, copiedClassCount }`이며 수강생은 복제하지 않는다. 실패하면
  대상 학기와 반을 모두 rollback해 부분 복제가 남지 않아야 한다.
- 관리 명령은 `ADMIN` 또는 서버가 `SCHEDULE_EDIT` 범위를 허용한 직원만 실행할 수 있으며,
  프론트 메뉴 노출과 별개로 서버가 현재 계정과 캠퍼스 범위를 다시 검증한다.

### 교안/자료 블록

- 프론트의 `LessonCollection`은 수업교안 목차이고 `Lesson`은 목차 안의 챕터다. 문서형
  `Lesson`은 백엔드 `LessonRequest.units`와 같은 순서 경계를 가진 `LessonUnit[]`을 보존한다.
  `DOCUMENT`는 unit이 하나 이상이어야 하며 각 unit의 stable ID, sequence, 제목, 블록과
  첨부 자료를 읽기·편집·저장한다. `EXTERNAL`은 백엔드 계약대로 빈 `units`만 허용한다.
  기존 로컬 fixture와 새 단원 생성 흐름이 루트 `blocks/resources`만 제공하는 경우 repository
  adapter가 이를 sequence 1인 unit 하나로 저장해 단일 unit 입력 호환성을 유지한다.
- `contentSchemaVersion`과 `contentBlocks`는 lesson root가 아니라 각
  `LessonRequest.UnitRequest`에 보낸다. 프론트 도메인 모델의 `blocks`는 mapper에서
  `contentBlocks`로 이름을 바꾼다.
- 모든 블록은 클라이언트에서 생성한 stable `id`와 배열 순서를 보존한다. 지원 블록은
  `heading(level, text)`, `paragraph(text)`, `list(style, items)`,
  `code(language, code, purpose?)`, `output(text)`, `practice(title, body)`,
  `callout(tone, title, body)`, `media(uploadId, alt, widthPercent?, crop?)`,
  `question`, `table(rows, header)`, `divider`다. 알 수 없는 블록이나 schema version을 기본 본문으로
  바꾸지 않고 parser 오류로 처리한다.
- schema 1을 유지하며 블록의 선택 `align`은 `left|center|right`, 문제·코드·실습 안내의 선택
  `tabTitle`은 80자 이하다. 표는 직사각형의 1~100행·1~20열이며 셀 5,000자·전체 100,000자 이하다.
  이미지 `widthPercent`는 정수 20~100이고 `crop`은 원본 안의 백분율 `{ x, y, width, height }`다.
  자르기는 원본 업로드를 교체하지 않는다. 본문 문자열의 굵기·색·12~72px 크기는 기존 서비스 서식 표기를 사용한다.
- 저장은 직전 조회의 revision/version을 보내고 충돌을 성공으로 표시하지 않는다. 초안과
  학생 공개는 별도의 서버 상태 및 공개 범위로 검증하며, 클라이언트 라벨만으로 공개 여부를
  결정하지 않는다.
- 페이지의 선택 필드 `studyOptions`는 `showExercisesImmediately`(기본 false), `openOnReview`, `allowExampleRun`, `allowExampleEdit`(나머지 기본 true)를 함께 보낸다. 생략하면 기존 값을 유지한다. 서버는 실행을 끈 예제와 수정이 금지된 예제의 원본과 다른 코드를 거부한다.
- 기존 페이지 저장은 `PUT /v1/lessons/{lessonId}/units/{unitId}`에 `{ version, unit }`을 보낸다.
  `unit`은 해당 페이지의 ID·sequence·title·contentSchemaVersion·contentBlocks·attachments·
  gradingRules·answerRules를 담으며 응답은 최신 version을 가진 챕터 전체 `Lesson`이다.
  페이지 추가·삭제·순서와 챕터 설정 변경은 기존 `PUT /v1/lessons/{lessonId}` 전체 저장을 사용한다.
  페이지별 요청은 직렬로 실행하고 응답 version을 다음 요청에 사용한다. 늦게 온 응답은 작성 중인 새 입력을 덮지 않는다.
- 페이지·챕터 제목, 본문, 문제·보기·정답의 미완성을 허용한다. 편집과 Markdown 가져오기 모두 작성
  완성도를 저장 조건으로 삼지 않으며 구조·허용 속성·길이·첨부 범위·권한·version 검증은 서버가 계속 수행한다.
  실패한 페이지 초안을 보존하고 다른 기존 페이지의 저장을 계속한다. 브라우저 복구 사본은 계정·캠퍼스·챕터 범위의 보조 저장이며 서버 데이터의 권한 근거가 아니다.
- 파일은 `POST /v1/lesson-attachment-uploads`로 파일명·MIME·크기를 등록한 뒤 응답의
  `uploadUrl`, `uploadMethod`, `requiredHeaders`로 원문을 전송한다. 전송 성공만으로 교안에
  연결하지 않고 `POST /v1/lesson-attachment-uploads/{uploadId}/complete`가 반환한 메타데이터를
  사용해 unit attachment에 `uploadId`를 저장한다. 취소·실패한 업로드는 교안 저장에서 제외하며
  다시 시도할 때 새 세션을 발급한다.
- 문서에서 이미지 삭제를 취소하면 원래 upload ID를 다시 참조한다. 서버에서 연결이 해제된 업로드의 재연결은
  같은 캠퍼스의 원래 업로드 계정과 해제 후 24시간 범위로 제한한다. 복원 불가 오류는 원본 재업로드로 안내한다.
- `GET /v1/lesson-code-runtimes`의 `language`, `mode`, `available`, `failureCode`, `limits`를
  검증해 실행 가능 여부를 결정한다. Python, JavaScript, TypeScript만 `code-runs`에 보내고,
  HTML과 CSS는 script 권한과 외부 통신이 없는 sandbox preview로만 표시한다. readiness 조회
  실패는 교안 본문을 막지 않으며 실행 영역에서 재시도한다.
- 교사용 unit 저장에는 Python 코드 블록별 `gradingRules`를 포함할 수 있다. 각 규칙은 stable
  `blockId`와 비공개 `input`, `expectedOutput` 테스트를 가지며 학생용 교안 응답에는 포함하지 않는다.
- 학생은 `GET /v1/lessons/{lessonId}/progress`에서 단원별 `completionType`, 공개 가능한
  `submissionBlockIds`, `readyQuestionBlockIds`, 시도 횟수와 완료 시각을 읽는다. `submissionBlockIds`는
  비어 있지 않은 테스트가 설정된 코드, `readyQuestionBlockIds`는 제출 가능한 문제 ID만 포함한다.
  미완성 문제와 빈 코드 테스트는 제출·축하 점수에서 제외하며 비공개 정답이나 테스트는 노출하지 않는다.
  준비 상태는 기존 필수 문제의 완료 조건을 다시 정의하지 않는다.
  읽기 단원은
  `PUT /v1/lessons/{lessonId}/units/{unitId}/completion`, 제출형 단원은
  `POST /v1/lessons/{lessonId}/units/{unitId}/submissions`으로 완료한다.
- 객관식·단답형·서술형은 `POST /v1/lessons/{lessonId}/units/{unitId}/answers`에
  `{ submissionId, blockId, answer }`를 보낸다. 미준비 문제는 제출을 비활성화하며 서버도
  `LESSON_QUESTION_NOT_READY`로 거부한다. 준비 ID 필드가 없는 이전 응답은 기존 동작을 유지하는
  호환 처리이므로 새 준비 상태 계약을 제공하는 백엔드를 먼저 반영한다.
- 제출 요청의 `submissionId`는 불확실한 네트워크 실패 재시도 동안 유지하는 UUID다. 프론트는 실행 성공을
  정답으로 간주하지 않고 서버의 `correct`와 `completedAt`을 진도에 반영한다. 페이지 이동은 완료와 무관하다. 원본 코드는 클라이언트
  상태를 벗어나 저장하지 않으며 서버 응답도 비공개 테스트를 노출하지 않는다.
- 교안 repository는 알려진 오류 코드와 승인된 검증 문구만 사용자 안내로 매핑한다. 알 수 없는 서버
  message·details를 그대로 표시하지 않는다. 버전 충돌과 업로드 재연결 실패에서도 작성 내용을 유지한다.
- 문서·자르기·준비 상태 계약은 [백엔드 PR #296](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/pull/296)에 의존한다.
  프론트의 페이지 자동 저장 기반은 [PR #323](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/323)이다.
  백엔드 런타임을 먼저 반영해야 하며 로컬 계약·브라우저 검증은 운영 배포를 뜻하지 않는다.
- 강사만 `GET /v1/lesson-tutoring/lessons/{lessonId}/students`로 교안별 담당 학생 목록 `[{studentId, name, grade}]`을 조회한다. 학년은 비어 있을 수 있다. 시간표 조회 기간에 의존하지 않는다.
- 실시간 튜터링은 `GET/POST /v1/lesson-tutoring/sessions`, 세션별 `tickets`, `end` 계약을 사용한다.
  강사는 현재 담당 수강생만 선택할 수 있고 학생은 본인 세션만 참가한다. 관리자는 세션을 조회·종료할 수
  있어도 코드 연결에는 참여하지 않는다.
- WebSocket은 `/v1/lesson-tutoring/ws`로 연결하며 일회용 ticket을 URL이나 로그에 남기지 않고
  `Sec-WebSocket-Protocol: campus-os-tutoring, campus-os-ticket.{ticket}`으로 전달한다. 편집 내용은 Yjs update,
  접속자 상태는 awareness payload로 교환한다. 연결이 끊기면 새 ticket으로 제한 횟수만 재접속하고 서버가
  반환한 revision/event를 재적용해 미전송 편집을 이어 보낸다.

### 진단평가 작성·응시·검토

- 작성자는 `GET /v1/assessments/manage`의 평가 `version`, 초안 `draft.version`과 불변
  게시본 목록을 보존한다. 생성·초안 전체교체·게시·비활성화는 각각
  `POST /v1/assessments`, `PUT /v1/assessments/{id}/draft`,
  `POST /v1/assessments/{id}/publish`, `DELETE /v1/assessments/{id}?version=...`을 사용한다.
  `409`이면 목록과 검토 대상을 다시 읽고 오래된 입력을 저장 성공으로 표시하지 않는다.
- 학생 목록과 상세는 게시된 활성 평가만 읽는다. 상세 문항은 정답 보기의 `correct`와
  단답·코드의 `referenceAnswer`를 포함하지 않으며 프론트 parser도 이 필드를 요구하거나
  로컬 fixture로 보충하지 않는다.
- 응시 시작 후 문항별 답안은 `PUT /v1/assessments/attempts/{attemptId}/answer`에 문항 유형에
  맞는 필드 하나와 최신 응시 `version`을 보낸다. 제출은 같은 응시의 `/submit`에 최신
  `version`을 보내고 서버가 반환한 `GRADED` 또는 `REVIEW_REQUIRED` 상태만 표시한다.
- 객관식과 자동 단답의 채점은 서버가 소유한다. `CODE`는 항상 `MANUAL`로 저장하고 학생
  답안을 브라우저나 서버에서 실행하지 않는다. 작성자는 `/attempts/reviews`를 조회하고
  `/answers/{questionId}/review`에 배점 이내 점수, nullable 정오 판정과 최신 응시 `version`을
  보내며, 모든 수동 문항 검토가 끝난 서버 응답으로 최종 점수와 추천 단계를 확정한다.
- `ADMIN`, `MATERIALS_EDIT` 직원·담당 과정 강사의 작성/검토 범위와 학생 본인 응시 범위는
  UI 메뉴와 별개로 서버가 현재 DB 계정·캠퍼스·담당 관계로 검증한다.

### 학생 배정

학생 배정 계약과 서버 구현은 [backend#94](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/issues/94)에서 추적한다.

- `GET /v1/academic/classes/{classId}/roster`는 현재 학생 수 `activeCount`, 실제 수강 ID와
  `enrollmentVersion`, 학생 정보 및 적용일을 반환한다.
  `GET .../enrollment-candidates`는 `content` 페이지와
  학생별 기존 활성 수강의 ID/version, 대상 수업 시간 중복 경고를 반환한다.
  관리자에게만 동명 퇴원생 목록 `withdrawnMatches`(studentId, name, grade)와 별도 임시 등록 허용 여부
  `canCreateSeparateTemporary`를 제공한다. 두 필드가 없으면 기존 동작을 유지한다.
  퇴원생이 있으면 자동 추가를 막고, 허용된 동명이인 등록을 확인한 경우에만
  `POST .../temporary-students`에 `confirmNewStudent: true`를 포함한다.
  재등록은 기존 학생 상세에서 처리하며 수강 배정은 별도다.
- 추가는 `POST .../enrollments`, 이동은 `POST .../enrollment-transfers`, 제외는
  `POST .../enrollment-removals`를 사용하며 여러 명은 각 `/batch` endpoint를 사용한다.
  이동·제외는 선택한 `source.enrollmentId`와 `sourceVersion`을 명시해 임의의 다른 수강을
  종료하지 않는다. 모든 명령은 `effectiveDate`, 사유 규칙과 `idempotencyKey`를 지킨다.
- 후보의 `timeConflict`는 저장 차단 오류가 아닌 검토 경고다. 수업 정원이나 초과 경고는
  요청·응답·화면 계약에 포함하지 않는다. 네트워크 오류나 `409`에서는 선택·적용일·사유를
  유지하고 roster와 후보를 재조회한다.
  같은 요청을 다시 확인할 때는 같은 idempotency key를 재사용한다.
- 학생 배정은 정규반에만 적용한다. 보강 회차의 참여자는 기존 보강 관리 흐름에서 변경한다.

### 오늘 출결

`GET /v1/attendance/today`

- 필수 query: `date` (`YYYY-MM-DD`)
- 선택 query: `instructorId`, `startsAt`, `status`, `search`, `page`, `size`, `sort`
- 허용 정렬: `scheduledAt,asc|desc`, `studentName,asc|desc`
- `attendanceId`는 아직 출결 행이 생성되지 않은 `NOT_ARRIVED` 대상에서 `null`일 수 있다.
- 변경 식별자는 이름이나 합친 문자열이 아니라 응답의 `enrollmentId`와 `sessionId`다.
- `checkedAt`은 timezone을 포함한 ISO instant이며 미확인 상태에서는 `null`이다.
- 담당 강사와 보호자 필드는 미등록 상태에서 `null`일 수 있다.
- 보호자 전화번호는 서버가 마스킹한 값만 받는다.
- 화면은 100개씩 모든 페이지를 조회하고, 날짜 변경과 오류 재시도에서도 선택 날짜를
  유지한다.

`PUT /v1/attendance/enrollments/{enrollmentId}/sessions/{sessionId}`

- body는 `{ "status": "NOT_ARRIVED" | "PRESENT" | "LATE" | "ABSENT", "reason"?: string, "expectedVersion": number }`다.
- 변경 키는 오늘 출결 응답의 `enrollmentId`, `sessionId`를 그대로 사용한다. 학생명,
  과정명 또는 화면에서 합친 문자열로 대상을 찾지 않는다.
- 강사는 `ATTENDANCE_MANAGE` capability와 본인 담당 회차 범위를 모두 만족해야 하며,
  서버가 범위 밖 회차의 변경을 `403`으로 거부한다.
- 변경 성공 후 같은 날짜의 오늘 출결을 다시 조회한다. 이 재조회가 출결 화면과 강사 홈
  수업 명단의 공통 invalidation 경계다.
- 변경 응답은 저장된 출결만 확인하며 SMS 성공을 보장하지 않는다. 문자 상태는 재조회한
  `smsStatus`로만 표시하고, `PENDING` 또는 `FAILED`여도 저장된 출결 성공을 취소된 것처럼
  표현하지 않는다.

`PUT /v1/attendance/batch`

- body는 `{ "status": ..., "items": [{ "enrollmentId": number, "sessionId": number, "expectedVersion": number }] }`이며
  `items`는 1~200건이다. 화면은 이미 같은 상태인 학생을 빼고 보낸다.
- 서버는 모든 항목을 한 트랜잭션에서 저장하고, 한 건이라도 거부되면 전체를 되돌린다. 화면은
  409에서는 재조회 후 선택을 해제하고, 다른 거부 응답에서는 선택을 유지한다. 네트워크 단절·5xx에서는 커밋 여부가 불명확하므로
  전체 롤백을 단정하지 않고 최신 명단 재조회를 안내한다. 클라이언트는 200건을 넘는 요청을 나누어 부분 저장하지 않는다.
- 응답은 `{ items, changedCount, unchangedCount }`다. 성공 후 오늘 출결을 한 번 다시 조회하고,
  결석이 관련되면 보강 목록도 다시 조회한다.

- 선택 키는 `(enrollmentId, sessionId)`이며 일반 재조회에서 `attendanceId`가 null에서 값으로 바뀌어도 선택을 유지하며 409 충돌 시에는 명시적으로 해제한다.
- 자동 undo API는 없으며 재변경은 새 mutation이다. 결석으로 만들어진 보강이나 문자 등의 부수 효과까지 되돌린다고 약속하지 않는다.
- BE #392 [PR393](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/pull/393)의
  `46bb90ffef30816a2911299e5317b6fb362d3ed5` `docs/ATTENDANCE_VERSION_API.md`,
  TodayAttendanceItem/AttendanceResult/AttendanceController/AttendanceVersionConflict DTO를 기준으로 연결했다.
- 조회와 변경 결과의 `version`은 행이 없으면 0, 있으면 1 이상이다. FE는 계산하거나 기본값을 넣지 않고
  조회 토큰을 단건 body 및 batch 각 항목의 필수 `expectedVersion`으로 그대로 보낸다.
  BE의 nullable/생략 허용은 구형 클라이언트 호환이며 이 화면에서는 허용하지 않는다.
- 조회/결과의 `inputSource`는 공통 `parseAttendanceInputSource`로 해석한다. 누락/null은 null, KIOSK/INSTRUCTOR/OPERATOR 외의 값은 UNKNOWN으로 보존하며 화면에서는 확인이 필요한 출처로 안내한다. null을 특정 주체로 추정하지 않는다.
  `checkedAt`은 nullable ISO Instant이며 화면은 Asia/Seoul로 표시한다.
- 409 `code=ATTENDANCE_VERSION_CONFLICT`는 `current: [{enrollmentId, sessionId, status, checkedAt, inputSource, version}]`를 반환하며
  batch 전체가 거부된다. FE는 계약에서 허용한 GET 재조회로 현재 상태를 표시하고 선택을 해제한다.
  재조회 실패 시 명단 대신 오류를 표시해 오래된 데이터로 저장하지 못하게 한다. 자동 재시도/덮어쓰기는 없다.
  403/404는 current를 노출하지 않으며 기존 capability/담당 범위 권한을 유지한다.
- BE #393 배포가 선행되어야 한다. 실제 서버/DB 경합 검증은 FE mock 브라우저 검증과 별개다.

### 결석 예정 (#199)

BE [#504](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/issues/504) `docs/ATTENDANCE_PLANNED_ABSENCE_API.md`를 기준으로 `entities/attendance/api/planned-absence-repository.ts`에서 연결한다.

- `GET /v1/attendance/today` 각 항목의 `plannedAbsence {id, reason, createdByName, version}`은 그 회차의 ACTIVE 결석 예정이며 없거나 필드가 없으면 null로 해석한다. 목록 건수와 요약 집계에는 영향이 없다.
- `POST /v1/attendance/planned-absences` body `{enrollmentId, sessionId, reason?}`. 공백 사유는 보내지 않는다(서버 기본값 `보호자 사전 연락`). 201은 새 등록, 200은 같은 수강·회차의 기존 ACTIVE 결석 예정이며 사유를 바꾸지 않는다.
- `DELETE /v1/attendance/planned-absences/{id}` body `{version}`은 조회한 version을 그대로 보낸다.
- `GET /v1/attendance/planned-absences?from&to&studentId&status`는 학생 운영 요약에서 `status=ACTIVE`, 오늘부터 92일 뒤까지(양 끝 포함 93일 상한) 조회한다.
- 409 `PLANNED_ABSENCE_SESSION_PAST`·`_SESSION_CANCELLED`·`_ATTENDANCE_RECORDED`·`_VERSION_CONFLICT`·`_NOT_ACTIVE`와 404(다른 캠퍼스·없는 대상)는 코드별 안내 후 같은 날짜 명단을 다시 불러온다. 403은 권한 안내만 한다. 등록·취소 성공 뒤에도 같은 날짜 명단을 다시 불러와 서버가 붙인 결석 예정을 표시한다.

### 학생·보호자

- `GET /v1/students`는 `keyword`, `status`, `grade`, `instructorId`, `stageId`, `page`, `size`, `sort`를 사용하며 서버가 반환한 page와 `totalElements`를 그대로 표시한다. 강사는 서버가 요청의 `instructorId`를 무시하고 현재 계정의 담당 범위를 적용한다.
- `GET /v1/students/{studentId}`는 역할별 PII projection을 그대로 소비한다. nullable 또는 마스킹 필드를 fixture 값으로 복원하지 않는다.
- 학생, 보호자 관계, 보호자, 수강, 반, 과정, 강사, 진도와 단계 ID를 모두 문자열 domain ID로 보존한다. 동명이인과 이름 변경은 선택·변경 키에 영향을 주지 않는다.
- `PUT /v1/students/{studentId}`는 기본 프로필만 저장하고 `PUT /v1/students/{studentId}/guardians`는 보호자 관계 전체를 교체한다. 기존 보호자 관계는 `guardianId`와 수정할 profile을 보내고, 새 보호자는 nullable `guardianId`와 이름·전화번호를 보낸다. 목록에서 빠진 관계는 삭제되며 전화번호를 보호자 식별자로 사용하지 않는다.
- 보호자 목록은 비어 있지 않아야 하고 대표 보호자가 정확히 한 명이어야 한다. 프론트는 등록 후에도 행 추가와 삭제를 제공하되 이 조건과 이름·휴대전화 형식을 만족한 경우에만 저장한다.
- 강사는 목록·상세 읽기만 가능하다. 관리자와 허용된 직원만 기본정보와 보호자 관계 저장 UI를 받는다.

### 학생 자격증

- `GET /v1/certifications`는 학생 자격증 편집 선택지로 활성 마스터만 조회한다. 관리자와
  직원의 종류 관리 화면은 `includeInactive=true`로 비활성 마스터와 최신 `version`도 함께
  읽으며, 비활성 마스터를 새 학생 이력에 선택하지 않는다.
- `GET /v1/students/{studentId}/certifications?page=0&size=100`은 학생별 이력을 서버
  pagination으로 조회한다. `studentCertificationId`, `certificationId`, 상태, 목표일·취득일,
  내부 메모와 `version`을 이름으로 다시 만들지 않고 그대로 보존한다.
- 학생 이력의 상태는 `PLANNED`, `PREPARING`, `APPLIED`, `ACQUIRED`만 허용한다. `ACQUIRED`는
  `acquiredAt`이 필수이며 다른 상태로 바꾸면 취득일을 `null`로 보낸다. 목표일은 모든
  상태에서 선택 사항이다. 화면에서는 준비 중에만 목표일을 입력하며 다른 상태로
  저장할 때는 기존 목표일을 유지한다. 새 목표일·취득일과 대회 참가일은 한국 날짜 기준 오늘로 채운다.
- 생성은 `POST /v1/students/{studentId}/certifications`, 변경은
  `PUT /v1/students/{studentId}/certifications/{recordId}`, 삭제는 같은 경로의
  `DELETE ?version=...`을 사용한다. `409 CERTIFICATION_VERSION_CONFLICT`이면 최신 목록과
  마스터를 다시 조회하고 이전 입력을 저장 성공으로 표시하지 않는다.
- 자격증 종류 생성·이름 변경·활성 상태 변경은 관리자와 직원만 제공한다. 비활성화는
  기존 학생 이력을 삭제하지 않으며 학생 계정에는 내부 운영 메모를 표시하지 않는다.
- 강사는 `STUDENT_RECORDS` capability와 담당 학생 범위를 모두 만족할 때만 학생 이력을
  편집한다. 프론트의 버튼 노출과 별개로 서버가 캠퍼스와 담당 범위를 검증한다.

### 강사 capability

#### 강사 관리 v14 (#508)

- 기존 관리자 메뉴·직접 URL 가드를 유지한다. 직원·강사·학생에게 관리 권한을 추가하지 않는다.
  서버도 캠퍼스·역할·담당 범위를 검증하며 클라이언트 토글은 권한 경계를 대체하지 않는다.
- `/instructors?instructor={accountId}`로 선택한 상세를 복원한다. 목록은 이름·아이디·활성 상태·지원 권한 수만 표시하며
  각 행의 프로필을 미리 조회하지 않는다. 선택한 계정만 아래 두 상세 API를 호출한다.
- `GET /v1/accounts/instructors/{accountId}/profile`은 연락처·메모·재직 상태·과정·가능 시간·version을 반환한다.
  `PUT`에는 `{phone, memo, employmentStatus, courseIds, availabilities, version}`을 보낸다.
  빈 연락처·메모는 `null`, 과정 ID는 숫자 배열, 가능 시간은 요일과 `startsAt`/`endsAt`의 `HH:mm`이다.
  UI는 날짜나 타임존을 변환하지 않으며 빈 목록과 미등록 값을 구분한다. 이름·아이디 변경 API는 추가하지 않는다.
- `GET /v1/academic/instructors/{accountId}/class-candidates`는 반·과정·학기 ID, 담당 강사 ID(미배정은 null),
  요일·시작 시간·강의실·version을 반환한다. 읽기에서는 해당 강사의 담당 반만 표시한다.
  `PUT /v1/academic/instructors/{accountId}/classes`에 변경된 반의
  `{changes: [{classId, assigned, version}]}`만 보내고 후보를 재조회한다. 다른 강사의 반은 편집 시 재배정을 명시한다.
- 생성은 `POST /v1/accounts/instructors`의 `{loginId, displayName}`과 `{account, temporaryPassword}` 응답을 사용한다.
  임시 비밀번호는 발급 모달에서만 표시한다. 비활성/복구는 `PUT /v1/accounts/instructors/{accountId}/status`의
  `{active, version}`과 계정 응답을, 삭제는 `DELETE /v1/accounts/{accountId}`의 `{version}`과 성공 응답을 사용한다.
- 조회 오류는 목록·프로필·담당 반별 재시도를 제공한다. 저장 실패는 성공으로 표시하지 않고 편집 초안을 유지한다.
  프로필·담당 반의 편집/취소와 초안은 독립적이며 저장 중에는 변경 컨트롤을 잠근다.
- 지원 토글은 `ATTENDANCE_MANAGE`, `STUDENT_RECORDS`, `FEEDBACK_WRITE`, `SCHEDULE_EDIT`, `MATERIALS_EDIT` 5종이다.
  시안의 **학부모 링크 발급 권한**은 gap으로 남긴다. 보호자 링크 발급 주체는 **BE PR389 (`feature/383-parent-api`) 계약**을 따르며,
  강사에게 부여할지는 별도 결정 사항이다. 이번 변경은 강사의 capability를 확대하지 않는다.
- 시안의 **이번 주 수업 집계**도 gap이다. 계정 목록에는 집계가 없으며 반 후보를 주간 실제 수업 횟수로 환산하지 않는다.

- `GET /v1/accounts/instructors`와 `GET /v1/accounts/instructors/{accountId}`는 같은 캠퍼스 강사 계정만 반환한다.
- `PUT /v1/accounts/instructors/{accountId}/capabilities`의 body는 단일 토글이 아니라 `{ capabilities: AccountCapability[] }` 전체 교체다.
- 현재 응답에는 version 필드가 없다. UI는 변경 중 모든 토글을 잠그고 PUT 성공 응답을 해당 row에 즉시 반영한 뒤 목록을 다시 조회한다. 재조회 실패 시 저장 응답 capability를 유지하고, 다음 전체교체도 그 집합에서 시작하며 저장 완료와 목록 확인 실패를 구분해 알린다.
- 로그인 중인 강사의 실제 권한은 JWT capability를 로컬에서 고쳐 추정하지 않는다. 백엔드가 요청마다 현재 계정과 capability를 다시 검증한다.

### 문자 캠페인과 템플릿

- `GET /v1/messages?page=0&size=20`과 `GET /v1/messages/{campaignId}`는 캠페인 stable ID,
  idempotency key, 대상 조건, 예약·완료 시각, 상태, version과 수신자별 delivery를 보존한다.
  수신자 연락처는 서버가 반환한 `maskedPhone`만 표시하며 원문 전화번호나 provider ID를
  상태·오류·검색 데이터로 복제하지 않는다.
- delivery의 `studentId`·`studentName`·`guardianRelationId`·`guardianId`·`guardianRelationship`은
  null일 수 있다. 학기 피드백 발송은 수신 관계 ID와 학생 이름 스냅샷 없이 기록되고, 학생·보호자
  영구 삭제와 이전 기록도 ID가 비어 있다. 화면은 학생 자리를 `학생 정보 없음`으로 표시한다.
- 목록에서 필수 값이 빠진 캠페인은 그 캠페인만 제외하고 `발송 기록 n건은 내용을 확인하지 못해
  표시하지 않았어요`로 알린다. 단건 조회는 계약 오류를 그대로 표시한다(#13).
- 목록은 최근 페이지(page 0)만 먼저 읽고 `이전 기록 더 보기`를 누를 때마다 다음 페이지를 이어 읽으며,
  그 사이 새 발송으로 페이지가 밀려 겹친 캠페인은 stable ID로 한 번만 둔다. `기록 학생` 필터와
  `예약된 발송 n건` 요약은 불러온 기록 안에서만 계산한다(#23). recipients를 뺀 목록 요약 응답은 BE 후속이다.
- 발송은 `POST /v1/messages/bulk`에 현재 작성 세션의 고유 `idempotencyKey`, 제목,
  `targetType`, 템플릿 또는 직접 본문 중 하나와 대상 stable ID만 보낸다. 클라이언트가
  `campusId`나 전화번호 배열을 보내지 않는다. `STUDENT`·`CUSTOM`은 `studentId`와 선택적인
  `guardianRelationId`, `CLASS`는 `classId`, `ABSENT_STUDENTS`는 `classSessionId`, `ALL`은
  별도 대상 입력 없이 서버가 실제 수신자·동의 상태를 해석한다.
- 중복 클릭 중에는 같은 명령을 잠그고 실패 후 재시도에는 같은 idempotency key를 유지한다.
  접수된 `SENDING` 캠페인은 상세를 polling하고 canonical 응답을 목록과 상세에 함께 반영한다.
  예약 캠페인은 `SCHEDULED`, 결과 불명은 `UNKNOWN`으로 유지하며 성공으로 축약하지 않는다.
- `FAILED`이며 `retryable=true`인 delivery만
  `POST /v1/messages/deliveries/{deliveryId}/retry`로 명시적으로 재시도한다. 재시도 응답 뒤
  캠페인 상세를 다시 읽고 `PENDING`·`SENDING`·`SENT`·`FAILED`·`UNKNOWN`을 구분한다.
- 예약 시각 전 `SCHEDULED` 캠페인은 확인 후 `POST /v1/messages/{id}/cancel`로 취소한다. 성공하면 캠페인과
  남은 수신자가 `CANCELED`(`취소됨`)이고 `canceledAt`을 표시한다. 409 `MESSAGE_CANCEL_NOT_SCHEDULED`·
  `MESSAGE_CANCEL_SCHEDULE_PASSED`·`MESSAGE_CANCEL_DISPATCH_STARTED`는 코드별 문장으로 안내하고 상세를 다시 읽는다.
  status-summary의 `scheduledCount`·`canceledCount`는 없으면 null로 둔다.
- 템플릿 목록·생성·수정·보관은 `/v1/messages/templates` 계약을 사용한다. 목록은 `includeInactive=true`로
  보관(`active=false`)한 템플릿까지 읽고 화면의 `보관된 템플릿 포함`으로 보인다. 보관은
  `DELETE /templates/{id}?version=`, 다시 사용은 `POST /templates/{id}/restore?version=`, 삭제(완전 제거, 관리자)는
  `DELETE /templates/{id}/permanent`다. 삭제가 `409 DELETE_HISTORY_EXISTS`면 발송 기록이 있어 삭제할 수 없고 보관을
  안내한다. 수정·보관·다시 사용은 최신 `version`을 보내며 `409`이면 canonical 목록을 다시 읽고 저장 성공으로
  표시하지 않는다.
- 학생 상세 `guardians[].smsConsentStatus`(`UNKNOWN`·`OPTED_IN`·`OPTED_OUT`)를 보호자별 `문자 수신 거부` 스위치로
  보인다. `ADMIN`·`STAFF`만 `PUT /v1/messages/consents/{relationId}`로 바로 저장하고 직후 `되돌리기`로 이전 상태를
  다시 보낸다. 실패하면 화면 상태를 되돌린다. 강사는 읽기만 한다. 필드가 없거나 모르는 값이면 스위치를 숨긴다.
  문자 기록의 `FAILED` 수신자는 `studentId`·`guardianRelationId`가 모두 있을 때 `/students?student=&guardian=`로 이동한다.
- 캠페인과 템플릿 화면은 백엔드 권한 계약대로 `ADMIN`, `STAFF`에게만 열며 서버가 현재
  DB 계정과 캠퍼스 범위를 매 요청마다 검증한다.

### 상담 읽기와 편집

- `GET /v1/consultation-leads?page={page}&size=100`과 `GET /v1/consultation-leads/{id}`를 사용한다. 검색과 탭 건수는 모든 페이지를 읽어 leadId로 중복을 제거한 목록을 기준으로 한다.
  카드의 여섯 상태는 서버 `NEW`, `TRIAL_SCHEDULED`, `FOLLOW_UP`, `CONVERTED`, `ON_HOLD`, `CLOSED`와 일치한다.
- 상세는 기본 읽기 화면이며 편집 전환 뒤 기존 notes POST, contacts POST, status PATCH,
  conversion POST를 실행한다. 메모는 `{content}`, 상태는
  `{version, status, nextContactAt}`, 전환은 `{version, classId}`다.
- #184는 BE #494 이후 배포한다. 최초 문의 POST는 `interestedCourseId`, `codingExperience`(최대 500자), `trialClassAt`(한국 시각을 ISO instant로 변환, 미정이면 null)을 받는다.
- 상담 결과는 `PUT /v1/consultation-leads/{id}`로 저장한다. 상세 응답의 version 및 문의 정보, 기존 보호자 관계, 담당자와 다음 연락을 보존하고 추천 수업(`recommendedCourseId`), 적합도(`fit`), 추천 사유(`recommendationNote`)를 보낸다. 전화번호 변경이 없으므로 `guardianPhone`은 null로 보낸다.
- 상세에서 `lastFollowUpContact.occurredAt`으로 상담 후 연락 일시를 확인한다.
- #185는 BE #494의 목록 응답에서 문의일(createdAt), 체험일(trialClassAt), 체험 안내(lastTrialGuideContact)와 상담 후 연락(lastFollowUpContact)의 type 및 occurredAt을 읽는다. null은 연락 전, 필드 누락은 확인 불가로 표시한다.
- contacts POST는 연락 목적(purpose는 TRIAL_GUIDE 또는 FOLLOW_UP), 방법(type은 PHONE 또는 SMS), direction=OUTBOUND, outcome=COMPLETED와 기존 version, nextContactAt을 보낸다. occurredAt은 오늘이면 현재 시각, 지난 날짜면 한국 시간 자정의 ISO instant로 저장한다. 실제 문자 발송이나 전화 연결은 하지 않는다.
- 조회 오류에 재시도를 제공하고 선택이 바뀐 뒤 늦게 도착한 이전 상세 응답은 버린다.
  기존 409 재조회와 오류 안내를 유지하고 메모·상담 결과의 미저장 변경은 이동 전에 확인한다.

### 학기 피드백

- #223(BE #542)부터 피드백 본문 작성(`PUT .../draft`)과 문자 발송(`POST /v1/student-term-feedback/{id}/send`)은 권한 확인 뒤
  `410 FEEDBACK_SMS_RETIRED`다. 피드백 화면은 이력만 읽고, 남은 작성 경로가 410을 받으면 repository 경계에서
  `FeedbackSmsRetiredError`로 바꿔 리포트 안내로 바뀌었다고 알린다. 조회·발송 이력·외부 연락·제외·검토 API는 그대로다.
- 보호자 안내는 `GET /v1/portal-reports?semesterId&phase&classId?&page&size`(최대 100, 서버 `total`까지 모든 페이지 조회)의 `published`·`notified`·
  `linkMessageStatus`·`linkMessagedAt`으로 상태를 보이고, 학생별은 `.../phases/{phase}/link-messages`, 반 단위는
  `POST /v1/portal-reports/link-messages/batch {semesterId, phase, classId, idempotencyKey, linkExpiresAt}`를 쓴다.
  안전 한도(50쪽)에 걸리거나 `total`보다 적게 오면 목록을 불완전으로 표시하고 반 전체 보내기를 막는다.
  일괄 응답은 항상 200이며 대상별 `QUEUED`·`ALREADY_NOTIFIED`·`NOT_PUBLISHED`·`FAILED`와 `errorCode`를 화면에 그대로 반영한다.
  같은 키 재시도는 기존 안내를 `QUEUED`로 돌려주므로, `QUEUED` 항목은 함께 온 `linkMessage.status`(`PENDING`·`SENDING`·`SENT`·`FAILED`·`UNKNOWN`)와
  `failureReason`으로 학생별 상태를 정하고 결과 수치도 그 기준으로 센다.
  `errorCode`의 예기치 않은 오류는 `PORTAL_REPORT_SEND_FAILED`다. 리포트 안내 템플릿의 `FEEDBACK_PREVIEW` 연결은 연결·발송 모두
  `422 MESSAGE_REPORT_PREVIEW_NOT_ALLOWED`이므로 편집기와 리포트 보내기 선택지에서 제외한다.
- `/feedback`은 관리자와 `FEEDBACK_WRITE` capability가 있는 강사에게만 메뉴·직접 URL을 허용한다.
  기존 requester와 서버 담당 범위를 재사용하며 UI 가드는 서버 인증·권한 검사를 대체하지 않는다.
- 학기·단계·상태·학생/과정/강사 검색으로 대상을 고르고 기본 읽기 상태에서 같은 자리의 편집으로 전환한다.
  초안 저장과 보호자 전송은 아래 기존 API만 사용한다. 단계·학기·대상 이동과 편집 취소는 미저장 변경을 확인한다.
- dueDate, eligible, SKIPPED, AI 초안, 검토 완료, 보호자 공개 상태/명령은 현재 계약에 없으므로
  이번 화면에 추정값이나 가짜 저장을 제공하지 않는다. 기존 전송은 보호자 공개 전환과 다른 명령이다.

- `GET /v1/feedback/semesters`는 현재 계정이 피드백 대상을 조회할 수 있는 학기 directory를
  서버 pagination으로 반환한다. 학기가 선택되기 전에 임의 fixture 학기를 만들지 않는다.
- `GET /v1/feedback/targets`는 `semesterId`, `enrollmentId`, `phase`,
  `enrollmentStatus`, `keyword`, `page`, `size`를 사용한다. 기본
  `enrollmentStatus=ACTIVE`는 수강 중·일시 중지 대상을 의미하며 강사는 서버가 제한한 담당
  범위만 받는다. 저장된 과거 이력도 찾을 수 있도록 화면 초기화 시 `ACTIVE`, `COMPLETED`,
  `WITHDRAWN`의 모든 페이지를 조회하고 `enrollmentId`로 중복을 제거한다.
- 작성 업무 목록과 미완료 집계에는 `ACTIVE` 조회 결과인 수강 중·일시 중지 대상만 포함한다.
  `COMPLETED`와 `WITHDRAWN`은 서버가 stable `feedbackId`를 반환한 phase의 저장 이력만
  읽기 전용으로 표시하며 새 draft 작성 대상으로 되살리지 않는다.
- 작성 대상의 식별자는 `enrollmentId + semesterId + phase`다. phase slot의
  `REQUIRED`, `DRAFT`, `SENT`와 nullable `feedbackId`/`version`을 이름이나 화면 문자열로
  다시 추정하지 않는다. phase 필터가 없으면 세 slot 전체를 정확히 한 번씩, 필터가 있으면
  요청한 slot 하나만 받는 계약을 런타임 parser에서 검증한다.
- `GET /v1/feedback`은 학기별 작성본을 조회한다. 과정과 작성자는 전송 이후 이름이
  바뀌어도 당시 기록을 보여줄 수 있도록 응답 snapshot을 그대로 보존한다.
- `PUT /v1/feedback/enrollments/{enrollmentId}/phases/{phase}/draft`는
  `semesterId` query와 `{ body, version }` body를 보낸다. 최초 작성은 `version: null`, 수정은
  서버 version을 보내며 `409`이면 최신 작성본을 다시 읽어 사용자에게 충돌을 명시한다.
- `POST /v1/student-term-feedback/{feedbackId}/send`는 `{ version }`을 보낸다. delivery
  상태 `SENT`만 전송 성공이며 `PENDING`, `FAILED`, `UNKNOWN`은 각각 처리 중·재시도·확인 필요
  상태로 유지한다. `FEEDBACK_RECIPIENT_NOT_FOUND` 422는 대표 보호자와 연락처를 등록하도록
  안내한다.
  특히 HTTP `202` 또는 `UNKNOWN`을 성공 toast로 바꾸지 않는다.
- 전송 중인 요청과 서버의 `FAILED`/`UNKNOWN` 결과는 `feedbackId + version`별 상태로 유지한다. 모달을
  닫았다 다시 열어도 `PENDING`과 `UNKNOWN`은 중복 전송을 막고, `FAILED` 중 서버가
  `retryable=true`로 확정한 경우만 다시 전송할 수 있다. 본문 저장으로 새 version이 생기면 이전
  version의 delivery는 표시하거나 새 전송을 막지 않으며, 늦게 도착한 이전 응답도 최신 본문을 덮지 않는다.

### 운영기록

- `GET /v1/operation-logs`는 `from`, `to`, `category`, `type`, `studentId`,
  `unconfirmedOnly`, `keyword`, `page`, `size`를 사용하며 서버의 campus·담당 scope와
  `totalElements`를 그대로 표시한다.
- ADMIN과 STAFF는 capability 없이 캠퍼스 범위를 사용한다. INSTRUCTOR만
  `STUDENT_RECORDS` capability와 작성자·멘션·담당 학생 범위를 함께 만족해야 한다.
- 행은 stable `id`와 `version`을 보존한다. 작성자, 관련 학생, 멘션 계정은 응답 snapshot을
  표시하고 이름을 변경 식별자로 사용하지 않는다.
- `GET /v1/operation-logs/mentionables`가 반환한 `accountId`만 멘션 선택에 사용한다.
- 관련 학생 선택지는 운영기록 전용 app state가 현재 권한으로 `GET /v1/students`를 `size=100`으로
  끝 페이지까지 조회한 결과의 stable ID만 사용한다. 일반 학생 목록의 검색·페이지 상태와 공유하지
  않으며 ADMIN, STAFF, `STUDENT_RECORDS` INSTRUCTOR 정책을 적용한다. 이름 기반 fallback이나
  fixture 계정을 대신 노출하지 않는다.
- 학생 후보 조회의 loading/error는 운영기록 목록 query와 분리한다. 후보 조회가 실패해도 이미
  조회된 운영기록을 숨기지 않고 학생 선택지만 재시도할 수 있다.
- `POST /v1/operation-logs`는 관련 학생 `studentId`와 `mentionedAccountIds`를 숫자 ID로
  보낸다. `POST /v1/operation-logs/{logId}/confirmations`는 동일 사용자의 반복 확인에도
  안전한 idempotent 명령이며 `204` 뒤에만 확인 성공을 알린다.
- composer는 서버의 9개 type을 모두 제공하고 type에 맞는 category를 함께 보낸다. 보호자
  연락·학생 불참·보강 요청·보강처럼 개인 학생 업무인 유형은 서버 scope에서 받은 stable
  학생 ID를 선택해야 저장할 수 있다.
- 조회·작성·확인 오류는 빈 목록이나 성공 상태로 숨기지 않는다. 사용자는 동일 filter로
  다시 조회할 수 있고, 목록 재조회가 실패해도 서버가 확정한 작성/확인 결과와 재조회 실패를
  구분해 안내한다.

## 캠퍼스 공지사항

- `GET /v1/announcements`는 로그인 계정의 캠퍼스와 역할에 맞는 현재 공지를 반환한다.
  `ALL`과 본인 역할 대상만 읽으며, 관리자는 캠퍼스의 모든 대상 공지를 읽는다.
- `POST /v1/announcements`는 관리자만 사용한다. 캠퍼스 ID와 작성자 ID는 request body가
  아니라 인증 세션에서 결정한다.
- 등록 body는 `title`, `content`, `audience`, `pinned`, `expiresAt`이며 `expiresAt`은
  nullable ISO instant다. 대상은 `ALL`, `OPERATOR`, `INSTRUCTOR`, `STUDENT` 중 하나다.
- 만료된 공지와 다른 캠퍼스 공지는 서버에서 제외한다. 목록은 고정 공지를 먼저 두고
  같은 조건에서는 최신 게시 순으로 정렬한다.
- 공지사항은 개인별 읽음 상태를 가진 `/v1/notifications`나 학생 업무 중심 운영기록과
  별도 도메인이다. 화면에서도 개인 알림 드로어와 캠퍼스 공지 패널을 합치지 않는다.

## enum 변환

서버의 영문 enum은 DTO에 그대로 보존하고 mapper 한 곳에서 도메인 값과 한국어 라벨로
바꾼다. 알 수 없는 값에 임시 라벨을 붙이지 않는다. 새 상태가 추가되면 parser가
`WireContractError`를 발생시키므로 UI 정책과 라벨을 검토한 뒤 명시적으로 추가한다.

예외: 문자 화면의 표시 전용 enum은 하나의 새 값 때문에 발송 기록 전체를 잃지 않도록 `asEnumOr`로
대체한다(#13). 캠페인·delivery 상태, 대상 조건, 템플릿 채널, 출석 알림 연결 상태는
`UNRECOGNIZED`(`알 수 없음`)가 되며 재시도·확인 기록·발송·편집 동작을 열지 않는다. 템플릿 심사
상태는 `UNKNOWN`(`확인 필요`), 모르는 발송 정책은 `SMS_ONLY`, 모르는 목적은 `ADVERTISING`,
허용 목록 밖 변수 연결은 연결 없음으로 바꿔 더 보수적으로 동작한다. 저장 요청에 되돌려 보내는
출석 알림 종류(`kind`)는 계속 엄격하게 검사한다.

| wire enum | 도메인/라벨 예시 |
| --- | --- |
| `INSTRUCTOR` | `teacher` / `강사` |
| `REGULAR`, `MAKEUP` | `regular`, `makeup` / `정규 수업`, `보강` |
| `SCHEDULED`, `CANCELLED`, `COMPLETED` | `scheduled`, `cancelled`, `completed` / `예정`, `휴강`, `완료` |
| `NOT_ARRIVED`, `PRESENT`, `LATE`, `ABSENT` | `not-arrived`, `present`, `late`, `absent` / `미도착`, `출석`, `지각`, `결석` |
| `NOT_SENT`, `PENDING`, `SENT`, `FAILED` | `not-sent`, `pending`, `sent`, `failed` / `발송 안 함`, `대기`, `발송 완료`, `발송 실패` |
| `MOTHER`, `FATHER`, ... | `mother`, `father`, ... / `모`, `부`, ... |

## pagination과 오류 envelope

화면 조회의 페이지 응답은 Spring Data `Page`가 아니라 다음의 명시적 envelope를 사용한다.

```ts
type PageDto<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};
```

`page`는 0부터 시작하며 모든 숫자는 음수가 아닌 safe integer여야 한다. 오늘 출결은 이
필드에 `date`와 `summary`를 더한다. mapper는 페이지 메타데이터를 `pagination` 아래로
옮겨 화면 데이터와 구분한다.

백엔드 오류 본문은 다음 envelope다.

```ts
type ApiErrorDto = {
  timestamp: string;
  status: number;
  code: string;
  message: string;
  fieldErrors: Record<string, string>;
};
```

`ApiError.details`는 검증되지 않은 transport 데이터다. 화면에 표시하기 전에
`parseApiErrorDto`를 통과시키며, 서버 message나 field error를 그대로 사용자에게 노출할지는
각 feature의 문구 정책에서 별도로 결정한다.

## 계약 변경 검토 순서

1. 백엔드 PR의 `/api/v3/api-docs` diff와 response record를 확인한다.
2. nullable, ISO 형식, enum, ID와 pagination 변경을 API 이슈에 기록한다.
3. 해당 `*-dto.ts`와 parser를 바꾼다.
4. 실제 응답 형태의 JSON fixture를 갱신한다.
5. mapper에서 도메인 값과 한국어 라벨을 명시적으로 결정한다.
6. `npm run test:api`와 `npm run verify`를 통과시킨다.

필드 누락, ID 타입 변경, 알 수 없는 enum, 잘못된 ISO 형식은 기본값으로 숨기지 않고 계약
테스트를 실패시킨다.

## 평가 답안 자동 저장 (#248)

응시 화면은 답안 변경을 직렬 저장하고 응답의 최신 attempt version을 다음 요청에 사용한다.
대기 중 같은 문항의 새 입력은 가장 최근 값으로 합치며 오래된 응답으로 화면을 덮어쓰지 않는다.
저장 실패·409 충돌 시 화면의 초안을 유지하고 명시적 재시도를 제공한다. 새로고침 복원과
시간 만료 채점은 서버에 저장 완료된 답안을 기준으로 한다. 제출은 대기 저장을 마친 뒤 수행한다.
빈 단답·코드 삭제는 backend #250의 PUT /answer 계약에 의존한다.

## 관리자 완전 삭제

백엔드 #399의 V85 및 API를 먼저 배포하고 프론트 #525를 반영한다. 기존 비활성 API는 유지한다.
`src/entities/deletion/api/permanent-deletion-repository.ts`에서 다음 DELETE를 호출한다.

| 대상 | 경로 |
| --- | --- |
| 과정 카탈로그 | `/v1/academic/courses/{id}/permanent` |
| 자격증 종류 | `/v1/certifications/{id}/permanent` |
| 문자 템플릿 | `/v1/messages/templates/{id}/permanent` |
| 진단평가 정의 | `/v1/assessments/{id}/permanent` |
| 상담 대상 | `/v1/consultation-leads/{id}/permanent` |
| 공지 | `/v1/announcements/{id}/permanent` |
| 외부 계정 메타데이터 | `/v1/students/{studentId}/external-accounts/{id}/permanent` |
| 학생 | `/v1/students/{id}/permanent` |
| 빈 학기 | `/v1/academic/semesters/{id}/permanent` |
| 미사용 반 | `/v1/academic/classes/{id}/permanent` |

요청 body는 없고 성공은 204다. 서버의 현재 활성 관리자 계정 및 같은 캠퍼스를 확인하며 권한 부족은 403, 없는 대상/다른 캠퍼스는 404다. 이력 검사와 삭제·감사 기록은 한 트랜잭션이다. 삭제 이력 충돌은 409와 `code: "DELETE_HISTORY_EXISTS"`, `blockingHistory: string[]`를 반환한다. 클라이언트는 알려진 테이블 이름만 한국어로 변환하고 미지의 값은 `연결된 이력`으로 표시한다. 서버 원문에 포함된 임의 값은 UI에 노출하지 않는다.

대회 기존 DELETE에도 관리자 제한과 이력 409가 적용된다. 교안 컬렉션·챕터·독립 교안 DELETE와 교안 PUT은 기존 ADMIN 또는 MATERIALS_EDIT 권한을 유지한다. 이력이 있는 교안과 챕터는 삭제 시 기록과 첨부를 보존하고 조회에서 제외한다. 이력이 있는 페이지의 개별 삭제는 409로 막으며, 블록 제거는 해당 블록의 문항 답안·코드 제출이 있을 때만 409로 막는다. 일반 블록 삭제와 이미지·자료 교체는 방문·진도 기록이 있어도 허용한다. 버전 충돌 등 다른 409는 기존 처리를 유지한다. 교안 삭제는 학습 기록을 함께 지우지 않으며 현재·이전 커리큘럼의 대회 참조도 차단 대상이다. 상세 FK·첨부 정리 및 개인정보 정책은 백엔드 `docs/PERMANENT_DELETION_API.md`를 따른다.

## 강사 홈 수업 기록과 담당 회차 문자

인증 requester의 `/api` prefix를 사용한다. 기록 쓰기는 동일 캠퍼스의 현재 학기·담당 회차만 서버에서 허용한다. 연결 메모 읽기는 원래 반의 현재 담당 범위를 지키면서 과거 학기도 허용한다. 출결은 `ATTENDANCE_MANAGE`, 기록은 `STUDENT_RECORDS`, 기존 학기 피드백은 `FEEDBACK_WRITE` capability를 사용한다. 클라이언트 필터는 서버 권한 검증을 대신하지 않는다.

| API | 요청 | 응답·오류 |
| --- | --- | --- |
| `GET /api/v1/class-logs/missing` | `from`, `to` ISO 날짜, `page`, `size=20`; 최대 366일 | 페이지와 종료·미작성 회차, 실제 수강/출결 집계; `instructorId` nullable |
| `GET /api/v1/class-logs/sessions/{sessionId}` | 회차 ID | 기록 또는 404; 403/5xx를 빈 기록으로 처리하지 않음 |
| `POST /api/v1/class-logs/sessions/{sessionId}` | `clientSubmissionId` UUID, `progress` 1–500자, `body` 1–5000자, `studentNotes[{enrollmentId,body}]` 최대100명/각2000자, nullable `deskHandoff` 최대2000자 | 201 기록, 회차당 한 기록; 재생성·종료 전·취소 회차409, 과거 학기 강사 쓰기403, 담당 범위 밖404; 기록·학생 메모·운영기록 원자 저장 |
| `PUT /api/v1/class-logs/sessions/{sessionId}` | `version`, `progress`, `body` | 갱신된 기록, 버전 경쟁409; 학생 메모/전달을 중복 생성하지 않음 |
| `GET /api/v1/class-student-notes/{noteId}` | 수업 기록 응답의 `studentNotes[].noteId` | BE `23be8f0` 확정 계약; 연결 메모 본문·최신 version; 404는 없음/삭제/담당·캠퍼스 범위 변경을 구분하지 않음 |
| `GET /api/v1/attendance/today` | `date`, `page`, `size=100`, `sort=scheduledAt,asc`; 모든 페이지 조회 | 회차별 필터. `checkedAt` nullable, 상태 `NOT_ARRIVED/PRESENT/LATE/ABSENT`; nullable `inputSource` (BE391) |
| `PUT /api/v1/attendance/batch` | 한 `status`와 `items[{enrollmentId,sessionId}]` | changed/unchanged 수; 서로 다른 상태는 각각 저장되므로 뒤 그룹 실패 시 부분 저장 가능 |
| `GET /api/v1/academic/classes/{classId}/roster` | 반 ID | ENROLLED/PAUSED 명단. 과거 퇴원 전체 이력을 주지 않음 |
| `GET /api/v1/students/{studentId}/lifecycle` | 대상 학생 ID | `periods`의 kind/state/startDate/endDate/returnDate/enrollments.classId로 제외 사유 표시. 실제 대상 판정은 날짜별 출결 명단 |

기록 응답은 `id/sessionId/authorAccountId/clientSubmissionId/progress/body/version`, nullable `operationLogId`, `studentNotes[{enrollmentId,noteId}]`, `createdAt/updatedAt`을 검증한다. ID는 JSON 정수에서 UI 문자열로 변환한다. 회차 날짜/시각은 Asia/Seoul, 저장 audit 시각은 offset을 가진 ISO instant다. `returnDate`는 예정일이며 실제 `endDate`의 미포함 경계를 대신하지 않는다. 피드백 phase의 `SKIPPED`, `eligible`, nullable `dueDate`도 수용하고 현재 phase가 제외된 학생을 작성 대상에 넣지 않는다.

`useTeacherHomeState`가 조회와 명령을 소유한다. 창은 서버 성공 또는 동일 UUID·작성자의 재조회 결과만 저장 완료로 표시한다. 수정 결과 유실은 더 높은 version과 같은 진도/본문을 비교한다. 다른 기록과 충돌하면 현재 입력을 보존하고 명시적으로 서버 기록을 불러온다. 입력 본문·출결을 브라우저 저장소에 영속화하지 않는다. sessionStorage에는 제안 여부와 중복 복구용 요청 UUID만 둔다.

### 연결된 학생 메모 다시 읽기

종료 기록을 다시 열면 `studentNotes[].noteId`로 단건 메모를 읽는다. 응답의
`id/enrollmentId/classSessionId`가 기록의 연결과 일치하는지 확인하고 본문·작성자·기록 시각을
표시한다. `version`도 보존한다. `authorName`은 nullable이며 “작성자 정보 없음”으로 표시한다.
일반 메모의 `classSessionId` nullable 계약은 그대로지만 회차 기록에 연결된 메모의 회차가
일치하지 않으면 오류로 처리한다. 원래 학생 이름을 현재 출결 명단에서 확인할 수 없으면
번호를 붙인 학생 메모 제목을 사용하고 이름을 추측하지 않는다.

이 경로는 종료된 enrollment에서 404를 반환하는 기존 목록 GET으로 우회하지 않는다.
강사는 `STUDENT_RECORDS`와 원래 반의 현재 담당 관계, 운영자는 기존 캠퍼스 범위를 서버가
검사한다. 이동한 새 반 담당이라는 이유로 과거 반 메모 권한을 얻지 않는다. 보호자에게
공개하지 않으며 과거 학기 메모의 쓰기 제한도 바꾸지 않는다.

현재 계정도 서버에서 재검증한다. 원래 반의 담당자가 바뀌면 이전 강사는 404를 받고
새 담당자는 읽을 수 있으며 작성자 이력은 보존한다. 회차 연결 메모의 종료 수강과 과거
학기 읽기를 허용하지만, 회차 없는 일반 메모나 기존 enrollment 목록의 범위를 넓히지 않는다.

각 메모의 읽기 실패를 따로 표시한다. 404는 삭제·없음·범위 변경 중 하나이므로 삭제로
단정하지 않으며 자동 재생성하지 않는다. 401/403은 권한 확인 안내, 5xx/잘못된 응답은
재조회 안내를 제공한다. 실패한 메모를 다시 읽어도 다른 메모나 작성 중인 진도/본문을
초기화하지 않는다. 이 창에서는 연결 메모를 읽기만 하며 별도 PUT/DELETE를 호출하지 않는다.
잘못된 noteId는 400이며 양의 안전 정수가 아닌 ID는 요청 전에도 거부한다. 최신 `version`은
도메인 응답에 보존한다. 기존 별도 메모 편집 경로의 version 쓰기와 과거 학기 수정 제한은 유지한다.

### 담당 회차 문자와 출처

상세 서버 계약은 [TEACHER_CLASS_ACTIONS_API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/37460330a8d4bda2aaf2c8467165227f66c52e35/docs/TEACHER_CLASS_ACTIONS_API.md)를 따른다.
아래 경로 앞에는 `/api/v1/teacher-class-actions/sessions/{sessionId}`가 붙는다.

| 메서드·하위 경로 | 요청·응답 |
| --- | --- |
| `GET /recipients` | `{studentId,guardianRelationId,relationship,receivable}[]`; 전화번호/보호자 이름 없음, 다중 관계를 각각 표시하고 수신 불가 선택 차단 |
| `POST /messages` | UUID `idempotencyKey`(최대100자), `content` 1–2000자, `recipients[{studentId,guardianRelationId}]` 1–100개; 202 `MessageCampaignResponse` |
| `GET /messages/{campaignId}` | 현재 담당 회차에서 본인이 생성한 캠페인·수신별 상태 |
| `GET /messages/by-idempotency-key/{key}` | 응답 유실/새로고침 시 동일 요청 복구 |
| `POST /messages/{campaignId}/deliveries/{deliveryId}/retry` | `MessageDeliveryResponse`; FAILED, retryable, attemptCount < 3인 결과만 명시적 재시도 |

서버는 매 요청의 활성 INSTRUCTOR·ATTENDANCE_MANAGE·캠퍼스·현재 담당 회차와 회차 날짜의
roster 학생/현재 보호자 관계를 검증한다. 현재 동의·전화번호·담당 범위는 실제 공급자 호출
전에도 다시 검증하며, 변경된 전화번호로 자동 전환하지 않는다. 프론트는 권한·범위 검증의
대체물이 아니다. 과거 기간/취소 수업 쓰기 제한도 서버 계약을 따른다.

202 접수는 발송 완료가 아니다. PENDING/SENDING/SENT/FAILED/UNKNOWN과 마스킹 전화번호,
시도 수·실패 사유·Seoul 발송 시각을 보여준다. FAILED는 자동 backoff로 상태가 바뀔 수 있어
재시도 직전 GET 후 다시 확인한다. UNKNOWN은 실제 발송 가능성을 안내하고 재발송하지 않는다.
403은 권한 확인, 404는 미발송/삭제로 단정하지 않고 담당·수신 관계 확인, 409는 최신 상태
재조회를 안내한다. 완료되지 않은 수신 결과가 있으면 새 요청 대신 조회/해당 실패 재시도를
사용한다. 모든 수신 결과가 SENT일 때만 확인을 거쳐 새 문자 작성을 연다.

같은 키·본문·관계 집합은 서버에서 기존 결과를 반환하고, 다른 내용으로 재사용하면 409다.
동일 번호는 서버에서 한 번 처리한다. Web Locks와 계정/캠퍼스/회차별 localStorage 요청 키로
같은 브라우저의 탭 간 중복 접수를 막는다. 저장하는 값은 UUID뿐이며 본문·대상·결과는 보관하지
않는다. 다른 브라우저나 저장소 삭제까지 클라이언트가 방지한다고 보장하지 않는다. 최초 응답
유실 시 열린 창의 원본 payload로만 같은 키를 재접수할 수 있고 새로고침 후에는 키 조회만 한다.
문자 초안/진행 중 요청은 종료·ESC·페이지 이탈 보호에 포함하고 출결 재조회가 초안을 지우지 않는다.

출결 조회 및 변경 결과의 `inputSource`는 KIOSK/INSTRUCTOR/OPERATOR/null을 수용하며 누락도
null, 미래의 알 수 없는 값은 UNKNOWN으로 처리한다. null/UNKNOWN은 출처 미확인이고 KIOSK만
키오스크로 표시한다. 기존 checkedAt을 유지하며 현재 역할·시각에서 과거 출처를 추측하지 않는다.
동일 상태 저장이 출처/시각을 바꾸지 않는다는 서버 no-op 계약을 따른다.

## 보호자 개별 알림톡 입장 (#153)

[백엔드 PR #493](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/pull/493)과 함께 전환한다. 아래 요청은 JSON POST이며 응답을 캐시하지 않는다.

- 캠퍼스 ADMIN은 `/v1/parent-links/students/{studentId}/send`에 숫자 guardianRelationId, 미래 180일 이내 expiresAt, idempotencyKey를 보낸다. 202의 linkId·deliveryId·status는 접수 결과다. 같은 요청 재시도는 같은 키를 사용한다. GET 링크 이력의 SEND_PENDING·SEND_UNKNOWN 동안 재발급을 막고 SEND_SENT·SEND_FAILED·SEND_CANCELLED를 구분한다.
- 링크를 열 때는 발송하지 않는다. 제출 직전 `/v1/parent/challenges`에서 받은 challengeToken과 linkToken, 앞 0을 보존한 code 문자열, remember 불리언을 `/v1/parent/link-codes/verify`에 보낸다. 200에서만 sessionToken과 expiresAt을 사용한다. 202 RESEND_QUEUED는 만료 번호 재발송 접수다. 직접 요청은 `/v1/parent/link-codes/resend`에 linkToken만 보내 202 REQUEST_ACCEPTED를 받는다. 두 경우 retryAfterSeconds 동안 재요청을 막는다.
- 직접 재요청은 형식이 맞으면 링크 미상·잠금, 미결 발송, 수신자 제한, 승인본 부재에도 동일하게 202 REQUEST_ACCEPTED와 retryAfterSeconds 60을 받는다. 보호자에게 접수만 안내한다. 대상별 제한은 관리자 이력에 RESEND_SUPPRESSED로 표시한다. IP 제한만 429로 응답하며 Retry-After 헤더의 대기 시간을 사용한다.
- 동의한 경우 edge가 응답 X-Parent-Device 원문을 제거해 X-Parent-Child 별칭별 Secure·HttpOnly·SameSite=Strict 쿠키로 30일 보관한다. 로컬에는 별칭과 가린 이름, 링크 해시, 표시 기한만 둔다. 같은 출처의 `/v1/parent/link-devices/session`과 `/v1/parent/link-devices/forget`에서 edge가 별칭에 해당하는 deviceToken을 주입한다. 링크 진입 시 linkToken도 함께 검증한다. 200 기기 입장은 쿠키 기한을 연장하지 않는다. 해제 204 후 쿠키와 목록에서 삭제한다. 기기 입장·해제 401은 해당 자녀를 로컬 목록에서 지운다.
- 공용 주소의 code 교환과 휴대폰 끝 4자리 검증, 공용 기기 쿠키는 별도로 유지한다. 학생별 링크의 인증번호를 공용 확인번호에 사용하지 않는다.

## 교안·과정 평가지표

백엔드 [평가지표 계약](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/9547a64/docs/OBJECTIVE_API.md)과 같은 커밋의 OpenAPI를 기준으로 한다.

- 기본 경로는 `/v1/lesson-collections/{collectionId}/objectives`와 `/v1/academic/courses/{courseId}/objectives`다. 같은 캠퍼스의 관리자·직원·강사가 인증 세션으로 조회한다. 관리자는 양쪽을 저장할 수 있다. 교안 저장에는 교안 편집 권한과 편집 범위, 과정 저장에는 직원의 시간표 편집 권한이 필요하다.
- GET은 미저장 상태에서도 200과 빈 목록을 준다. 이때 ID·버전·수정자·수정 시각은 null이고 이력 번호는 0이다. PUT은 조회한 버전과 순서대로 나열한 전체 항목을 받아 새 세트를 돌려준다. 기존 키는 유지하며 단계 수와 순번은 서버가 계산한다.
- GET `/revisions?page=0&size=20`은 최신순 요약을 `content`로, GET `/revisions/{revision}`은 당시 전체 항목을 준다. 시각은 ISO 8601 문자열로 보존한다. 과정 전용 GET `/sources`는 과정 세트와 연결 순서대로 게시 전 교안까지 포함한 교안 세트를 준다.
- 400·422는 항목 경로, 401·403은 세션과 권한, 404는 대상 없음, 409는 저장 충돌로 처리한다. 서버 오류는 원문을 노출하지 않는다. 충돌 시 자동으로 덮어쓰지 않는다.

## 수업 학기 학습 목표

백엔드 [수업 학습 목표 계약](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/17e17d7/docs/CLASS_GOAL_PLAN_API.md)과 같은 커밋의 OpenAPI를 기준으로 한다.

- 기본 경로는 `/v1/class-goal-plans/classes/{classId}/semesters/{semesterId}`다. 관리자와 담당 강사(FEEDBACK_WRITE)만 호출하고 직원·학생은 403, 담당 밖·없는 반·학기 불일치는 404 `CLASS_GOAL_CLASS_NOT_FOUND`다. 화면은 둘 다 권한 없음 상태로 보여 준다.
- GET은 계획을, 아직 저장하지 않았으면 404 `CLASS_GOAL_PLAN_NOT_FOUND`를 준다. 저장소는 이 경우만 `null`로 바꾼다. `/candidates`는 과정 `/sources`와 같은 형식이고 지표가 없는 교안은 빈 세트다.
- PUT은 `{version, intro, goals[]}` 전체 교체다. 후보 목표는 `goalKey`(기존 목표)와 `source{setId, objectiveKey}`만 보내고, 직접 추가 목표는 제목·설명·단계·가중치를 보낸다. 서버가 저장할 때마다 후보 내용과 세트 revision을 복사하므로 출처 세트가 바뀐 목표는 내용 변경 없이도 다시 저장할 수 있다.
- POST `/confirm`은 `{expectedVersion}`으로 새 확정 차수를 남긴다. 확정 뒤 수정해 저장하면 `DRAFT`로 돌아가고 `confirmedRevision`은 마지막 확정본을 유지한다. GET `/confirmations`는 최신순 확정 이력이다.
- 400·422의 `goals[n]` 경로는 해당 목표 행에 표시하고, 409는 입력을 보존한 채 최신 내용 불러오기를 안내한다. 리포트 양식 도달 기준보다 단계가 적은 목표는 422 `CLASS_GOAL_PASS_LEVEL_EXCEEDS_LEVELS`다.

## 문자 작성 도우미

백엔드 [작성 도우미 계약](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/4de4e5b/docs/AI_ASSIST_API.md)과 같은 커밋의 OpenAPI를 기준으로 한다. 저장소는 `src/entities/ai-assist/api/ai-assist-repository.ts`다.

- 문자 화면(관리자·직원)에서만 `GET /v1/ai-assist/status`를 읽는다. 조회 실패·403·문자 용도 미허용이면 도우미를 숨긴다. 상태 응답에는 캠퍼스 스위치가 따로 없으므로 공급자 준비·하루 한도·월 예산이 모두 남았는데 `enabled=false`이면 캠퍼스에서 끈 것으로 보고 숨기며, 그 밖의 `enabled=false`와, `enabled=true`라도 `remainingToday=0`(생성 응답의 값 포함)이면 이유를 보여 주고 생성을 막는다.
- `noticeAcknowledged=false`면 첫 사용 안내를 띄우고 `PUT /v1/ai-assist/acknowledgement` `{noticeVersion}`으로 계정별 확인을 남긴다. 생성 중 409 `AI_ASSIST_NOTICE_REQUIRED`도 안내 창으로 돌아간다.
- `POST /v1/ai-assist/message-drafts`는 시도마다 새 `requestKey`(`assist-<시각>-<UUID>`, 본문 미포함)를 만든다. `DRAFT`는 `keyPoints`, `REWRITE`·`SHORTEN`은 `existingText`, `ALIMTALK_FALLBACK`은 `templateId`만 채우고 나머지는 null이다. 자유 문자의 `allowedVariables`는 `["student","guardian"]`, 대체 문자는 `[]`다. 응답 `drafts[].warnings`의 모르는 값은 버린다.
- 초안은 편집할 수 있는 제안으로만 보여 주고 `본문에 넣기`를 눌렀을 때 `INSERTED`, 넣지 않고 버리거나 닫거나 다시 만들면 `DISCARDED`를 `POST /v1/ai-assist/requests/{id}/outcome`로 한 번 기록한다. 계약에 `수정 후 채택` 값이 없어 고친 뒤 넣어도 `INSERTED`다. 기록 실패는 작성 흐름을 막지 않는다.
- 오류는 코드로만 안내하고 서버 메시지·입력 원문은 화면·오류 정보에 쓰지 않는다. 422 `AI_ASSIST_OUTPUT_REJECTED`·503 `AI_ASSIST_UNAVAILABLE`·`AI_ASSIST_TIMEOUT`·409 `AI_ASSIST_REQUEST_KEY_REUSED`·네트워크 실패는 새 키로 다시 시도할 수 있고, 503 `AI_ASSIST_DISABLED`·422 `AI_ASSIST_INVALID_GLOBAL_BUDGET`·429 `AI_ASSIST_DAILY_LIMIT`·`AI_ASSIST_BUDGET_EXHAUSTED`는 버튼을 막는다. 429 `AI_ASSIST_RATE_LIMITED`는 `Retry-After` 동안만 막는다.

## 학기 리포트 역량 평가

- 담당 작성자가 평가를 불러올 때만 `GET /v1/feedback/enrollments/{enrollmentId}/learning-evidence?semesterId={semesterId}`를 요청한다. 백엔드 #604를 먼저 배포한다.
- `200 {items: [{collectionId: number, collectionTitle: string, title: string, level: number, label: string, note: string | null, confirmedAt: ISO instant}]}`는 해당 수강·학기의 최신 확정 평가다. 401·403·404는 접근 불가로 처리한다.
- 교사용 메모는 참고용이다. 선택한 항목명과 등급명만 기존 리포트 저장 API에 본문으로 보낸다.

## 리포트 초안 도우미

백엔드 [작성 도우미 계약](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/8d564b6/docs/AI_ASSIST_API.md#post-v1ai-assistreport-drafts)(BE #546)과 같은 커밋의 OpenAPI를 기준으로 한다. 저장소와 오류 정규화는 문자 작성 도우미와 같은 파일을 쓴다.

- 피드백 화면에서 관리자와 피드백 작성 권한이 있는 강사만 `GET /v1/ai-assist/status`를 읽는다(직원·미리보기 역할은 읽지 않음). 용도 `REPORT_DRAFT`가 없거나 캠퍼스에서 끈 상태면 버튼을 그리지 않고, 공급자 미준비·하루 한도·월 예산 소진은 버튼을 `aria-disabled`로 막고 이유를 보여 준다.
- 버튼은 템플릿 리포트(contentSchema 2)의 `TEXT`·`STRENGTHS`·`IMPROVEMENTS` 블록에만 둔다. 수업 소개·내부 메모·목표·채점·지표·성과·출결과 기존 세 칸 리포트에는 두지 않는다.
- `POST /v1/ai-assist/report-drafts`는 블록마다 따로 보낸다. `{requestKey, enrollmentId, semesterId, phase, from: null, through: null, sources, teacherNote, blockKeys: [블록 key]}`이며 기간은 비워 서버가 리포트 지표 기간을 쓰게 한다. 빈 메모는 null이다. 서버 별칭(`b1`…)은 서버 안에서만 쓰이고 응답은 원래 key로 온다.
- 응답 `blocks[].kind`는 `TEXT`(본문), `STRENGTH`(잘한 점 항목 하나의 `text`), `IMPROVEMENT`(보완할 점 항목의 `remedy`)다. 블록 경고와 누락 사유의 모르는 값은 각각 버리거나 `OTHER`로 둔다. 요청한 블록이 `omitted`에 있으면 성공 응답이어도 넣을 초안이 없으므로 사유를 보여 주고 `DISCARDED`를 기록한다.
- 바꾸기·덧붙이기는 작성기의 미저장 값만 바꾼다. 본문은 양식 `maxLength`(기본 3,000자), 항목은 1,000자와 양식 항목 수 상한을 UTF-16 길이로 다시 확인한다. 저장·공개·버전 충돌은 기존 리포트 API 흐름을 그대로 거친다.
- 503 `AI_ASSIST_DISABLED`·403은 같은 화면의 도우미 상태(`suspended`)에 남겨 다른 블록도 막거나 숨긴다. `MASK_TOKEN_REMAINING`이 넣은 뒤에도 남는 경우를 위해 작성기는 가림 표식 패턴으로 블록을 검사해 경고하고 공개를 막는다(서버 저장 검증과 별개의 화면 안내).
- 404 `AI_ASSIST_REPORT_NOT_FOUND`·422 `AI_ASSIST_BLOCK_NOT_DRAFTABLE`은 다시 만들기를 막고, 422 `AI_ASSIST_SOURCE_EMPTY`는 자료나 메모를 바꿔 다시 시도하게 한다. 그 밖의 코드는 문자 작성 도우미와 같다.

## 운영 도우미

[대화 API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/5d5cdeb2/docs/ASSISTANT_API.md)와 [확인·취소 API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/5d5cdeb2/docs/ASSISTANT_TOOLS.md)를 따른다. 첫 안내 확인은 기존 작성 도우미의 PUT 요청을 공유한다. 전송 재시도는 같은 메시지 식별자를 유지하며, 확인 시 409 STALE이면 새 카드에서 다시 확인한다. 알 수 없는 행동은 실행하지 않는다. 확인 요청을 재시도할 때도 같은 요청 식별자를 쓴다. 대화 중 사용 중지나 권한 거절 응답을 받으면 화면에서 대화와 확인 카드를 비운다. 권한을 다시 확인해도 이전 요청은 복원하지 않는다.

### 학생 표와 결제 연락처 (#269)
기존 권한·캠퍼스 범위에서 GET /v1/students의 items에 schoolName, phone, email, memo, paymentPhone, scratchId, githubUrl(각 nullable 문자열), activeEnrollments[].classTimes(요일과 시각 문자열 배열)를 받는다. 상세 조회에서도 paymentPhone을 받고 POST /v1/students 및 PUT /v1/students/{id}에 선택 문자열로 보낸다. 생략하면 유지하고 빈 문자열로 지운다. 서버의 권한별 마스킹을 그대로 표시한다. 비밀번호는 다루지 않는다. 백엔드 #573 배포 후 사용한다.

### 관리자 수강 변경 이력

관리자만 POST `/v1/academic/enrollment-history/search`에 빈 객체 또는 date, student, className, action, cursor를 보낸다. 날짜는 캠퍼스 기준 변경일이다. 최신순 최대 30개 items와 다음 요청의 nextCursor를 받는다. 필터를 바꾸면 처음부터 조회한다. 이름과 명단 상태는 조회 시점 기준이며 회차 이력은 기록 도입 이후부터 제공한다.

### 학생 관리 학년 필터 (#272)

GET /v1/students에서 grade는 전체일 때 생략하고 초등, 중등, 고등 또는 대1~대4 중 한 값을 보낸다. 1~2월에도 저장된 현재 학년으로 학교급을 구분하고 표에는 예비 학년을 표시한다. 백엔드 #574 반영 후 사용한다.

## 교안 활동 기록 (#322)

- 백엔드 #601 반영 후 학생 본인만 `PUT /v1/lessons/{lessonId}/units/{unitId}/activity`를 호출한다. 성공 시 204를 받는다. 교직원의 학생 화면 미리보기에서는 기록하지 않는다.
- 교안 안에서 키 입력, 터치, 포인터 누름, 휠 등 직접 조작한 시점부터 15초마다 `eventId`(UUID), `activeSeconds`(최대 60초)를 전송한다. 입력 내용은 보내지 않는다. 마지막 조작 뒤 최대 30초까지만 세며 창 포커스 상실, 숨김, 페이지 이동 시 남은 온전한 초만 보낸다. Web Locks 지원 환경에서 같은 출처의 여러 창은 동시에 시간을 기록할 수 없다.
- 페이지 해설이나 예시 코드가 실제 표시되면 별도 이벤트로 `activeSeconds: 0`과 `explanationBlockId`(페이지 단위이므로 unitId 문자열)를 보낸다. 비어 있거나 조회가 실패하면 보내지 않는다.
- 네트워크·시간 초과·서버 오류는 같은 ID로 한 번 더 전송한다. 400·401·403·404는 기록 계층에서 재시도하지 않는다. 실패한 기록은 기기에 저장하지 않으며 풀이 제출과 해설 열람은 계속할 수 있다.

## 교안 실습과 해설

학생의 페이지 진도에서 `guideAvailable`이 true일 때만 해설 버튼을 표시한다.
이 필드가 없는 서버에서는 버튼을 숨긴다. 제출 가능한 문제와 채점 대상 코드를 모두 제출하면
오답이 있어도 해설을 열 수 있다. 해설 조회 권한은 서버에서 다시 확인한다.
채점 기준 없는 실습은 읽기 완료로 저장하지 않는다.
본문 Python 예제도 실시간 실행을 지원하는 환경이면 기존 코드 세션과 표준 입출력을 사용한다.

## 학생 학습 현황

교안 관리 권한이 있는 직원이 담당 범위에서 조회한다. 저장소는 `src/entities/lesson/api/student-learning-repository.ts`다.

- `GET /v1/students/{studentId}/learning`의 선택 쿼리 `collectionId`로 교안을 한정한다. 응답의 `collections`는 전체 선택지이고 `pages`는 범위 내 페이지다. 오늘 집계는 서울 기준이며 활동 시간이 null이면 미측정, 0이면 0초로 표시한다.
- `GET /v1/students/{studentId}/learning/units/{unitId}/attempts`로 문제를 열 때만 제출 기록을 읽는다. 최신순 20건 중 같은 blockId와 kind만 표시하고 hasMore면 수신한 마지막 id를 beforeId로 전달한다. 답안과 피드백은 null일 수 있다. 화면에서 답안 원문을 별도로 저장하지 않는다.
- 403, 404는 접근할 수 없는 기록으로 알린다. 다른 범위로 이동하면 미완료 요청을 취소한다.

### 학습 목표별 평가

교안 관리와 피드백 작성 권한이 있는 담당자가 특정 교안을 선택한 뒤 평가를 펼쳐 조회한다. 저장소는 `src/entities/lesson/api/learning-assessment.ts`다.

- `GET /v1/learning-assessments/{studentId}/{collectionId}`의 items에는 목표별 기준, 풀이 근거, AI 제안 및 교사 확정 결과가 담긴다. 풀이 근거가 없으면 평가하지 않는다.
- 같은 경로의 `POST /suggest`는 직접 요청한 경우에만 objectiveKey, fingerprint를 보낸다. suggestedLevel은 null이면 제안 전, 0이면 미평가다. 교사 평가에 자동으로 채우지 않는다.
- `PUT /confirm`에는 목표와 근거 식별자 외에 교사가 선택한 level과 1~500자의 note를 보낸다. 두 작업 모두 응답의 전체 items로 갱신한다. 확정 후 근거가 바뀌기 전까지는 읽기만 가능하다. 409 또는 확정 결과 불명 시 다시 조회한 뒤 판단한다.
