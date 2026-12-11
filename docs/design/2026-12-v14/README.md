# 승인 디자인 기준본 v14

2026-12-02 승인된 **44개 화면**과 커리큘럼 원본을 공유한다. 이 디렉터리는 교육·시안 예시이며, 제품 구현·API 연결·운영 배포 완료를 의미하지 않는다. 합의와 미정 정책은 [IMPLEMENTATION.md](IMPLEMENTATION.md)를 함께 읽는다.

관리자·학생·기존 강사 화면의 디자인 원칙은 이전 승인 내용과 같다. v14는 학부모 화면을 보완하고 5개 화면을 추가했다. 과거 Claude artifact의 버전을 v14라고 가정하지 않고 이 저장소의 **전체 commit SHA로 고정한 링크**를 비교 기준으로 사용한다.

2026-12-09 확인한 main에는 공통 디자인(#484/#485), 운영 홈(#487), 운영기록·문자(#510), 학습 도구(#515), 강사(#517), 공개 커리큘럼(#501), 상담·피드백(#514), 학생 상태(#516)와 시간표 읽기·편집 패널(#509)이 반영됐다. [구현 상태와 남은 범위](IMPLEMENTATION.md#main-반영-상태)에 확인 SHA와 PR을 기록하며, 원본 시안의 보존과 제품 구현 상태를 구분한다.

## 브라우저에서 보기

GitHub의 `screens.html` blob 링크는 **HTML 소스 보기**다. 브라우저 렌더링은 해당 SHA의 저장소를 내려받거나 checkout한 뒤 저장소 루트에서 실행한다. 일부 HTML만 내려받으면 iframe·캐릭터 이미지가 빠지므로 이 디렉터리 전체를 유지한다.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs/design/2026-12-v14
```

- 화면 모음: <http://127.0.0.1:8080/screens.html>
- PC 커리큘럼: <http://127.0.0.1:8080/curriculum/index.html>
- 모바일 커리큘럼: <http://127.0.0.1:8080/curriculum/mobile.html>
- 특정 화면: 화면 모음 주소 뒤에 `#p-enter`처럼 아래 ID를 붙인다.

서버 종료는 터미널에서 Ctrl+C다. 시안의 버튼·입력·저장 표현은 제품의 실제 상태 변경이 아니다. 개인 학생 데이터, 인증키, 운영 데이터로 사용하지 않는다.

## 원본 보존과 검증

`screens.html`, `gen.py`, `sha256.json`, `curriculum/`의 12개 파일은 승인 원본에서 바이트 그대로 복사했다. 이후 #604에서 학원명·지명·도메인·연락처를 중립 예시로 바꾸고 `curriculum/chars/`의 도구 그림 4개(학원 합성 그림과 제3자 제품 로고)를 저장소에서 뺐으며, `sha256.json`을 그 결과로 다시 계산했다. 그 밖의 내용은 바꾸지 않았다. 원본 생성기·이미지·HTML·데이터를 수정하거나 생성기를 다시 실행해 기준본을 덮어쓰지 않는다. `sha256.json`은 원본 11개 콘텐츠 파일의 해시를 담고 있으며 자기 자신을 제외한다. 복사 시 manifest 자체를 포함한 12개 파일의 SHA-256을 원본과 비교했다.

추가한 문서는 이 README와 IMPLEMENTATION이며, [verify_reference.py](verify_reference.py)는 표준 Python만 사용하는 정적 검증 도구다. 저장소 루트에서 실행한다.

원본 모바일 HTML의 폰트 참조가 승인 사본에서 누락되어 `curriculum/fonts/`에 **별도 보조 자산**을 추가했다. 원본 12개 파일은 바꾸지 않았다. [Pretendard 1.3.9 공식 고정본](https://github.com/orioncactus/pretendard/blob/5c41199ea0024a9e0b2cb31735265056e5472d76/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2)을 수정 없이 보관하며 [SIL OFL 1.1 라이선스](curriculum/fonts/LICENSE.txt)를 포함한다. 보완한 폰트는 최초 전달된 `curriculum.zip`의 동일 이름 파일과 바이트가 일치한다.

최초 ZIP과 v14 `data.js`의 차이는 11개 과정의 `mpos`, `MOBILE_LANES`와 관련 설명 주석 추가뿐이다. 기존 교육·시간표·대회 데이터의 수정·삭제 없이 모바일 배치를 보완했다.

```sh
python3 docs/design/2026-12-v14/verify_reference.py
```

검증 범위는 manifest 해시, 44개 화면 ID와 HTML 내부 링크·iframe·CSS/JS/이미지 로컬 자산, 11개 과정·고정 연결 구조다. 시안의 보이는 모양이나 실제 제품 동작을 검증하는 브라우저 테스트를 대신하지 않는다.

이 기준본 디렉터리 자체는 `docs/`에만 두며 Vite 제품 진입점에서 import하거나 제품 배포 산출물인 `dist/`에 포함하지 않는다. 기존 정적 구현 `public/curriculum-guide/`는 #527에서 제거했으며, 정식 공개 진입점과 이전 주소 전환은 [공개 커리큘럼 안내](../../PUBLIC_CURRICULUM_GUIDE.md)에 기록한다. 문서 PR의 CI 성공은 디자인 구현 승인이나 배포 성공을 뜻하지 않는다.

## 화면 ID 목록

| 구분 | 화면 ID |
| --- | --- |
| 공통 패턴·실행 계약 (2) | `pattern`, `run-spec` |
| 운영 홈·시간표·출결 (3) | `a-home`, `a-schedule`, `a-attendance` |
| 운영기록·문자 (2) | `a-operations`, `a-messages` |
| 학생·상태·프로필·대리 등록 (7) | `a-students`, `a-student-edit`, `a-confirm`, `a-hold`, `a-join`, `a-profile`, `a-proxy` |
| 상담·피드백 (2) | `a-counseling`, `a-feedback` |
| 커리큘럼·편집·배치 (4) | `a-curriculum`, `a-curriculum-detail`, `a-curriculum-edit`, `a-placement` |
| 교안·진단·자격증·강사·보호자 링크 (5) | `a-lessons`, `a-testing`, `a-certs`, `a-instructors`, `a-links` |
| 강사 (4) | `t-home`, `t-class-start`, `t-class-end`, `t-makeup-advance` |
| 학생 (4) | `s-curriculum`, `s-home`, `s-typing`, `s-works` |
| 학부모 기존 화면 (7) | `p-enter`, `p-error`, `p-home`, `p-report`, `p-curriculum`, `p-curriculum-detail`, `p-works` |
| 학부모 추가 화면 (4) | `p-home-makeup`, `p-schedule`, `p-makeup-pick`, `p-report-list` |

새 5개는 `t-makeup-advance`와 학부모 추가 화면 4개다. 역할·이슈별 적용 범위는 IMPLEMENTATION의 매핑을 따른다.

## v14 변경과 미정 정책

- 학부모 탭은 홈/리포트/커리큘럼/포트폴리오/일정이다. `p-enter` 제목은 **우리 아이 학습 기록**, 버튼은 **확인하고 들어가기**다.
- `p-report-list`는 학기·과정별 공유 리포트와 예정 항목을 구분한다. 미공유 초안은 제외하고 예정 항목에는 실제 예정일만 표시한다.
- `p-home-makeup`에서 나중에를 눌러도 홈과 일정에 보강 필요가 남는다. `p-schedule`은 정규·보강·테스트·지난 보강을 실제 날짜순으로 읽는다.
- `p-makeup-pick`은 평일을 포함한 실제 같은 과정 수업 중 결석한 주 다음 두 주를 대상으로 한다. 정원 입력·정원 초과 차단·마감 규칙은 추가하지 않는다.
- **미정**: 보호자 선택 즉시 확정 또는 학원 확인 후 확정, 같은 과정의 다른 반 허용 여부. 시안의 **전날까지 변경**도 확정 운영정책이 아니다. 보강 mutation은 정책·API 후속 gate이며 가짜 저장 성공을 만들지 않는다.
- `t-makeup-advance`는 강사·데스크의 당겨 보강 예외 등록 후속 화면이다. 예정 등록과 실제 출석 완료를 구분하며 기존 시작/종료 팝업 완료 범위에 합치지 않는다.
- 시안의 학생·강사명, 날짜, 시간표, 예정일, 대회 일정은 교육·디자인 예시다. 제품 정책·운영 일정이나 실제 개인정보로 간주하지 않는다.
- 공개 커리큘럼의 최초 안내 데이터는 교육 필드·상세 그림뿐 아니라 `slots`, `classLabel`, 운영기간·휴강일·대회 시기와 미정 안내까지 읽기 전용 원본 안내로 보존한다. 실제 LMS 개인 정보·roster·편집 권한과 구분한다.

## 과정 수와 알려진 문구 오류

원본 `curriculum/data.js`에는 **11개 과정**이 있다: `intro`, `ais1`, `ais2`, `pas1`, `pas2`, `pas3`, `m4`, `m5`, `koai1`, `koai2`, `dataproj`. 시안 일부의 **12개** 문구는 수량 오류다. 원본 보존을 위해 이 사본에서는 고치지 않았으며 구현에서 과정을 임의 추가하거나 12개로 안내하지 않는다.

PC 공간 배치와 분기·합류·점선 화살표, 같은 그래프를 쓰는 모바일 두 열 보드가 기준이다. 연결 탭은 고정 화살표 조회와 LMS 반·대회 bindings 편집이며 자유 화살표 편집기가 아니다. 완료 카드도 트랙 파스텔 색을 유지하고 현재는 주황 실선, 다음은 먹색 점선, 완료는 글자로 구분한다.
