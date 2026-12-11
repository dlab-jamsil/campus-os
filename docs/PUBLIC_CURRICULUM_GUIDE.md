# 공개 커리큘럼 안내

정식 보호자 공개 주소는 `/public/campuses/{id}/curriculum`이다. 관리자가 해당 캠퍼스의 초안을 저장하고 게시한 API 데이터를 로그인 없이 읽는다. 새 안내 링크는 관리자 커리큘럼 화면의 공개 주소 복사 기능을 사용한다.

## 기존 주소 전환

이슈 #527 결정에 따라 `/curriculum-guide/`의 임시 정적 교육·시간표·대회 안내와 자산은 제거했다. 승인 원본은 `docs/design/2026-12-v14/`에 보존하며 배포용 정적 사본을 유지하지 않는다.

이미 공유한 주소를 위해 `/curriculum-guide`, `/curriculum-guide/`, `/curriculum-guide/index.html`은 계속 열린다. 공개 빌드 설정 `VITE_PUBLIC_CURRICULUM_CAMPUS_ID`가 양의 안전한 정수이면 `/public/campuses/{id}/curriculum`으로 이동한다. 기존 query와 hash는 넘기지 않으며 URL query로 캠퍼스를 선택하지 않는다.

설정값이 없거나 잘못되면 다음 안내만 표시하고 인증·API를 요청하지 않는다.

> 커리큘럼 안내 주소가 바뀌었습니다. 학원에서 받은 새 링크로 접속해 주세요.

운영 캠퍼스 ID는 추측하지 않는다. 운영자가 확정값을 빌드 환경에 넣고 다시 배포해야 자동 이동이 활성화된다. 설정과 배포 순서는 [배포 문서](DEPLOYMENT.md)를 따른다. #497 배포 후 이 전환을 배포하며, 게시되지 않은 캠퍼스는 정식 공개 페이지의 미게시 안내를 따른다.
