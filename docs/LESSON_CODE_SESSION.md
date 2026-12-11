# 교안 실시간 Python 실행

Python 런타임의 `interactive:true`와 캠퍼스 실행 티켓 API가 준비된 경우 실시간 실행을 사용한다. 다른 언어의 일반 실행과 HTML/CSS 미리보기는 기존 경로를 유지한다.

## 화면과 동작

교안 왼쪽·코드 오른쪽 배치를 유지하고, Python 편집기 아래에 실행/중지/채점 도구와 **콘솔 / 실행 화면** 탭을 둔다. 콘솔에서 값을 입력하고 Enter를 누르면 실행 중인 `input()`에 한 줄을 보낸다. 한글 조합 중 Enter는 전송하지 않는다. 셸 명령이나 전체 터미널 에뮬레이션은 제공하지 않는다.

코드와 결과 사이 경계를 드래그하거나 포커스 후 위/아래 방향키로 크기를 바꾼다. Home/End는 최소/최대, 경계 두 번 클릭은 기본 비율이다. `결과 확대`는 코드를 가리고 같은 실행의 결과를 크게 보며 `결과 축소`로 돌아온다. GUI 탭과 콘솔 전환은 실행을 다시 만들지 않는다.

`실행 설정`에서 turtle·tkinter 화면 사용과 가상 화면 해상도(800×600 / 1024×768 / 1280×960)를 실행 전에 선택한다. 현재 편집하거나 복원한 코드에 turtle/tkinter가 있으면 기본으로 켠다. 사용자가 직접 켜거나 끈 뒤에는 그 선택을 유지한다. 실행 중에는 화면 맞춤과 영역 크기를 바꿀 수 있다. Python의 창 크기는 프로그램의 geometry 설정도 따른다. GUI 코드는 실행 화면 탭을 자동으로 열며 콘솔 출력과 입력은 콘솔 탭에서 확인한다.

준비·실행·종료 상태는 두 결과 탭에서 모두 보인다. 프로그램의 실패 종료와 정상 종료를 구분하며, 실행 실패 시 콘솔을 열어 Python 오류나 연결 실패 이유를 확인할 수 있게 한다. 수동 중지는 오류로 표시하지 않는다. 창을 유지하는 이벤트 루프 없이 프로그램이 끝나면 실행 화면도 종료된다. 터틀 창을 계속 사용하려면 코드에서 `turtle.done()` 또는 `mainloop()`를 호출한다.

계정당 하나의 실행, 최대55분이다. 중지·페이지 이탈·연결 종료 시 Python과 창을 종료한다. 코드 초안의 기존 저장 기능은 유지하며 연결 복구 시 코드를 자동으로 재실행하지 않는다. 프로그램 메모리나 입력 이력을 새 프로세스로 복구하지 않는다.

## 연결 계약

- `POST /v1/lessons/{lessonId}/code-sessions`: 기존 로그인과 교안 권한, `{unitId,blockId,code,input,gui,screen}`.
- 응답 `{ticket,websocketPath,expiresInSeconds:60}`. 티켓은 메모리에서만 사용한다.
- 기존 API origin의 `/v1/lesson-code-sessions/ws`에 `campus-os-code-v1`, `campus-os-code-ticket.<ticket>` subprotocol로 연결한다. URL에는 티켓을 넣지 않는다.
- JSON stdin/stop/stdout/ready/exit/error와 binary RFB를 한 연결로 전송한다. 20초 간격 ping으로 입력 대기 연결을 유지한다.
- 학생 브라우저는 러너 도메인이나 IAM 자격 증명을 받지 않는다. 기존 Pages API 프록시를 유지하며 Vite 로컬 프록시는 WebSocket을 지원한다.
- noVNC 1.7의 top-level await 때문에 빌드 target은 ES2022다. 최신 Chrome/Edge/Safari를 지원 기준으로 하며 오래된 학교 브라우저는 업데이트가 필요하다.

선행 배포와 복구 순서는 [백엔드 실행 계약](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/main/docs/LESSON_CODE_SESSION_API.md)과 [전용 러너](https://github.com/dlab-jamsil/code-runner)를 따른다. 기존 runner의 interactive 플래그가 없으면 일반 실행 화면을 유지한다.

## 프로젝트 교안의 제출 기준

강사 편집기의 정답 확인에서 출력 일치, 기대 문장을 순서대로 출력, 따라 만들기 코드 줄 순서를 선택한다. 기존 교안은 출력 일치를 사용한다. 앞 단계가 남은 따라 만들기는 먼저 해당 단계를 제출해야 하며, 새로고침 뒤에는 서버 진도에서 통과한 문제 탭을 복원한다. 학생 교안에는 비교용 정답이 전달되지 않는다.
