# 교안 웹폰트

폰트 바이너리는 공식 배포본 그대로 보관한다. 외부 CDN 요청 없이 같은 origin에서 제공한다.
CSS의 `Campus Lesson Sans` / `Campus Lesson Mono`는 사용 범위를 교안으로 제한하기 위한 별칭이며,
바이너리의 이름·글리프는 수정하지 않았다. 원본 라이선스를 각 버전 디렉터리에 포함한다.

- Pretendard 1.3.9: https://github.com/orioncactus/pretendard/tree/v1.3.9
  - commit `5c41199ea0024a9e0b2cb31735265056e5472d76`
  - `packages/pretendard/dist/web/variable/woff2-dynamic-subset/*.woff2`
  - 공식 `dist/web/variable/pretendardvariable-dynamic-subset.css`의 unicode-range와 weight 범위를
    그대로 사용한다. `src/styles/fonts/pretendard.css`에는 로컬 URL·family 별칭만 바꾸고 규칙당
    한 줄로 정리했다. 필요한 글자가 있는 subset만 브라우저가 요청한다.
- D2Coding 1.4.0: https://github.com/naver/d2-coding-font/tree/VER1.4.0
  - commit `b0dc372e28d7abdba7f3cba854855ceffbd490a8`
  - `site/fonts/D2Coding-Regular.woff2`, `site/fonts/D2Coding-Bold.woff2`
  - 보통/굵게 face를 별도로 선언하며 실제 사용 굵기만 요청한다. 코드 리가처는 사용하지 않는다.

둘 다 SIL Open Font License 1.1. `SHA256SUMS`로 바이너리를 확인한다.
`font-display: swap`으로 로딩 중에도 시스템 폰트로 읽을 수 있다. 전역 preload는 하지 않는다.
버전 디렉터리는 immutable 캐시를 사용하므로 교체 시 경로와 CSS URL의 버전도 변경한다.
