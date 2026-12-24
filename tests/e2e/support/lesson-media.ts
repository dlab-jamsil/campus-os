import { expect, type Locator } from "@playwright/test";

/**
 * 교안 이미지는 자료 주소 조회 → 파일 내려받기 → 지연 로드 순서로 표시된다.
 * 한 번의 poll로 전체를 기다리지 않고 단계마다 화면 상태를 확인한다.
 */
export async function expectLessonImageLoaded(figure: Locator, alt: string) {
  await expect(figure).toHaveAttribute("data-media-state", "ready");
  // figcaption만 맞고 이미지 대체 텍스트가 틀린 경우를 놓치지 않도록 이미지의 접근성 이름도 확인한다.
  const image = figure.getByRole("img", { name: alt, exact: true });
  // loading="lazy" 이미지는 화면 근처에 있어야 내려받는다. 불러오기 전 높이가 0일 수 있어 박스 없이 스크롤한다.
  await image.evaluate(element => element.scrollIntoView({ block: "center" }));
  await expect(image).toHaveJSProperty("complete", true);
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
}
