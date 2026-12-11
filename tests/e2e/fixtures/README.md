# 교안 영상 fixture

`sample-h264.mov`는 `create-mov-fixture.swift`가 만든 160×96, 1초, H.264 QuickTime 색상 애니메이션이다. 실제 사용자 녹화·음성·개인정보를 포함하지 않는다. Chromium의 실제 영상 디코딩과 재생 시간 증가를 검증하는 데 사용한다.

macOS에서 파일을 다시 만들려면 기존 fixture를 다른 곳에 보관한 뒤 다음 명령을 실행한다. CI는 저장된 MOV를 읽으므로 Swift나 AVFoundation이 필요하지 않다.

```sh
swift tests/e2e/fixtures/create-mov-fixture.swift tests/e2e/fixtures/sample-h264.mov
```
