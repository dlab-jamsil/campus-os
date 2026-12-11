# 승인 커리큘럼 그림

`artwork.json`은 승인 v14 `illus.js`의 13개 그림 묶음을 고정 HTML로 추출한 자산이다.
서버 응답·사용자 입력을 HTML로 만들지 않는다. 선택 키만 허용 목록으로 읽고 실제 교육
문장·현재 위치·대회 내용은 각 소비자의 실제 게시 API를 사용한다.

원본은 `docs/design/2026-12-v14/curriculum/illus.js`다. 추출 때 블록 색 토큰 이름만 제품 토큰으로
연결했고(`var(--b-*)` → `var(--curriculum-block-*)`), 그림 속 학원 이름은 중립 문구로 바꿨다.
이 파일이 기준 자산이며 원본을 다시 추출하지 않는다.

도구 그림(`chars/3in_all.png`, `chars/scratch.png`, `chars/entry.png`, `chars/codiny.png`)은 학원 합성 그림과
제3자 제품 로고라 저장소에 두지 않는다. `VITE_BRAND_ASSET_BASE_URL` 아래 `images/curriculum/<파일명>`에서
읽고, 값이 없으면 그림 없이 도구 이름만 보인다.

CSS는 `CurriculumArtwork.module.css`가 이 고정 HTML의 DOM 계약만 소유한다.
원문의 도해·캡션을 보존하고 제품 글꼴·14px HTML 글자·8px 모서리·대비로 보완했다.
그림에 표시된 코드·가상 앱·수치 등은 수업 예시이며 학생 작품이나 실제 데이터가 아니다.
