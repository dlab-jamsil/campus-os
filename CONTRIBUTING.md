# 기여 가이드

이 저장소는 GitHub Flow를 사용합니다. `main`은 항상 검증을 통과한 상태로 유지하고,
모든 변경은 이슈와 연결된 짧은 브랜치 및 Pull Request로 반영합니다.

## 1. 이슈

작업 전 기존 이슈를 찾아 맡을 사람과 범위를 확인합니다. 대응하는 이슈가 없으면
기능·버그·문서·설정 변경 모두 구현 전에 이슈를 열어 배경과 완료 조건을 기록합니다.

- 큰 목표는 부모 이슈로 관리하고, 독립적으로 검증하고 병합할 수 있는 작업은 하위
  이슈로 나눕니다.
- 하위 이슈 본문에는 `Part of #<parent-issue-number>`를 적어 부모 목표를 연결합니다.
- 하나의 하위 이슈는 하나의 PR로 닫을 수 있는 크기를 권장합니다.
- 프론트와 백엔드가 함께 바뀌면 양쪽 저장소에 각각 이슈를 만들고 서로의 이슈를
  링크합니다.
- 구현 도구나 작업 주체가 아니라 사용자 문제와 완료 결과를 중심으로 작성합니다.

### 기능 이슈에 필요한 정보

- 배경과 사용자 역할
- 진입 경로와 정상 사용자 흐름
- 읽거나 변경하는 데이터
- 역할 및 담당 범위 권한
- API 계약과 백엔드 의존성
- 데스크톱·태블릿 조건과 완료 조건

### 버그 이슈에 필요한 정보

- 실제 결과와 기대 결과
- 재현 절차와 재현 환경
- 영향받는 역할, 화면 및 데이터
- 회귀 테스트로 고정할 조건

## 2. 브랜치와 worktree

브랜치 이름은 `<kind>/<issue-number>-<short-description>` 형식을 사용합니다.
설명은 영문 소문자와 숫자로 쓰고 단어는 하이픈으로 연결합니다.

- 기능: `feature/12-attendance-api`
- 버그: `fix/31-saturday-overflow`
- 문서: `docs/42-api-contract`
- 구조 개선: `refactor/53-session-repository`
- 테스트: `test/61-teacher-permissions`
- 설정 및 도구: `chore/72-frontend-ci`

병렬 작업은 이슈마다 별도 브랜치와 worktree를 사용합니다. 같은 worktree를 여러 작업이
공유하거나 다른 이슈의 변경을 한 커밋에 섞지 않습니다.

## 3. 커밋

커밋과 PR 제목은 `<type>: <summary>` 형식을 사용합니다.

- `feat`: 사용자 기능
- `fix`: 버그 수정
- `refactor`: 동작 변경 없는 구조 개선
- `test`: 테스트
- `docs`: 문서
- `chore`: 빌드, CI 및 저장소 설정

요약은 명령형 영어 또는 자연스러운 한국어 한 문장으로 작성합니다. 구현 도구나 작업
주체를 드러내는 표현은 브랜치, 커밋, 이슈, PR에 사용하지 않습니다.

## 4. 구현 기준

작업 전에 `AGENTS.md`와 관련 문서를 확인합니다. 특히 다음 원칙을 지킵니다.

- 의존성은 `app → pages → features → entities → shared` 방향을 따릅니다.
- 여러 화면에서 유지되는 도메인 데이터는 `app/state/useLmsData.ts` 경계를 통합니다.
- 페이지와 feature에서 API 호출이나 fixture 변경을 직접 수행하지 않습니다.
- 클라이언트의 화면 가드와 별개로 서버가 인증, 캠퍼스 범위 및 권한을 검증해야 합니다.
- 동작하지 않는 저장 버튼이나 성공 메시지만 표시하는 임시 흐름을 만들지 않습니다.

### API 계약

프론트와 백엔드 연결 작업은 구현 전에 다음 계약을 이슈 또는 API 문서에 기록합니다.

- HTTP method와 path
- 인증 방식과 필요한 권한
- path, query 및 request body
- 성공 response와 빈 상태
- validation, 인증, 권한 및 서버 오류 응답
- 시간대, 날짜 형식과 nullable 필드

계약이 변경되면 프론트와 백엔드 이슈를 함께 갱신합니다. 서버 URL과 자격 증명은 환경
설정으로 주입하며 저장소에 비밀값이나 배포 주소를 하드코딩하지 않습니다.

### 의존성 업데이트

Dependabot이 npm과 GitHub Actions 업데이트를 제안한다. 보안 경보에서는 취약 버전이 배포 코드에 포함되는지와 패치 범위를 먼저 확인한다. `package.json`, `package-lock.json`, `.github/workflows/`만 바꾼 Dependabot PR은 `pr-record`가 브랜치·이슈 연결·변경 이력 검사를 생략하며, `verify` 성공과 현재 커밋에 대한 goder-0 승인 후 병합한다. 다른 파일을 함께 고쳐야 하는 업데이트는 일반 작업 이슈에 연결한 브랜치로 반영하고 변경 이력을 남긴다.

## 5. 로컬 검증

Node.js 24를 사용합니다.

```bash
npm ci
npm run verify
```

`npm run verify`는 타입 검사, production build, UI·플로우·아키텍처 가드레일과
Playwright Chromium 흐름을 모두 실행합니다. 기능 또는 버그 변경은 해당 동작을
고정하는 Playwright 테스트를 추가하거나 기존 테스트를 갱신합니다.

UI 변경은 다음 항목도 직접 확인합니다.

- 데스크톱 및 태블릿 너비
- 키보드 탐색, 레이블과 포커스 등 접근성
- 긴 한국어 문구의 겹침과 잘림
- 직접 URL 진입, 뒤로가기와 권한별 리다이렉트

### 개인정보 보호 검사

공개 저장소에는 실제 학생·보호자·직원을 알아볼 수 있는 값과 비밀값을 올리지 않습니다.
CI의 필수 체크 `privacy-guard`와 로컬 `npm run privacy:check`, pre-commit 훅이 같은 규칙을 검사합니다.
위반은 `파일:줄 종류`로만 출력하고 값이나 금칙어 원문은 로그에 남기지 않습니다.

| 검사 | 기준 | 허용 예시 |
| --- | --- | --- |
| gitleaks 8.30.1 | 추적 트리 전체와 PR·push 범위 커밋의 토큰·키 | 없음. 오탐은 `.gitleaksignore`에 fingerprint로 등록하고 PR에 이유를 적는다 |
| 휴대폰 번호 | `01[016789]` + 3~4자리 + 4자리(구분자 `-`·`.`·공백·없음) | `010-0000-xxxx`, `010-1234-5678`, 마스킹(`010-****-5678`) |
| 일반전화·인터넷전화·대표번호 | 지역번호·`070`·`080`·`050x` + 구분자, `15xx`·`16xx`·`18xx-xxxx` | 국번 `0000`·`000`, `1234-5678`·`123-4567`, 대표번호 `xxxx-0000` |
| 이메일 | 일반 주소. `mailto:` 포함, URL 사용자 정보(`https://user:pw@host`)와 `logo@2x.png` 같은 파일 이름 제외 | `example.com`·`example.org`·`example.net`, `.example`·`.test`·`.invalid`·`.localhost`, GitHub noreply |
| 주민등록번호 | 유효한 `YYMMDD` + `-`·공백 + `1`~`8`로 시작하는 7자리 | 마스킹(`900101-1******`) |
| 해시 금칙어 | 추적 텍스트의 한 줄을 정규화한 부분 문자열의 sha256이 목록과 같으면 위반 | 없음 |
| 이미지 경로 | 비교 범위에서 추가·변경된 `png`·`jpg`·`jpeg`·`webp`·`gif`·`svg` | `src/assets/`, `public/images/`, `public/` 바로 아래 아이콘·로고, `docs/reviews/`, `docs/design/` |

`package-lock.json`과 바이너리 파일은 텍스트 검사에서 제외합니다. 테스트에 양성 예시가 필요하면
`scripts/privacy/rules.test.mjs`처럼 문자열을 이어 붙여 원문 패턴이 파일에 남지 않게 합니다.
`docs/reviews` 캡처는 데모·fixture 데이터로만 찍습니다. 실제 운영 화면 캡처는 어느 경로에도 올리지 않습니다.

#### 금칙어 목록

금칙어(실제 학생·직원 이름, 내부 도메인 등)는 원문이 아니라 해시로만 보관합니다.
목록은 한 줄에 `<sha256 hex 64자리> <글자 수>`이고 빈 줄과 `#` 주석은 무시합니다.
해시와 글자 수는 정규화한 금칙어 기준입니다. 정규화는 NFKC → 소문자 → 공백·하이픈류 제거이며
(`scripts/privacy/denylist.mjs`), 검사 대상 줄도 같은 방식으로 정규화해 같은 글자 수의 모든
부분 문자열을 비교합니다. 로그의 `금칙어 n번`은 주석·빈 줄을 뺀 n번째 항목입니다.

```bash
# 원문은 표준 입력으로만 넣는다(명령 인자·셸 기록에 남기지 않음). 2글자 이상.
npm run -s privacy:hash < 저장소-밖-금칙어.txt > .privacy-denylist
node scripts/privacy-denylist-hash.mjs --append .privacy-denylist   # 한 줄씩 입력 후 Ctrl-D
```

로컬 검사는 `PRIVACY_DENYLIST`(목록 내용), `PRIVACY_DENYLIST_FILE`(파일 경로), 저장소 루트의
`.privacy-denylist`, 기본 checkout 루트의 `.privacy-denylist`, `~/.config/campus-privacy/denylist`
순서로 첫 목록을 읽습니다. `.privacy-denylist`는 `.gitignore`에 있고, 추적되면 검사가 실패합니다.
목록이 없으면 로컬 검사는 `금칙어 검사: 건너뜀`을 출력하고 나머지 검사만 합니다.
짧은 금칙어의 해시는 대입으로 되돌릴 수 있으므로 해시 목록도 비밀값으로 다루고 공유하지 않습니다.
부분 문자열 비교라 4글자 이하 영문 금칙어는 `uploadLabel` 같은 식별자와 겹칩니다. 영문은
`조직명+지점명`처럼 구체적인 형태로, 이름은 한글 원문으로 등록합니다.

금칙어 예외(`scripts/privacy/denylist-exceptions.mjs`)는 공개 저장소 전환(#604)이 의도적으로 남긴
식별자만 둡니다. 전화·이메일·주민번호 검사에는 적용하지 않습니다.

- 제외 경로: `CHANGELOG.md`, `docs/reviews/`, 경로에 `screenshots` 폴더가 있는 파일(과거 기록)
- 가리는 구간: `https://github.com/...` 링크(조직·저장소 이름), `.github/workflows`의 `runs-on` 줄(셀프호스티드
  runner 라벨), `src/entities/lesson/markdown-format.ts`의 이전 교안 페이지 표식 `<!-- …:page -->`

#### pre-commit 훅

```bash
npm run hooks:install   # 한 번만. 모든 worktree가 같은 훅을 쓴다.
```

훅은 스테이징된 파일만 `node scripts/privacy-guard.mjs --staged`로 검사하고, `gitleaks`가 설치돼
있으면 `gitleaks git --staged --redact`도 실행합니다(`brew install gitleaks`). 이미 다른
pre-commit 훅이 있으면 덮어쓰지 않으므로 기존 훅에서 `scripts/hooks/pre-commit`을 호출합니다.
훅 본문이 없는 예전 브랜치에서는 건너뜁니다. 훅은 편의 장치이며 우회해도 CI가 같은 검사를 합니다.

#### CI job `privacy-guard`와 저장소 설정

`.github/workflows/ci.yml`의 `privacy-guard` job은 `pull_request`와 `main` push에서 실행합니다.
러너는 [CI 러너 선택](#ci-러너-선택)과 같은 규칙입니다. 공개 저장소·포크 PR·`CI_USE_GITHUB_HOSTED=true`는
GitHub 호스티드 `ubuntu-latest`(x64), 비공개 저장소의 같은 저장소 PR과 `main` push는 셀프호스티드
`[self-hosted, Linux, ARM64, dlab-jamsil-docker]`입니다. 의존성 설치 없이 gitleaks와 Node 스크립트만
실행하며 `pull_request_target`은 쓰지 않습니다. `npm run deploy:check`가 실행 조건, 러너 선택식과
`pull_request_target` 미사용을 검사합니다.

`scripts/ci/install-gitleaks.sh`는 gitleaks 8.30.1의 Linux x64·arm64 릴리스를 내려받아 각 아키텍처의
공식 `checksums.txt` SHA-256과 대조합니다. 다른 OS·아키텍처에서는 설치하지 않고 실패합니다.
버전을 올릴 때는 두 아키텍처의 값을 함께 바꿉니다.

| 이벤트 | 금칙어 검사 |
| --- | --- |
| 포크 PR | secret이 전달되지 않으므로 `건너뜀`을 경고로 남기고 나머지 검사만 한다. 병합 뒤 `main` push에서 검사한다 |
| 같은 저장소 PR, `main` push | `PRIVACY_DENYLIST` secret이 없거나 비어 있으면 실패한다 |

관리자가 공개 저장소에서 다음을 설정합니다.

1. Settings → Secrets and variables → Actions → **Repository secrets**에 `PRIVACY_DENYLIST`를 만들고
   `.privacy-denylist` 내용 전체(여러 줄)를 넣습니다. Dependabot PR도 같은 저장소 PR이므로
   **Dependabot secrets**에도 같은 값을 넣습니다.
2. [main.json](.github/rulesets/main.json)에는 필수 체크 `privacy-guard`(GitHub Actions)가 들어 있습니다.
   룰셋을 가져오지 않았거나 이미 가져온 룰셋을 쓰고 있으면 Settings → Rules → Rulesets에서 `main` 규칙의
   **Require status checks to pass**에 `privacy-guard`를 직접 추가합니다. 비공개 GitHub Free 조직에서는
   룰셋을 강제할 수 없으므로 병합 담당자가 결과를 확인합니다.
3. 금칙어를 바꾸면 secret과 각자의 `.privacy-denylist`를 함께 갱신하고 `main`에서 `privacy-guard`를 다시 실행합니다.

## 6. Pull Request

- 제목은 커밋과 같은 `<type>: <summary>` 형식으로 작성합니다.
- 본문에는 배경, 변경 사항, 검증 결과, 위험과 복구 방법을 기록합니다.
- 브랜치 번호와 같은 저장소 이슈를 본문 한 줄에 `Closes #123`으로 연결합니다.
  배포 확인 등 이슈에 남은 일이 있으면 `Refs #123`으로 연결합니다.
- 하위 작업이면 `Part of #<parent-issue-number>`로 부모 이슈를 연결합니다.
- API 계약이나 UI가 바뀌면 관련 문서, 테스트 및 스크린샷을 함께 갱신합니다.

리뷰어가 판단하는 데 필요한 정보만 남기고, 실행한 명령의 전체 로그나 구현 과정은
그대로 붙여 넣지 않습니다.

## 변경 이력

모든 PR은 같은 변경 안에서 [CHANGELOG.md](CHANGELOG.md)의 `미출시`에 이슈 링크와 한 줄을 추가한다. 교안 기능·버그는 강사나 학생이 체감할 결과를, 문서·테스트·설정은 개발자가 달리 해야 하거나 확인할 수 있게 된 점을 적는다. 배포 시 해당 항목을 실제 배포일 아래로 옮긴다.

예시 형식은 `- 강사가 교안 초안을 다시 열어 편집을 이어갈 수 있다. ([#123](https://github.com/dlab-jamsil/dlab-jamsil-campus/issues/123))`이다.

## 머지 전 확인

- `Juhee-Park`는 [CODEOWNERS](.github/CODEOWNERS)의 교안 전용 경로와 해당 CHANGELOG 항목 추가만 담은 PR을 별도 승인 없이 병합할 수 있다. 리뷰가 필요하면 요청한다.
- 공용 라우팅·인증, 시간표, 학생 관리 등 나머지 경로가 하나라도 포함되면 `goder-0`의 GitHub 승인을 받은 뒤 병합한다. 파일 이동은 이전·새 경로를 모두 확인한다. CHANGELOG 단독 수정이나 기존 항목 삭제도 승인 대상이다.
- 승인 후 커밋이 바뀌면 현재 커밋으로 다시 승인받는다. `goder-0`가 작성한 PR은 본인이 최종 diff를 확인하고 병합한다. 모든 PR에서 열린 리뷰 대화를 해결한다.
- 마지막 PR 커밋에서 `pr-record`, `privacy-guard`와 `verify`(또는 인프라 장애 시 `verify-hosted`) 검사가 모두 성공한 뒤 **Squash and merge**를 선택한다. squash 커밋 제목에는 PR 제목을 사용한다.
- `main`에는 PR을 통해서만 변경을 반영한다. 팀원 모두 직접 push, force push, 브랜치 삭제를 금지한다.

`pr-record`는 브랜치·PR 제목, 이슈 연결, CHANGELOG 추가와 경로별 승인을 검사한다. 현재 비공개 GitHub Free 조직에서는 검사 실패나 `main` 직접 push를 서버에서 차단할 수 없어 병합 담당자가 결과를 확인한다.

비공개 룰셋을 지원하는 플랜에서 이 정책이 `main`에 반영되면 관리자가 **Settings → Rules → Rulesets → New ruleset → Import a ruleset**에서 다음 두 파일을 가져와 활성화한다.

- [main.json](.github/rulesets/main.json)은 모두에게 PR·CI·대화 해결을 요구하며 강제 push와 삭제를 차단한다. 공통 필수 승인 수는 0이다.
- [owner-review.json](.github/rulesets/owner-review.json)은 교안 외 경로의 코드 소유자 승인을 요구한다. 저장소 관리자는 PR에서 이 승인 규칙만 건너뛸 수 있다. PR과 CI 규칙은 관리자에게도 적용된다.

## CI 실행 범위

| 트리거 | job | 검증 범위 |
| --- | --- | --- |
| `pull_request` | `verify`, 인프라 장애 시 `verify-hosted` | 기본은 `npm run verify` 전체(e2e 포함). CHANGELOG만 달라진 재병합 head는 `verify:fast` |
| `push` → `main` | `main-fast` | `npm ci` 후 `npm run verify:fast` |
| 매일 KST 03:00 (`0 18 * * *`) | `nightly-changes` → `nightly-e2e` | 최근 24시간 main 커밋이 있을 때 전체 `verify` |
| `workflow_dispatch` | `nightly-changes` → `nightly-e2e` | 선택한 실행 브랜치와 무관하게 main 전체 `verify`를 항상 실행 |
| `pull_request`, `push` → `main` | `privacy-guard` | gitleaks, 개인정보 패턴, 해시 금칙어, 변경 이미지 경로([개인정보 보호 검사](#개인정보-보호-검사)) |

`verify:fast`는 기존 `verify`에서 마지막 `test:e2e`만 제외한다. 타입 검사, production
build, UI·플로우·아키텍처·배포·개인정보 가드레일과 API/도메인 단위 테스트를 실행한다.
별도 lint 명령은 없으며 기존 정적 검사는 가드레일이 담당한다. API 테스트는 브라우저를
사용하지 않으므로 main push에서는 Playwright Chromium을 설치하지 않는다.

GitHub 호스팅 PR 전체 검사에서는 `pr-checks`가 `verify:fast`를 실행한 뒤
`browser` 네 그룹이 Playwright의 `--shard`로 전체 e2e를 나눠 실행한다.
한 그룹이 실패해도 다른 그룹은 계속 실행하며 Actions에서 실패한 작업만 다시 실행할 수 있다.
셀프호스티드 전체 검사는 `pr-checks`에서 기존 `npm run verify`를 실행한다.
필수 검사 `verify`는 `pr-checks` 성공과 실행 범위에 맞는 브라우저 검사 결과를 확인한다.

PR `pr-checks` job은 `scripts/ci/select-verify-scope.sh`로 실행 범위를 고른다. Actions API로
같은 PR에서 `verify` job이 성공한 가장 최근 run의 head(현재 head 제외, fast 성공 포함)를
찾고, 그 head와 현재 head 각각의 PR 고유 변경
`git diff $(git merge-base origin/main <head>) <head> -- . ':(exclude)CHANGELOG.md'`의
`git patch-id --stable`이 같으면 `verify:fast`만 실행한다. 제외 대상은 `CHANGELOG.md`
하나이며 `docs/reviews` 등 다른 파일 변경은 모두 비교에 포함한다. 이전 성공 head가 없거나,
force push로 commit을 가져올 수 없거나, API·git 명령이 실패하면 전체 `verify`를 실행한다.
선택한 범위와 비교한 이전 SHA는 job summary와 notice에 남는다. 판정 스크립트는
`bash scripts/ci/select-verify-scope.test.sh`로 같음·다름·이전 없음을 확인하며 PR
`pr-checks` job도 판정 전에 이 테스트를 실행한다. fast로 끝난 PR의 e2e 공백은 main 야간
전체 검증이 보완한다.

야간 실행은 main 최신 커밋의 committer 시각으로 24시간을 판정하고, 판정한 SHA를 검증한다.
야간·수동 실행은 PR/main push와 별도 concurrency 그룹을 쓰며 진행 중 실행을 취소하지 않는다.
실패는 GitHub Actions 기본 알림으로 확인한다. 병합 후 `workflow_dispatch`로 야간 실행을
확인한다. PR의 필수 검사 이름과 전체 검증 범위는 유지한다.

## CI 러너 선택

비공개 저장소의 긴 `pr-checks`는 기본적으로 조직의 ARM64 Docker 러너에서, 짧은 `pr-record`는
GitHub 호스티드 Ubuntu에서 실행합니다. PR 기록 검사가 브라우저 테스트 뒤에서 기다리지 않게 합니다.

저장소의 Settings → Secrets and variables → Actions → Variables에 있는
`CI_USE_GITHUB_HOSTED`로 다음 실행의 러너를 선택합니다.

| 값 | pr-checks / main-fast / nightly-changes / nightly-e2e / privacy-guard | pr-record |
| --- | --- | --- |
| 미설정 | 셀프호스티드 ARM64 | GitHub Ubuntu |
| `true` | GitHub Ubuntu | GitHub Ubuntu |
| `false` | 셀프호스티드 ARM64 | 셀프호스티드 ARM64 |

셀프호스티드 러너가 오프라인이거나 apt 잠금 등 인프라 문제로 실행하지 못하면 조직의
Billing → Usage에서 Actions 무료 잔여량을 확인하고 `true`로 전환한 뒤 새 CI를 시작합니다.
이미 큐에 들어간 작업의 러너가 자동으로 바뀐다고 가정하지 않습니다. 인프라가 복구되면
변수를 삭제해 기본 분담으로 돌아갑니다. 제품·테스트 실패는 러너 전환으로 해결된 것으로 보지 않습니다.

결과를 집계하는 `verify`는 GitHub Ubuntu에서 실행합니다.

### 공개 저장소와 포크 PR

공개 저장소(`github.event.repository.private == false`)와 포크에서 연 PR은 변수 값과 무관하게
모든 job을 GitHub Ubuntu에서 실행합니다. 외부 코드가 셀프호스티드 러너에서 실행되지 않게 하는
규칙이며 `npm run deploy:check`가 workflow의 모든 셀프호스티드 선택식에 이 두 판정이 있는지
검사합니다. 비공개 저장소의 같은 저장소 브랜치는 위 표대로 동작합니다.

공개 저장소로 옮길 때 관리자가 다음을 설정합니다.

- Actions Variables에 `CI_USE_GITHUB_HOSTED=true`를 둡니다. 이벤트에 저장소 정보가 빠진 경우에도
  셀프호스티드를 고르지 않게 하는 이중 장치입니다.
- 조직 Settings → Actions → Runner groups에서 셀프호스티드 그룹의 **Allow public repositories**를
  끈 상태로 두고, 공개 저장소를 그룹 접근 대상에 넣지 않습니다.
- 저장소 Settings → Actions → General → Fork pull request workflows는
  **Require approval for all outside collaborators**로 두고 workflow 권한은 읽기 전용을 유지합니다.
- Cloudflare Pages의 `CLOUD_RUN_API_ORIGIN`, `CAMPUS_PROXY_SHARED_SECRET`는 Pages 설정에만 두고
  저장소에 쓰지 않습니다([배포 안내](docs/DEPLOYMENT.md)).

GitHub 러너는 무료 사용량 안에서만 사용합니다. 조직의 Actions 예산은 **0달러**와
**추가 사용 차단**을 유지합니다. 무료 사용량이 소진되면 `false`로 전환해 새 CI를 시작합니다.
변수가 미설정이면 셀프호스티드 `verify`가 러너 연결 끊김이나 브라우저 설치 실패처럼 테스트 판정 없이
끝났을 때만 `verify-hosted`가 GitHub Ubuntu에서 한 번 더 검증합니다. 테스트가 실패한 경우에는 실행하지 않습니다.
이때는 `verify-hosted` 성공을 `verify` 성공과 같게 봅니다. 러너 오프라인으로 작업이 큐에 머무르는 경우와
무료 잔여량은 자동 감지하지 않으므로 운영자가 상태를 확인해 변수를 전환합니다.
