# v14 구현 합의와 완료 판단

구현 상태 확인: **2026-12-09**, 시안 승인: **2026-12-02**. 승인 44개 화면은 [README](README.md)와 [screens.html](screens.html)을 사용한다. 이 문서는 승인 디자인 공통 기준, 학부모 v14 변경, 독립 리뷰 합의와 확인 시점의 main 반영 범위를 정리했다. 개인 작업 경로·세션 ID·과거 전체 진행 로그를 포함하지 않는다. 이전 댓글의 테스트 수와 CI 상태는 작성 당시 기록이며 현재 head의 승인 근거가 아니다.

## main 반영 상태

확인한 main은 [46e58f6b1b6ad013290116fe9911c4779cbe6280](https://github.com/dlab-jamsil/dlab-jamsil-campus/commit/46e58f6b1b6ad013290116fe9911c4779cbe6280)이다. 아래는 Git 이력과 PR 병합 상태이며 운영 배포·실제 API 검증이나 44개 화면 전체의 완료 선언은 아니다.

| 이슈 / PR | 확인 상태와 범위 |
| --- | --- |
| #484 / [#485](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/485) | main 반영: 공통 토큰·메뉴·배지와 먹색 기본 버튼. 개별 화면 전체의 구현과 구분한다. |
| #486 / [#487](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/487) | main 반영: 기존 `a-home`의 학기 노선·연락할 학생·공유 입력과 권한/조회 오류 표현. 학부모 홈 범위는 포함하지 않는다. |
| #505 / [#510](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/510) | main 반영: `a-operations`, `a-messages`. 운영기록 인라인 편집은 서버 수정 계약 후속이며 UNKNOWN 문자 결과는 재조회한다. |
| #507 / [#515](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/515) | main 반영: 교안·진단·자격증·대회 안내·타자 연습의 공통 목록/기록 패턴. 타자는 이번 브라우저 연습 기록이다. |
| #508 / [#517](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/517) | main 반영: `a-instructors` 읽기·편집과 선택 URL 복원. 기존 지원 권한과 계정 동작을 유지한다. |
| #498 / [#501](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/501) | main 반영: 로그인 없는 정적 `/curriculum-guide/`. 관리 게시 API·개인 위치 인증 완료와 구분한다. |
| #506 / [#514](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/514) | main 반영: 상담·학기 피드백 읽기/편집. 피드백 제외·복원과 관리자 검토는 [#564](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/564)(#535)로 이어졌다. AI 초안과 별도 보호자 공개 계약은 후속이다. |
| #489 / [#516](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/516) | main 반영: 재원생 읽기/편집·휴원/퇴원·중간 합류. 목록 옆 통합 편집([#566](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/566))과 운영 요약·복귀 알림([#567](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/567)), 프로필·재원 이력([#537](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/537))이 이어졌다. 실제 BE 통합은 별도로 확인한다. |
| #488 / [#509](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/509) | main 반영: `a-schedule`의 오른쪽 읽기·편집 패널과 `a-attendance` 출결 일괄 처리. 강의실별 열 기본 보기는 #555에서 추가한다. |

#496은 #505~#508의 화면별 작업으로 나뉘었다. 일부 하위 PR의 병합을 #496 전체나 학부모·작품·커리큘럼 관리 API의 완료로 확대하지 않는다. 기존 v12 비교 보고서·PR 제목은 당시 기록으로 보존하며, 후속 화면 비교에는 이 v14 기준본과 현재 [디자인 계약](../../DESIGN_CONCEPT.md)을 함께 사용한다.

## 우선순위와 경계

1. 부모님이 로그인 없이 전체 커리큘럼을 읽는 공개 링크가 최우선이다. [FE #498](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/498)의 정적 공개본은 PR #501로 main에 반영됐다. #527에 따라 임시 정적 자료를 제거하고 기존 `/curriculum-guide/`에는 빌드 설정에 따른 이동 또는 새 링크 안내를 남기면서 [FE #492 / PR #497](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/497)의 게시 API 기반 공개 진입으로 이어간다. 정적 페이지가 편집·게시·학생 배치 API를 완료한 것은 아니다.
2. [BE #383](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/issues/383) 인증·학생 범위 커리큘럼 계약과 FE #492 공용 보드를 연결해 [FE #494](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/494)의 개인 조회를 우선한다. FE #493 작품 UI 완료와 보강 정책 결정을 선행 조건으로 두지 않는다. 나머지 포털 범위는 유지한다.
3. 보강 후보·신청·변경·취소와 당겨 보강은 정책·API 후속 gate로 추적한다. 읽기·인증을 먼저 제공하고 미구현 mutation 성공을 반환하지 않는다.

공개 전체 게시 내용과 인증 후 개인 위치는 별도 경계다. 공개 응답에 학생명·현재/다음/완료·내부 초안·개인 bindings를 포함하지 않으며 미인증 studentId나 임시 인증으로 개인 조회를 우회하지 않는다.

공개본은 최초 HTML의 교육 필드·상세 그림·`slots`·`classLabel`·운영기간·휴강일·대회 시기·미정 안내를 보존하며 `data.js`는 v14와 바이트가 같다. 사용자 최종 요청에 따라 모바일 11개 카드의 원본 학습 요약을 모두 표시하고, 상세/달력의 주간 시간 pill·횟수 합계를 제거해 등록한 반 기준임을 안내한다. 원본 시간은 전체 시간표와 날짜별 개설 시간에 남기며 표시용 `classLabel`의 정확한 접미사 ` (시간대 중 선택)`만 제거한다. 그림의 가상 인명은 중립적인 교육 예시로 표시한다. 이 제품 표시 변경은 원본 사본을 수정하지 않으며 상세 근거는 [공개 커리큘럼 안내](../../PUBLIC_CURRICULUM_GUIDE.md)를 따른다.

원본 안내 데이터와 실제 LMS 개인/roster 데이터를 혼동하지 않는다. 정적 경로에는 DB 인입이 필요 없으며 후속 API 연결에서 필요한 DB 인입은 중복 없이 진행한다. 이 문서 PR은 이미 별도로 병합된 공개 제품의 배포 여부를 검증하거나 변경하지 않는다.

## 공통 디자인과 업무

- 목록 → 읽기 패널 → 같은 위치의 편집 → 영향 확인을 유지한다. 휴원·퇴원·보관은 삭제가 아니다. 결제 메뉴는 후속 범위로 숨긴다.
- 먹색 탐색 영역·흰 표면·시스템 UI 글꼴·6/8px 모서리를 사용한다. 메뉴·배지의 장식 원, 제목 앞 색 네모, 선택 행 왼쪽 강조선, 무동작 추가 카드를 되살리지 않는다. 학생 이름은 버튼처럼 꾸미지 않는다.
- main의 공통 버튼은 먹색이 기본이다. 저장·게시·확인 문구만으로 주황색을 적용하지 않으며 화면당 핵심 작업 하나만 명시적 브랜드 변형을 사용한다. 비활성·키보드 포커스·터치 크기 계약은 유지한다.
- 보조 텍스트 링크는 먹색과 밑줄로 쓰고, hover는 밑줄 두께만 바꾼다([#487](https://github.com/dlab-jamsil/dlab-jamsil-campus/pull/487)).
- 오렌지가 허용되는 현재 위치·선택의 예는 현재 주차, 진행 중 시간대, 커리큘럼 ‘지금’(오렌지 실선)이며, ‘다음’은 먹색 점선으로 구분한다.
- 공통 비색상 규격과 접근성은 [SHARED_INTERFACE](../../SHARED_INTERFACE.md), 검증은 [UI_ACCEPTANCE_PROTOCOL](../../UI_ACCEPTANCE_PROTOCOL.md)을 따른다. 시안의 작은 글자까지 그대로 복제하지 않는다. 기존 교안 본문·코드 글꼴 예외는 유지한다.
- 일반 완료/지난 상태와 **커리큘럼 완료 카드의 트랙색 유지 예외**를 구분한다. 카드의 현재/다음 테두리, 완료 글자, 현재 과정 요약·배우는 내용 보기·누름 단서·레벨업 꼬리표와 조건 문장을 보존한다.
- 새로고침과 조회·저장·권한 오류를 실제 API에 맞춘다. 출결·피드백·학생·시간표를 localStorage authoritative data나 toast만의 성공으로 대체하지 않는다.

## 화면과 이슈 매핑

FE 링크는 이 저장소, BE 링크는 [백엔드](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/issues) 이슈다. 화면의 공유 부분은 해당 이슈 경계 안에서 조합한다.

| FE | 화면 ID | BE / 범위 |
| --- | --- | --- |
| [#484](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/484) | 공통 토큰·메뉴·배지, `pattern` | API·권한 유지, PR #485 main 반영 |
| [#486](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/486) | `a-home` | 기존 운영 홈만, PR #487 main 반영; 학부모 기능 제외 |
| [#488](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/488) | `a-schedule`, `a-attendance`, `pattern` | 기존 academic/attendance·BE #376 |
| [#489](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/489) | `a-students`, `a-student-edit`, `a-confirm`, `a-hold`, `a-join`, `pattern` | BE #379 |
| [#490](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/490) | `a-profile` | 기존 학생 조회 + BE #382 |
| [#491](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/491) | `t-home`, `t-class-start`, `t-class-end` | BE #380/#379, 문자·출처 API 보완 |
| [#492](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/492) | `a-curriculum`, `a-curriculum-detail`, `a-curriculum-edit`, `a-placement`, `s-curriculum`, `p-curriculum`, `p-curriculum-detail` | BE #381, 보호자 인증은 #383/#494 |
| [#493](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/493) | `s-home`, `s-works`, `a-proxy`, `a-profile`, `t-home` 작품 영역 | BE #382; 실행·파일은 #384/#495 |
| [#494](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/494) | `a-links`, `p-enter`, `p-error`, `p-home`, `p-report`, `p-curriculum`, `p-curriculum-detail`, `p-works`, `p-home-makeup`, `p-schedule`, `p-makeup-pick`, `p-report-list` | BE #383 + #492 공용 컴포넌트; 보강 mutation 후속 gate |
| [#495](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/495) | `run-spec`, `a-proxy`, `s-works`, `p-works` | BE #384 |
| [#496](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/496) | `a-operations`, `a-messages`, `a-counseling`, `a-feedback`, `a-lessons`, `a-testing`, `a-certs`, `a-instructors`, `s-typing` | 기존 계약·업무 유지; #505~#508 분할, 위 main 반영 표 참조 |
| 부모 [#483](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/483)의 보강 후속 | `t-makeup-advance` | 시작/종료 팝업과 별도 정책·API/구현 범위 |

## 커리큘럼

- 11개 고정 과정·원본 graph/좌표를 사용한다. 연결 탭은 화살표 조회와 LMS 반·대회 bindings 편집이다. PC를 트랙별 표나 직선 목록으로 바꾸거나 자유 화살표 편집을 추가하지 않는다.
- 카드·상세·단계·시간표·대회 내용의 초안 저장, 미리보기, 원자적 게시, revision 충돌을 구분한다. LMS 반을 시간표의 단일 원천으로 쓰고 기존 학생 이력을 유지한다.
- 실제 계약: [CURRICULUM_BOARD_API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/7dac1b287c3e2ae173dc30ce0c33ecfaa4b2b280/docs/CURRICULUM_BOARD_API.md). `/api` context 아래 공개 게시본·인증 시간표·학생 배치 API가 분리되어 있다. 최초 미게시 revision 0과 미게시 404를 성공 화면으로 숨기지 않는다.
- 2026-12-02 독립 리뷰에서 **학생 current fallback의 날짜 경계** 문제가 발견됐다. 이 링크의 당시 구현을 최종 승인으로 보지 않으며 수정 head·기간 경계 회귀·독립 재검토가 FE #492/BE #381의 완료 gate다. 공개 정적 PR #501 병합만으로 이 gate를 해소하지 않는다.

## 학부모 v14와 보강

- 탭: 홈/리포트/커리큘럼/포트폴리오/일정. 입장 제목 **우리 아이 학습 기록**, 버튼 **확인하고 들어가기**.
- 홈의 공유 리포트는 **이 리포트 읽기**로 연다. 없으면 준비 중과 실제 예정일·지난 리포트 진입을 제공한다. `p-report-list`에서 학기·과정별 공유 리포트를 고르고 예정 항목과 미공유 초안을 구분한다.
- `p-home-makeup`의 나중에 이후에도 홈·`p-schedule`에 보강 필요를 남긴다. 정규·보강·테스트와 지난 보강을 실제 날짜순으로 읽는다.
- `p-makeup-pick`: 평일 포함 실제 같은 과정 수업, 결석한 주 다음 주와 다다음 주. 정원·마감·정원 초과 차단 없음.
- **미정**: 즉시 확정 또는 학원 확인, 같은 과정의 다른 반 허용. 시안의 전날까지 변경은 확정 정책이 아니다. 조회와 인증을 먼저 제공하고 후보 조회·신청·변경·취소·기간 판정은 정책/API 후속으로 분리한다. 보호자 mutation 권한은 인증된 해당 학생에만 묶고 학사 전역 권한을 부여하지 않는다.
- `t-makeup-advance`: 학생·빠질 수업·보강 날짜/시간·사유·명시적 문자 토글을 다루는 강사·데스크의 예외 등록 후속이다. 예정 등록은 실제 출석 완료가 아니다.
- 시안의 12/18 리포트, 결석 11/28, 후보 12/1–12/13, 다음 수업 12/5, 테스트 12/19는 상수가 아니다. 캠퍼스 시간대와 실제 날짜로 계산한다.

## 학생 상태와 강사 수업

- [STUDENT_LIFECYCLE_API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/afa465a89d77a1ff9d0c9bc02cd0400d0ae7f18f/docs/STUDENT_LIFECYCLE_API.md): 시작 포함·복귀일 미포함, 미래 예약/현재 상태 분리, version·멱등성·복귀 실패를 확인한다. 자리 유지는 경고이며 capacity/정원 차단을 되살리지 않는다. 과거 roster·수강·출결·피드백·작품 이력을 보존한다.
- 기본정보 `status` 생략/null 시 서버 잠금 후 현재 상태를 보존해야 한다. `confirmRegistration`만으로 ACTIVE 전환하지 않는다. FE #489/PR #516은 main에 반영됐으며, 실제 연결할 BE #379 수정 head의 계약·동시성 검증은 독립 확인한다.
- [CLASS_LOG_API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/c6a02406fde143df45384550499da4f474c53685/docs/CLASS_LOG_API.md): 기록+선택 학생 메모+데스크 전달은 한 트랜잭션이며 일부 실패는 전체 롤백한다. FE가 메모/운영기록 API를 중복 호출하지 않는다. 응답 유실은 clientSubmissionId·작성자·내용 재조회로 복구한다.
- 미작성은 실제 session 종료와 유효 roster/실제 출석 근거로 판정한다. 실제 session 없는 보강이나 replacement 참조만 있는 보강은 수업 진행으로 추정하지 않는다. 휴원·중간 합류·퇴원과 보강 roster 연결은 실제 DB 통합 회귀로 확인한다.
- 강사 문자 담당 범위·수신자·발송/조회/FAILED 재시도와 출결 입력 출처에 API 공백이 있다. 캠퍼스 전체 문자 권한을 강사에게 열지 않는다. `status`/`checkedAt`만으로 키오스크 출처를 추정하지 않고 과거 출처는 nullable/UNKNOWN으로 구분한다. UNKNOWN 문자는 성공·자동 재시도가 아니다. 수업 기록 구현이 문자 연결 완료를 의미하지 않는다.

## 작품과 실행

- [PORTFOLIO_API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/acb39009a5d34ea6f0474b9d49c29debc0d4b701/docs/PORTFOLIO_API.md): 학생 소유와 최초 업로더·검토자·공개 이력을 보존한다. ADMIN 또는 담당 INSTRUCTOR+STUDENT_RECORDS의 명시적 **올리고 공개**만 생성·제출·승인을 원자 처리한다. 초안/일반 제출은 자동 공개하지 않으며 학생은 승인할 수 없다. STAFF 신규 작품 권한은 없다.
- BE #382/FE #493의 HTTPS URL 메타데이터는 실제 파일/미디어 검증이 아니다. upload/complete/read·폐기/만료·재생·실행 capability는 BE #384/FE #495에 남는다. 기존 교안 attachment ID를 작품에 임의 연결하지 않는다.
- Scratch/Entry·웹 앱의 공식 지원 조건과 실제 검증을 구분하고, Streamlit은 배포 링크, PyQt/tkinter는 기본 영상 대체다. pygame/pygbag·turtle은 지원 계약이 있을 때만 실행한다. 실행은 별도 origin·sandbox·CSP·허용 메시지 계약을 사용하고 LMS 세션·비밀키를 전달하지 않는다.

## 독립 리뷰와 완료 gate

각 구현 이슈는 **시안 일치도**와 **기획 적합성**을 독립 검토한다. CI 성공이나 담당자의 완료 보고만으로 승인하지 않는다.

1. 리뷰 SHA와 담당 화면 ID를 명시하고 실제 제품/기준본을 1280×720, 768×1024, 390×844에서 비교한다. 순서·배치·화살표·트랙색·문구·누름 단서·패널/시트·빈/오류 상태와 인접 요소 정렬을 확인한다. 접근성에 따른 차이는 이유를 기록한다.
2. 진입→조회→편집→확인→결과/복구를 따라가며 권한 확대·가짜 저장·중복 발송·예약/출석 혼동·기록 유실·임의 정책을 찾는다. BE는 이 흐름을 지원하는 실제 API를 평가하며 아직 없는 FE를 완료로 평가하지 않는다.
3. API/화면의 날짜·상태·nullable·409·인증/캠퍼스/담당 경계를 대조한다. mock, 실제 DB, 실제 브라우저, 운영 검증의 성공·미실행을 구분한다.
4. 최종 head의 CI·열린 리뷰·선행 PR·통합 후 검증을 확인한다. V73 학생 휴원 → V74 커리큘럼 → V75 수업 기록 → V76 작품 → V77 보호자 인증의 통합과 별도 OpenAPI PR #378 충돌을 확인한다.

결론은 병합 후보 / 수정 후 재검토 / 의존성 대기로 남기며 근거와 수정 소유자를 기록한다. 이 문서 PR은 기준 공유만 수행하며 main 직접 변경·병합·태그·운영 배포를 하지 않는다.
