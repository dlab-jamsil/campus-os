# 포트폴리오 미디어와 실행 경계

학생 작품, 강사의 작품 확인·대리 등록은 같은 업로드와 읽기 전용 뷰어를 사용한다. 파일 연결은 [백엔드 RUNNER_MEDIA_API](https://github.com/dlab-jamsil/dlab-jamsil-campus_backend/blob/main/docs/RUNNER_MEDIA_API.md) 계약을 따른다. 교안 attachment ID나 사용자가 입력한 주소를 업로드 완료로 취급하지 않는다.

## 업로드와 읽기

- 학생 본인 또는 서버가 허용한 관리자·담당 강사가 `/api/v1/portfolio/students/{studentId}/media-uploads`에 `contentType`, `sizeBytes`로 임시 업로드를 만든다.
- 반환된 주소로 PUT하고 `POST /media-uploads/{id}/complete` 성공 후 작품 저장에 `mediaUploadId`를 연결한다. 파일 연결 시 `mediaUrl`은 null이다. 수정은 기존 작품 version을 함께 보낸다.
- LMS 내용 업로드 경로에는 인증 requester를 사용한다. 외부 HTTPS 서명 PUT은 토큰·쿠키·Referer 없이 보낸다. 업로드 준비·전송·검증 단계를 표시하고 완료 전 제출을 막는다.
- 이미지 PNG/JPEG/WebP는 10MiB, 영상 MP4/WebM은 200MiB 이하이며 빈 파일은 거부한다. 2분은 권장 길이이지 제한이 아니다. 서버가 실제 내용을 다시 검증한다.
- PUT 또는 complete 실패 시 임시 ID를 revoke하고 같은 파일을 다시 선택할 수 있다. revoke 실패는 서버 만료에 맡긴다. 편집 중 닫거나 교체해 연결하지 않은 READY 파일은 서버의 24시간 임시 만료 정책을 따른다.
- 작품의 60초 서명 읽기 URL은 인증 조회를 45초마다 갱신해 얻는다. 갱신 중 동일 범위 데이터와 이미 로드된 영상 src는 유지하며 최신 URL만 보관한다. 영상 오류 때만 최신 주소로 교체하고 재생 위치·재생/정지를 복원한다. 보관한 주소도 45초 이상 지났거나 이미 실패한 주소이면 인증 재조회부터 수행한다. 조회 거부·실패 시 기존 미디어를 제거한다. 영상 전송 오류는 **첨부 다시 불러오기**로 인증 조회부터 재시도한다.
- 목록의 재생 표시는 영상에만 사용한다. 영상은 브라우저 기본 조작부, 이미지·영상은 대체 설명을 제공한다. 링크는 HTTPS만 허용하고 새 창에 opener와 referrer를 넘기지 않는다. 문서의 referrer 정책도 `no-referrer`다.

## 실행 지원과 v14 차이

운영 runner origin과 검증된 capability 계약이 없으므로 **여기서 실행 준비 중**을 비활성으로 표시한다. 임의 iframe, LMS origin의 코드 실행, 추정한 호스트 허용 목록을 추가하지 않는다. 실행 버튼을 눌렀다고 성공을 알리는 동작도 없다.

| 도구 | 현재 제공 방식 | 실행 활성화 조건 |
| --- | --- | --- |
| Scratch | 공유 링크·영상 | 공식 플레이어 지원 조건 및 별도 origin 격리 계약 확인 |
| Entry | 공개 작품 링크·영상 | 공식 임베드 허용 조건 확인 |
| turtle | 링크·영상 | 배포된 Python 런타임 capability 확인 |
| pygame/pygbag | 배포 링크·영상 | 검증된 웹 빌드와 runner 지원 확인 |
| Streamlit·AI 웹 | 배포 링크·영상 | 외부 배포는 별도 승인 범위; LMS에서 키를 전달하지 않음 |
| tkinter/PyQt | 링크·영상 | 현재 브라우저 실행 미지원 |

실행을 추가하려면 LMS와 다른 origin, 최소 sandbox 권한, 정확한 origin/source 및 메시지 스키마 검증, CSP, 세션·보호자 링크 키·비밀키 전달 금지 계약을 먼저 확정한다. 위젯 예제만으로 지원을 약속하지 않는다. v14 `run-spec`의 즉시 실행 예시는 이 계약이 충족될 때까지 비활성이며 화면에서 이유와 영상·링크 대안을 안내한다.

공용 `PortfolioViewer`는 읽기 전용 작품과 인증 재조회 콜백을 받는다. 보호자 `p-works` 연결은 학부모 포털 #494/PR #511의 병합 이후 해당 승인 projection과 세션 경계에서 수행한다. 기존 보호자 링크나 학생 인증을 다른 권한으로 재사용하지 않는다.

## 회귀 검증

`tests/e2e/portfolio-media.spec.ts`는 HTTP mock과 실제 Chromium 미디어 디코더로 재생·주소 갱신·복구·권한 거부와 1280×720, 768×1024, 390×844 배치를 확인한다. 합성 WebM fixture는 FFmpeg `testsrc2`, 320×180/10fps/8초/libvpx로 생성했다. 테스트 서버는 byte range 응답을 지원하여 실제 탐색을 검증한다. 운영 저장소·실제 DB·runner 배포 검증과는 구분한다.
