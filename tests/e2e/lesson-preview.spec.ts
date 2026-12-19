import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

for (const [width, height, language] of [[1280, 720, "html"], [768, 1024, "html"], [390, 844, "html"], [1280, 720, "css"]] as const) {
  test(language + " 실습의 문서 격리와 기본 동작 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const mock = await installDocumentLesson(page);
    const block = mock.getLesson().units[0].contentBlocks.find((b: { id: string }) => b.id === "coding");
    const requests: string[] = [];
    await page.route("https://preview.invalid/**", route => {
      requests.push(route.request().url());
      return route.abort();
    });
    const base = width === 768 ? '<base href="about:srcdoc">' : width === 390 ? '<base href="https://preview.invalid/">' : "";
    const html = base + '<style>section:target{color:red}body{background:url(https://preview.invalid/bg)}</style>'
      + '<a href="#work">작품</a><a href="https://preview.invalid/" target="_top">외부</a>'
      + '<form action="https://preview.invalid/"><input value="별"><button type="reset">초기화</button></form>'
      + '<img src="https://preview.invalid/img"><script>console.log("test")</script><iframe></iframe>'
      + '<div style="height:100vh"></div><section id="work">전시</section>';
    const css = '@media (width < 2000px){main{color:red}}</STYLE><p>HTML</p>';
    Object.assign(block, { language, code: language === "html" ? html.replace('type="reset"', 'type="button"') : css });
    await page.goto("/lessons?collection=601&chapter=201&page=401");
    await loginAs(page, "관리자");
    await showReaderPane(page);
    await page.getByRole("tab", { name: "코딩 도전" }).click();
    const runner = page.getByLabel(language.toUpperCase() + " 코드 편집기", { exact: true });
    await expect(runner.locator("iframe")).toHaveAttribute("sandbox", "");
    const frame = runner.frameLocator("iframe");
    if (language === "css") {
      await expect(frame.locator("main")).toHaveCSS("color", "rgb(255, 0, 0)");
      await expect(frame.locator("p")).toHaveCount(0);
      await runner.locator(".cm-content[contenteditable=true]").fill("main{color:blue}");
      await expect(frame.locator("main")).toHaveCSS("color", "rgb(0, 0, 255)");
      return;
    }
    await expect(frame.getByText("초기화")).toHaveAttribute("type", "button");
    const auto = runner.getByRole("checkbox", { name: "자동 미리보기" });
    await expect(auto).toBeChecked();
    const editor = runner.locator(".cm-content[contenteditable=true]");
    await editor.fill("<p>자동 반영</p>");
    await expect(frame.getByText("자동 반영")).toBeVisible();
    await page.clock.install();
    await auto.press("Space");
    await editor.fill(html);
    await page.clock.runFor(500);
    await expect(frame.getByText("자동 반영")).toBeVisible();
    await runner.getByRole("button", { name: "미리보기 새로고침" }).click();
    await expect(frame.getByText("초기화")).toHaveAttribute("type", "reset");
    const input = frame.locator("input");
    await input.fill("달");
    await frame.getByText("초기화").click();
    await expect(input).toHaveValue("별");
    await input.fill("달");
    await runner.getByRole("button", { name: "미리보기 새로고침" }).click();
    await expect(input).toHaveValue("별");
    await expect(frame.locator("script, iframe, [action], [target], img[src]")).toHaveCount(0);
    await expect(frame.getByText("외부")).not.toHaveAttribute("href");
    const before = page.url();
    const link = frame.getByRole("link", { name: "작품" });
    if (width === 1280) await link.press("Enter");
    else await link.click();
    await expect(frame.locator("section:target")).toHaveCSS("color", "rgb(255, 0, 0)");
    expect(page.url()).toBe(before);
    expect(requests).toEqual([]);
  });
}
