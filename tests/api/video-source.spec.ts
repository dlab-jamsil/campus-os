import { expect, test } from "@playwright/test";
import { parseVideoStart, videoEmbedSource, videoSourceKind } from "../../src/shared/lib/video-source";

const playsWebOnly = (type: string) => type === "video/webm" || type === "video/mp4";

test("허용 호스트가 아니거나 영상 ID를 읽지 못한 외부 영상 주소는 새 창 링크로 분류한다", () => {
  for (const url of ["https://www.youtube.com/watch?v=abc", "https://youtu.be/abc", "https://www.youtube.com/@channel", "https://vimeo.com/channels/staffpicks", "https://tv.naver.com/v/1", "https://drive.google.com/file/d/1/view", "https://www.tiktok.com/@a/video/1"]) expect(videoSourceKind(url, playsWebOnly)).toBe("external");
  expect(videoSourceKind("https://notyoutube.com/a.webm", playsWebOnly)).toBe("inline");
});

test("브라우저가 형식을 지원하지 않으면 미지원으로, 확장자가 없는 서명 주소는 재생을 시도한다", () => {
  expect(videoSourceKind("https://media.example/work.mov?signature=1", playsWebOnly)).toBe("unsupported");
  expect(videoSourceKind("https://media.example/work.webm?signature=1", playsWebOnly)).toBe("inline");
  expect(videoSourceKind("https://storage.example/portfolio-media/801?X-Amz-Signature=1", playsWebOnly)).toBe("inline");
});

test("http(s)가 아니거나 파싱할 수 없는 주소는 링크로 쓰지 않도록 invalid로 분류한다", () => {
  for (const url of ["javascript:alert(1)//x.mov", "javascript:alert(1)//youtube.com/x", "data:video/webm;base64,AAAA", "file:///tmp/a.webm", "not a url", "", "//media.example/a.webm"]) expect(videoSourceKind(url, playsWebOnly)).toBe("invalid");
  expect(videoSourceKind("http://media.example/a.webm", playsWebOnly)).toBe("inline");
});

const yt = "dQw4w9WgXcQ";

test("YouTube 주소 변형은 youtube-nocookie 플레이어 주소로 바꾸고 시작 시간만 옮긴다", () => {
  const nocookie = (query = "") => `https://www.youtube-nocookie.com/embed/${yt}?${query}rel=0`;
  const cases: Array<[string, string]> = [
    [`https://www.youtube.com/watch?v=${yt}`, nocookie()],
    [`https://youtube.com/watch?feature=share&v=${yt}&list=PL1`, nocookie()],
    [`https://m.youtube.com/watch?v=${yt}&t=90`, nocookie("start=90&")],
    [`http://youtu.be/${yt}?t=1m30s`, nocookie("start=90&")],
    [`https://youtu.be/${yt}?si=tracking`, nocookie()],
    [`https://www.youtube.com/shorts/${yt}`, nocookie()],
    [`https://www.youtube.com/live/${yt}?t=1h2m3s`, nocookie("start=3723&")],
    [`https://www.youtube.com/embed/${yt}?start=42&autoplay=1`, nocookie("start=42&")],
    [`https://www.youtube.com/watch?v=${yt}#t=15s`, nocookie("start=15&")],
    [`https://www.youtube-nocookie.com/embed/${yt}`, nocookie()],
  ];
  for (const [input, expected] of cases) {
    expect(videoEmbedSource(input), input).toBe(expected);
    expect(videoSourceKind(input, playsWebOnly), input).toBe("embed");
  }
  // 이해하지 못한 시간 값은 버린다.
  expect(videoEmbedSource(`https://youtu.be/${yt}?t=abc`)).toBe(nocookie());
});

test("Vimeo 주소는 player.vimeo.com으로 바꾸고 비공개 링크 해시와 시작 시간을 유지한다", () => {
  expect(videoEmbedSource("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
  expect(videoEmbedSource("https://vimeo.com/76979871/abc123def#t=1m5s")).toBe("https://player.vimeo.com/video/76979871?h=abc123def#t=65s");
  expect(videoEmbedSource("https://player.vimeo.com/video/76979871?h=abc123&autoplay=1")).toBe("https://player.vimeo.com/video/76979871?h=abc123");
  expect(videoSourceKind("https://www.vimeo.com/76979871", playsWebOnly)).toBe("embed");
});

test("비슷한 호스트·자격 증명·위험한 스킴·이상한 ID는 플레이어로 만들지 않는다", () => {
  for (const url of [
    `javascript:alert(1)//youtube.com/watch?v=${yt}`,
    `data:text/html,https://youtu.be/${yt}`,
    `https://youtube.com.evil.example/watch?v=${yt}`,
    `https://evil.example/youtube.com/watch?v=${yt}`,
    `https://notyoutube.com/watch?v=${yt}`,
    `https://user:pass@www.youtube.com/watch?v=${yt}`,
    `https://www.youtube.com/watch?v=${yt}"><script>`,
    `https://www.youtube.com/watch?v=../../x/abc`,
    `https://youtu.be/${yt}%2F..%2F`,
    "https://vimeo.com/123/../../evil",
    "https://vimeo.com/76979871/abc\"onload",
    "https://player.vimeo.com/video/javascript:1",
  ]) expect(videoEmbedSource(url), url).toBeNull();
  expect(videoSourceKind(`javascript:alert(1)//youtube.com/watch?v=${yt}`, playsWebOnly)).toBe("invalid");
  expect(videoSourceKind(`https://youtube.com.evil.example/watch?v=${yt}`, playsWebOnly)).toBe("inline");
});

test("시작 시간은 초·분·시 표기만 읽는다", () => {
  expect(parseVideoStart("75")).toBe(75);
  expect(parseVideoStart("2m")).toBe(120);
  expect(parseVideoStart("1h")).toBe(3600);
  for (const value of ["", "0", "0s", "-5", "1.5", "abc", "1m30", null]) expect(parseVideoStart(value), String(value)).toBeNull();
});
