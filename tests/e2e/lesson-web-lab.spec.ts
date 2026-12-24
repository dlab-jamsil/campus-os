import { expect, loginWithCredentials, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";
import { showReaderPane } from "./support/lesson-reader-pane";

const calculator = `<input id="a" type="number" value="9"><input id="b" type="number" value="3"><br><button>+</button><button>-</button><button>*</button><button>/</button>
<p id="out" aria-live="polite"></p>
<script>
const el=id=>document.getElementById(id);
const out=el("out");
function calc(a,op,b){
  if(op==="+") return a+b
  if(op==="-") return a-b
  if(op==="*") return a*b
  return b===0?"0으로 나눌 수 없어요":a/b
}
for(const btn of document.querySelectorAll("button")) btn.onclick=()=>{
 const a=el("a").value,b=el("b").value;
out.textContent=a && b ? calc(Number(a),btn.textContent,Number(b)):"두 수를 입력하세요"
}
</script>`;

for (const [width, height] of [[1280,720], [768,1024], [390,844]]) {
  test("웹 실습 계산기 편집과 격리 " + width, async ({page}) => {
    await page.setViewportSize({ width, height });
    const mock = await installDocumentLesson(page);
    const unit = mock.getLesson().units[0];
    unit.contentBlocks = [
      { id: "web", type: "code", purpose: "example", language: "html", code: calculator },
      { id: "coding", type: "code", purpose: "practice", language: "javascript", code: "console.log(9/3)" }
    ];
    unit.answerRules = [];
    await page.goto("/lessons?collection=601&chapter=201&page=401");
    await loginWithCredentials(page, "admin");
    await showReaderPane(page);
    const screen = page.getByRole("region", {name:"웹 화면"});
    const editor = page.getByRole("textbox", {name:"웹 화면 JavaScript 코드"});
    const a = screen.getByLabel("a", {exact:true}), b = screen.getByLabel("b", {exact:true});
    const divide = screen.getByRole("button", {name:"/"});
    // The worker starts only when the lab intersects the viewport.
    await screen.scrollIntoViewIfNeeded();
    await a.waitFor({ state: "visible" });
    await expect(a).toHaveValue("9");
    const tools = ["원래 코드로 초기화", "다시 시작", "중지"].map(name => page.getByRole("button", {name, exact:true}));
    const boxes = await Promise.all(tools.map(tool => tool.boundingBox()));
    for (const box of boxes) {
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.y).toBe(boxes[0]!.y);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    await expect(tools[1]).toHaveCSS("background-color", "rgb(245, 247, 250)");
    await expect(a).toHaveCSS("color", "rgb(20, 24, 31)");
    await expect(b).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await divide.hover();
    await expect(divide).toHaveCSS("background-color", "rgb(220, 228, 239)");
    await expect(divide).toHaveCSS("color", "rgb(25, 48, 75)");
    await a.fill("");
    await a.pressSequentially("12345");
    await expect(a).toHaveValue("12345");
    await a.fill("8");
    await b.fill("0");
    await divide.click();
    await expect(screen.getByText("0으로 나눌 수 없어요")).toBeVisible();
    await b.fill("2");
    await divide.click();
    await expect(screen.getByText("4", {exact:true})).toBeVisible();
    await page.getByRole("button",{name:"다시 시작",exact:true}).click();
    await expect(a).toHaveValue("9");
    expect(await screen.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect((await screen.boundingBox())!.y).toBeGreaterThan((await editor.boundingBox())!.y);
    await editor.fill('document.getElementById("out").textContent = [typeof fetch, typeof window, typeof postMessage, typeof location, typeof importScripts].join(",")');
    await expect(screen.getByText("undefined,undefined,undefined,undefined,undefined")).toBeVisible();
    await editor.fill("while (true) {}");
    await expect(screen.getByRole("alert")).toContainText("실행 시간");
    await editor.fill("");
    await expect(screen.getByRole("status").first()).toContainText("JavaScript 코드를 입력하세요");
    await editor.fill("let = ;");
    await expect(screen.getByRole("alert")).toContainText("SyntaxError");
    await editor.fill('document.getElementById("out").textContent = "바뀐 화면"');
    await expect(screen.getByText("바뀐 화면")).toBeVisible();
    await page.getByRole("button",{name:"중지",exact:true}).click();
    await expect(a).toHaveCount(0);
    await page.getByRole("button",{name:"원래 코드"}).click();
    await expect(a).toHaveValue("9");
    await page.getByRole("button",{name:"초기화 취소"}).press("Enter");
    await expect(screen.getByText("바뀐 화면")).toBeVisible();
    await page.getByRole("tab",{name:"웹 실습"}).press("ArrowRight");
    await expect(page.getByRole("tab",{name:"콘솔 실습"})).toBeFocused();
    await expect(page.getByLabel("실행할 JavaScript 코드")).toContainText("console.log");
  });
}

test("교안에서 실습으로 전환한 변화가 한 번에 전달돼도 웹 실습을 시작한다", async ({ page }) => {
  // 부하가 크면 숨김→표시 변화가 IntersectionObserver 콜백 하나에 함께 쌓인다. 마지막 항목이 현재 상태다.
  await page.addInitScript(() => {
    const Native = window.IntersectionObserver;
    window.IntersectionObserver = class extends Native {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super((entries, observer) => callback(entries.length === 1 && entries[0].isIntersecting
          ? [{ ...entries[0], isIntersecting: false } as IntersectionObserverEntry, entries[0]] : entries, observer), options);
      }
    };
  });
  await page.setViewportSize({ width: 768, height: 1024 });
  const mock = await installDocumentLesson(page);
  mock.getLesson().units[0].contentBlocks = [
    { id: "web", type: "code", purpose: "example", language: "html", code: calculator },
    { id: "coding", type: "code", purpose: "practice", language: "javascript", code: "console.log(9/3)" }
  ];
  mock.getLesson().units[0].answerRules = [];
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginWithCredentials(page, "admin");
  await showReaderPane(page);
  const screen = page.getByRole("region", { name: "웹 화면" });
  await screen.scrollIntoViewIfNeeded();
  await expect(screen.getByLabel("a", { exact: true })).toHaveValue("9");
});
