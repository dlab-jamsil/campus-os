# 개인 학부모 포털 (#494)

## 구현 전 기준

승인 v14의 `a-links`, `p-enter`, `p-error`, `p-home`, `p-report`,
`p-report-list`, `p-curriculum`, `p-curriculum-detail`, `p-works`,
`p-home-makeup`, `p-schedule`, `p-makeup-pick`을 실제 브라우저로 확인했다.
기준본은 [70450b3](https://github.com/dlab-jamsil/dlab-jamsil-campus/tree/70450b34787fca4a6ebd7034469960d68deb9d0c/docs/design/2026-12-v14)이다.

- 보호자는 30초 안에 입장 확인을 마치고 아이의 공유 기록과 지금 배우는 과정을 찾는다.
- 먹색 머리말·흰 기록 면·모바일 하단의 홈/리포트/커리큘럼/포트폴리오/일정 순서를 유지한다.
- 입장 제목은 `우리 아이 학습 기록`, 버튼은 `확인하고 들어가기`다. 공통 주소에서 처음 연결할 때 보호자 휴대폰 번호 끝 4자리와 확인번호 6자리를 입력하며 확인 실패 때 입력을 보존한다.
- 홈은 공유 리포트 → 출석·다음 수업 → 보강 → 개인 커리큘럼 순서다. 과거 리포트는 학기·과정·단계·공유일이 보이는 바텀 시트에서 고른다.
- 리포트 상세의 `인쇄·PDF 저장`은 브라우저 인쇄 창(`window.print`)만 연다. PDF는 인쇄 창의 `PDF로 저장`으로 만들며 서버에서 생성하지 않는다. 인쇄본은 A4이고 첫머리에 학원·학생 이름, 이어서 리포트만 남긴다. 셸 제목·머리말·탭·리포트 선택 창·연락처·링크·버튼은 인쇄하지 않고, 결과는 배경색 없이 글자와 테두리로 구분한다. 학습 지표 블록은 통째로 다음 쪽으로 넘기고, 다른 블록은 이어지되 출결 요약·출결 기록 줄·목표·카드·기록 항목은 한 쪽에 남기며 블록 제목이 쪽 끝에 홀로 남지 않는다. 접힌 출결 상세 기록은 인쇄할 때만 펼친다. 인쇄 준비 중 다른 리포트를 고르면 그 인쇄는 취소한다. 인쇄 규칙은 `pages/parent/ParentReportPrint.module.css`와 각 소유 module의 `@media print`에 둔다.
- 커리큘럼은 #492 공용 보드/상세를 재사용한다. 11개 과정·11개 연결, 모바일 두 열과 모든 카드 설명, 트랙 파스텔, 현재 주황 실선·다음 먹색 점선·완료 글자, 누름 단서와 원문 레벨업 조건을 유지한다.
- 작품은 대표 작품과 과정별 목록, 학생 설명과 공개 강사 한마디를 보여 준다. 재생·실행이 없는 자료에 재생 버튼을 꾸미지 않는다.
- 승인 작품 영상은 카드 안에서 재생한다. 서명 주소가 만료돼 재생이 멈추면 `/v1/parent/works`(리포트는 `/v1/parent/reports`)를 다시 읽어 새 주소로 한 번 자동 복구하고 재생 위치를 유지한다. 내부 portfolio API·권한은 쓰지 않는다.
- 영상 상태는 재생 실패(다시 시도·새 창), 외부 영상 사이트(YouTube·Vimeo의 영상 ID를 읽을 수 있으면 `youtube-nocookie.com`·`player.vimeo.com` 고정 origin의 sandbox iframe으로 화면 안에서 재생하고 새 창 링크를 함께 둔다. 플레이어 요청에는 origin만 보내 `/parent` 경로가 새지 않게 한다. 그 외 외부 사이트는 새 창 링크), 이 브라우저가 재생할 수 없는 형식(새 창 링크), 주소 없음(다시 불러오기)으로 나누고, 실패·미지원·주소 없음에서는 작품 설명과 작품 링크를 대체 자료로 안내한다.
- 입장의 `확인하고 들어가기`, 홈의 `이 리포트 읽기`, 보강 선택의 `선택한 시간으로 확정하기`에 화면별 핵심 행동으로 `button-brand`를 명시한다. 기본 확인·관리 작업은 먹색이다. 강조색은 현재 과정과 화면의 핵심 작업 하나에만 사용한다. 본문 16px·보조 14px·터치 44px과 긴 한국어·200% 확대를 시안의 작은 글자보다 우선한다.
- 로딩·빈 상태·조회 실패·세션 만료를 구분한다. 서버가 구분하지 않는 입장 거절 원인과 잔여 횟수는 추정하지 않는다.

## 진입과 세션 경계

공통 주소는 `/parent`다. 기존 학생별 주소 형식은 `/parent#key=<linkToken>`이다. fragment는 HTTP 경로·query로 전송되지 않는다.
최초 진입에서 링크 키만 메모리와 `sessionStorage`로 옮기고 `history.replaceState`로 주소에서 즉시 제거한다.
주소에 키가 없으면 같은 탭의 저장된 링크 키를 사용한다. 새 링크는 이전 키를 교체하며 잘못된 새 키는 이전 키를 지운다.
학생별 링크로 진입하면 키와 challenge는 확인 POST body로 보내고 전용 세션은 `X-Parent-Session` 헤더로만 보낸다.
운영 Bearer 주입·자동 JWT refresh와 분리하며 기기 연결을 사용하지 않는 요청은 `credentials: omit`, `cache: no-store`,
`referrerPolicy: no-referrer`를 사용한다. 세션 토큰은 메모리에만 두며 로그·분석에 비밀을 보관하지 않는다.

학생별 링크로 입장한 경우 같은 탭의 새로고침이나 휴대폰 백그라운드 탭 재로딩 뒤에는 같은 알림톡의 인증번호를 확인한다. 기기 기억에 동의했다면 같은 링크에 연결된 기기 키로 입장하고 실패 시 번호 입력으로 돌아간다.
기본 설정에서 세션 저장소는 다른 탭·창과 공유되지 않으며 새 탭에서는 받은 링크를 열어야 한다(브라우저가 탭 복제나 opener로 초기 값을 복사할 수는 있다).
저장소 접근이 차단되면 기존 메모리 동작을 유지하므로 새로고침 뒤 받은 링크가 필요하다.
나가기·clear는 탭에 저장된 키를 지우고, 입장 API의 401도 만료·폐기·잠금과 일반 확인 실패를 구별할 수 없어 저장된 키를 지운다.
이 경우 현재 화면의 입력과 메모리 재시도는 유지하고, 재확인 성공 시 유효한 링크 키를 다시 저장한다. 조회 API의 세션 401은 링크 무효로 단정하지 않는다.
세션이 만료되면 개인 데이터를
즉시 지우고 같은 탭에 남은 링크로 다시 확인할 수 있다. 명시적인 세션 종료는 서버 logout과
로컬 메모리 폐기를 구분하며 네트워크 실패를 서버 폐기 성공으로 표현하지 않는다.
직접 `/parent/curriculum` 진입이나 임의 student/campus query로 개인 데이터를 조회하지 않는다.

### 알림톡 공통 버튼

뿌리오에 등록할 웹 버튼 주소는 `https://dlabjamsil.com/parent`다. 승인된 정보성 원문을 그대로 가져오고 발송 방식은 알림톡만 사용한다. 아래 문구는 등록 예시다.

> #{학생이름} 학생의 학습 리포트가 도착했습니다. 아래 버튼을 눌러 확인해 주세요.
>
> 확인번호 #{parentCode} (최대 48시간 이내 사용)

학생별 피드백 본문에도 `#{parentCode}`를 넣을 수 있다. 문자 작성 화면에서 보낼 때는 해당 보호자의 학생별 링크가 미리 발급되어 있어야 한다. 리포트 발송 화면에서는 관리자가 새 링크를 발급할 수 있다. 확인번호와 개별 링크 변수는 함께 쓰지 않는다.

최신 확인번호는 한 번만 쓸 수 있다. 확인번호와 교환한 키는 탭 저장소에 저장하지 않는다. 기기를 기억하지 않고 페이지를 다시 열거나 번호가 만료된 경우 새 번호를 받아야 한다.

### 기기 연결

- 개별 링크는 자녀별 별도 기기 키를 30일 동안 전용 쿠키에 보관한다. 나가기 후와 공통 주소 재방문 시 가린 이름과 ‘기록 열기’를 먼저 보여 준다. ‘다른 방법으로 들어가기’를 선택하면 휴대폰 번호로 들어갈 수 있다. 기기 기억을 개별 삭제하기 전에 가린 이름과 새 인증번호가 필요하다는 안내를 표시하고 ‘취소’에 초점을 둔다. 세부 계약은 [API 문서](API_CONTRACTS.md)를 따른다.
- 공용 주소의 확인번호로 입장할 때 ‘이 기기에서 기억하기’를 직접 선택한 경우에만 확인 성공 후 같은 브라우저의 공통 주소에서 다시 입장할 수 있다. 자녀마다 한 번씩 연결한다. 여러 명이면 가린 이름으로 먼저 선택한다. 번호로 전체 학생을 검색하지 않는다.
- Pages 프록시는 같은 출처의 기기 연결 요청에서만 `X-Parent-Device`와 `credentials: same-origin`을 사용한다. 최대 6개의 공용 기기 키를 마지막 등록 후 30일 동안 HttpOnly·Secure·SameSite=Strict 쿠키에 보관한다. 브라우저의 로컬 저장소에는 자녀별로 가린 이름, 키의 SHA-256 식별자와 등록 후 30일의 표시 기한만 둔다.
- 프록시는 선택한 링크 키를 challenges와 verify 요청 본문에만 넣는다. 쿠키는 백엔드로 전달하지 않는다. 만료·폐기·잠금과 번호 확인은 기존과 같이 서버에서 처리한다. 나가기 후에도 기기 연결은 남는다. 입장 화면의 ‘휴대폰 번호로 입장하는 자녀 모두 연결 해제’는 대상 확인 후 공용 기기의 쿠키와 자녀 목록을 함께 지운다.

## 확인한 API 출발 계약

BE [PR #389](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/pull/389)의
[f29cfba 계약](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/f29cfbaf042c8d43e6dbf7c92f6052d9bc46ec13/docs/PARENT_PORTAL_API.md),
controller와 DTO를 읽었다. 수정 head의 문서·모델과 출발 head 대비 차이를 대조했다. controller/DTO/OpenAPI shape는 같으며 회차 강의실·연결 보강 시각·취소/완료 기록·만료 정밀도·한 revision의 개인 위치 읽기가 보정됐다. 이는 FE 실통합이나 최종 운영 승인의 근거는 아니다.
아래 경로 앞에는 `/api`가 붙는다.

| 인증 | method / path | 결과·요청 |
| --- | --- | --- |
| ADMIN Bearer | GET `/v1/parent-links?page=&size=` | 학생별 최신 링크, 미발급 `link: null` |
| ADMIN Bearer | POST `/v1/parent-links/students/{studentId}/send` | `{guardianRelationId, expiresAt, idempotencyKey}` → 202 `{linkId, deliveryId, status}` |
| ADMIN Bearer | POST `/v1/parent-links/{id}/revoke`, `/unlock` | `{version}` → 최신 링크; 409 때 재조회 |
| ADMIN Bearer | GET `/v1/parent-links/{id}/history` | 최근 감사 이력 |
| 없음 | POST `/v1/parent/challenges` | `{linkToken}` → 일회 challenge, 5분 |
| 개별 링크 | POST `/v1/parent/link-codes/verify` | 인증번호 확인 200 또는 만료 번호 재발송 접수 202 |
| 개별 링크 | POST `/v1/parent/link-codes/resend` | 직접 재요청 202 |
| 기기 쿠키 | POST `/v1/parent/link-devices/session`, `/forget` | 기기 입장 200 또는 해제 204 |
| 공용 주소 | POST `/v1/parent/verify` | `{linkToken, challengeToken, phoneLast4}` → 30분 이내 전용 세션 |
| 전용 세션 | POST `/v1/parent/logout` | 204 |
| 전용 세션 | GET `/v1/parent/summary`, `/curriculum` | 공유 요약; 검증된 campusId와 개인 위치 |
| 전용 세션 | GET `/v1/parent/reports`, `/report-plans`, `/attendance`, `/makeups`, `/works` | `{items,total,page,size}`; size 1–100 |
| 전용 세션 | GET `/v1/parent/schedule?from=&through=&page=&size=` | 캠퍼스 날짜 범위 양끝 포함; 정규/보강/시험 시각 의미 보존 |
| 없음 | GET `/v1/public/campuses/{campusId}/curriculum` | 검증된 세션에서 얻은 캠퍼스의 게시본; 미게시 404 |

시각은 UTC Instant, 수업 날짜/로컬 시간은 summary의 캠퍼스 timezone을 따른다.
현재·다음·단계·다음 수업·최신/예정 리포트와 일부 보강 시각·강의실은 nullable이다.
400 형식, 401 일반 확인 실패/세션 무효, 403 관리자 권한, 404 scope 밖,
409 stale version/복구 불가, 422 관계·만료 validation, 429 시도 제한, 500과 네트워크 오류를 구분한다.
매 확인 재시도는 새 challenge를 사용한다. 보호자 세션 scope 외 조회와 mutation은 만들지 않는다.

## 미완료 계약과 후속 gate

- 보강 후보 조회·선택은 아래 BE #405 계약을 따른다. 확정 뒤 변경·취소와 당겨 보강은 학원·강사 영역이며 학부모 화면에서 임의 mutation을 만들지 않는다.
- 리포트 body는 공유 delivery의 문자열이다. 세 문단 필드로 추정하지 않으며 전체 출결·작품을 특정 과거 리포트의 snapshot으로 표시하지 않는다. 리포트별 출결·연계 작품은 추가 계약이 필요하다.
- 인증 전 연락은 배포 브랜드 설정(`VITE_BRAND_PHONE`, `VITE_BRAND_KAKAO_URL`)의 공개 값을 사용한다. 값은 학원의 공식 안내에서 확인해 배포 환경에만 둔다. 값이 없으면 해당 연락 버튼을 숨기고 안내 문장만 보인다. 임의 캠퍼스·링크 값으로 연락 URL을 조립하지 않으며 런타임에 공식 사이트를 조회하지 않는다.
- 최종 BE 수정 head, 실제 FE/BE HTTP·DB 통합, 로컬 production Pages proxy, 운영 ingress IP와 원격 Pages 검증은 각각 별도 근거로 기록한다.

## 보강 선택 (#531)

홈에서는 미확정 보강 건수와 시간 고르기 링크를 한 번만 표시한다. 미확정 보강이 한 건이고 해당 기록을 찾으면 바로 선택 화면으로 이동한다. 여러 건이거나 해당 기록을 찾지 못하면 일정 목록으로 이동한다. 확정된 보강은 일시와 반을 표시하고 변경·취소는 학원에 문의하도록 안내한다. 선택과 확정에는 같은 ID의 결석 기록과 실제 시각을 표시한다. 서버 확정 시각이 후보와 다르면 서버 시각을 우선한다.

- 일정에서 미확정 보강을 고르면 `/parent/makeup/:id`로 이동한다. 첫 안내에서 ‘나중에’를 눌러도 서버 상태는 바뀌지 않으며 홈과 일정에 미확정 보강이 남는다.
- BE #405 후보 API의 PREPARING은 message만, SHARED 빈 목록은 학원 문의와 재조회, CLOSED는 홈·일정 확인 안내를 표시한다. 제외·지난 후보와 내부 사유·계정 ID는 표시하지 않는다.
- 학부모 전용 세션으로 후보 GET과 선택 POST만 추가 허용한다. `{sessionId, version}`으로 선택하면 승인 없이 확정하며 409 또는 응답 불확실 시 목록을 새로 읽고 다시 선택하도록 한다. 변경·취소는 학원에 문의한다.
- 확정 후 summary·makeups·schedule을 갱신한다. 일정 API의 통합 페이지에서 정규·보강·시험을 시작 시각순으로 표시하며 서버 페이지 경계는 그대로 유지한다.
- #511 병합 뒤 base를 main으로 바꿔 병합, BE #405 배포 뒤 병합.
