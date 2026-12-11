# #507 학습 도구 공용 패턴 적용

기준은 main d34ded4와 reference-v14의 a-lessons, a-testing, a-certs, s-typing이다. Orca 브라우저에서 네 시안을 확인했다. 기존 API와 역할별 진입 경계를 유지하고 app 조립, 교안 본문·실습 엔진 및 #513 자동 저장은 수정하지 않았다.

## 적용

- a-lessons: 기존 courseLinks의 과정과 primaryLessonCollectionId로 대표 교안을 필터링한다. 권한으로 이미 걸러진 visibleCollections만 표시한다. 검색·빈 상태와 과정 선택을 함께 적용한다.
- a-testing: 기존 진단 목록을 과정별로 필터링하고 실제 문항 수·제한 시간을 표시한다. 제한 시간이 없는 데이터는 ‘시간 미설정’으로 표시한다. 기존 편집·초안 저장·게시·배정·검토 흐름을 유지한다.
- a-certs: 자격증 목록은 전체/사용 중 상태를 필터링한다. 자격증과 대회는 기존 분리 경로를 유지하며 대회 목록·공식 일정 링크·저장/게시 동작을 정리한다.
- s-typing: 현재 속도·정확도·최고/평균을 숫자로 표시한다. 이번 화면 세션의 기록이며 새로고침하면 초기화됨을 명시한다. 일반 UI 글꼴과 코드 고정폭 예외, 입력/Enter/가상 키보드를 유지한다.
- 먹색 기본 버튼, 화면별 최대 한 개의 브랜드 행동, 44px 조작 크기와 6/8px 토큰, 좁은 화면 줄바꿈을 적용한다.

## API gap — 승인된 제외 범위

| 시안 ID | 미구현 항목 | BE 후속에 필요한 데이터·계약 |
| --- | --- | --- |
| a-lessons | 교안 복제·보관 | 원본 collection ID, 복제 대상/새 ID·제목·챕터·자료 복제 범위, 보관 상태·해제 명령, version 충돌 처리, 편집/조회 권한 및 보관 교안 노출 정책 |
| a-testing | 레벨업 배치 표시 | 진단 ID/버전과 배치 대상 단계·과정의 연결, 배치 종류·현재 상태, 읽기 권한·빈 연결 값; 기존 점수대별 추천 단계와 별도 의미를 확정해야 함 |
| s-typing | 주간 기록·기록 보기 | 학생 ID별 연습 결과 저장/조회, 모드·속도·정확도·분량·완료 시각, 주간 집계 범위·시간대, 페이지네이션, 본인/담당자 권한, 빈 기록·실패 응답 |
| s-typing | 과정 코드 공급 | 학생에게 허용된 과정·단계와 연습 코드/언어·순서·버전, 배정/공개 범위 및 코드 없는 경우의 응답 |

없는 기능의 버튼이나 성공 메시지를 만들지 않았다. a-certs의 통합 관리 경로도 새로 만들지 않고 기존 자격증·대회 경로를 사용한다.

## 기존 데이터 계약

새 method/path, 요청·응답 DTO 또는 저장소는 추가하지 않는다. 교안 읽기·생성/저장은 entities/lesson/api의 기존 repository, 과정 연결은 courseLinks, 진단은 entities/testing/api/assessment-repository.ts, 자격증은 entities/student/api/student-certification-repository.ts, 대회는 entities/contest/contest-repository.ts의 기존 명령을 그대로 통과한다. 낙관적 version, 실패 반환과 재시도, 서버의 역할/담당 범위 검증 계약을 변경하지 않는다. 목록 필터는 이미 조회가 허용된 데이터에만 적용되며 클라이언트 필터가 서버 권한을 대체하지 않는다. 날짜 생성/변환이나 운영 데이터 변경은 없다. 타자는 기존 메모리 상태만 사용하며 서버 저장 또는 localStorage 영속화를 추가하지 않는다.

## 검증

- Node 24.22.2: `npm run typecheck`, `npm run ui:check` 통과. 최종 타입 검사에서 오류 없음.
- mock Playwright Chromium: 관련 9개 파일의 88개 고유 테스트 검증. 최초 84/88 통과 후 기존 40px 버튼 기대값을 44px 규격으로 갱신하고 신규 과정 선택자의 접근 가능한 이름을 수정했다. 영향 파일 재실행 17/17 통과, 마지막 타입 오류·배지 너비 수정 후 권한/신규 화면 테스트 재실행 31/31 통과했다.
- 대상: assessment-editor, assessment-message-flows, auth-permission-flows, learning-tools-patterns, lesson-course-link, lesson-management, lesson-read-permission, student-feedback-flows, student-contest-records.
- 신규 6개 테스트: 1280×720, 768×1024, 390×844의 과정·상태 필터, 진단 편집 진입, 실제 문항·시간, 버튼/목록 bounding box와 문서 가로 overflow, 인접 통계 정렬, 배지 너비, 타자 입력·Enter·새로고침 초기화를 검증했다.
- 위 세 너비에서 교안·진단 목록/편집·자격증·대회·타자의 실제 브라우저 캡처를 확인했다. 태블릿 상태 배지 늘어짐을 수정했으며 타자 키보드의 좁은 화면 내부 스크롤을 유지했다. 캡처는 [screenshots](screenshots)에 보관한다.
- 실행 포트 4175(최초), 4176(재검증), workers 2. 기본 playwright.config를 상속한 임시 설정에서 baseURL/webServer를 지정했고 임시 설정은 커밋하지 않는다.
- 로컬 상세 로그: `/tmp/507-e2e.log`, `/tmp/507-focused.log`, `/tmp/507-final-e2e.log`, `/tmp/507-typecheck-final.log`, `/tmp/507-ui-final.log`. 최종 diff 공백 검사 통과.

실제 API·DB·운영 검증은 실행하지 않았다. 요청에 따라 로컬 전체 verify는 생략하고 원격 CI가 전체 회귀를 판정한다. 병합·배포는 하지 않는다.

## 위험과 복구

공유 페이지 CSS가 진단 학생 화면 및 자격증 열람에도 적용되므로 관련 권한·학생 흐름을 함께 검증했다. 영속 데이터 계약은 변하지 않으며 문제 발생 시 이 PR 커밋을 revert한다. API gap의 BE 후속과 원격 전체 CI 판정은 남아 있다.
