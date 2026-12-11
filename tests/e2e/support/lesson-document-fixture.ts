import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
export async function installDocumentLesson(page: Page) {
  let lesson = JSON.parse(readFileSync(new URL("../../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  lesson = { ...lesson, title: "스크래치와 반복", description: "직접 살펴보고 문제를 풀어 봅시다.", units: [{ ...lesson.units[0], title: "반복되는 동작", contentBlocks: [
    { id: "intro", type: "heading", level: 2, text: "고양이를 움직여 볼까요?" },
    { id: "body", type: "paragraph", text: "**반복**은 같은 동작을 여러 번 실행하는 방법입니다. 블록을 살펴보세요." },
    { id: "photo", type: "media", uploadId: "701", alt: "스크래치 블록", widthPercent: 80 },
    { id: "box", type: "callout", tone: "tip", title: "생각해 보기", body: "열 번 반복하면 얼마나 움직일까요?" },
    { id: "example", type: "code", purpose: "example", language: "python", code: "for i in range(10):\n    print('한 걸음!')" },
    { id: "choice", type: "question", kind: "choice", prompt: "반복 블록은 어떤 일을 할까요?", choices: ["계속 반복하기", "한 번만 움직이기"], required: false, tabTitle: "동작 찾기" },
    { id: "short", type: "question", kind: "short", prompt: "10을 두 번 더하면?", choices: [], required: false, tabTitle: "직접 계산" },
    { id: "coding", type: "code", purpose: "practice", language: "javascript", code: "console.log('hello');", tabTitle: "코딩 도전" },
  ], answerRules: [{ blockId: "choice", acceptedAnswers: ["계속 반복하기"], caseSensitive: false }, { blockId: "short", acceptedAnswers: ["20"], caseSensitive: false }], attachments: [{ id: 701, type: "FILE", name: "스크래치 블록", url: "/api/v1/lesson-attachment-files/701/content", sequence: 1, visibility: "STUDENT", originalFileName: "scratch.png", contentType: "image/png", sizeBytes: 100, uploadId: 701 }] }, { ...lesson.units[1], contentBlocks: [{ id: "next", type: "paragraph", text: "다음 페이지도 자유롭게 읽을 수 있습니다." }] }] };
  const image = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 600; c.height = 280; const ctx = c.getContext("2d")!; ctx.fillStyle = "#f3f0fc"; ctx.fillRect(0, 0, 600, 280); for (const [y, color, label] of [[30, "#8862bc", "repeat 10"], [110, "#3a65a8", "move 10 steps"], [190, "#8862bc", "say Hello!"]] as const) { ctx.fillStyle = color; ctx.fillRect(50, y, 450, 60); ctx.fillStyle = "white"; ctx.font = "24px sans-serif"; ctx.fillText(label, 74, y + 40); } return c.toDataURL().split(",")[1]; });
  await page.route("**/api/v1/lesson-attachment-files/*/media", route => route.fulfill({ json: { url: null, contentType: "image/png" } }));
  await page.route("**/api/v1/lesson-attachment-files/*/content", route => route.fulfill({ contentType: "image/png", body: Buffer.from(image, "base64") }));
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [lesson], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.route("**/api/v1/lessons/201/units/*", route => {
    if (route.request().method() !== "PUT") return route.fallback();
    const body = route.request().postDataJSON();
    lesson = { ...lesson, version: lesson.version + 1, units: lesson.units.map((unit: { id: number }) => unit.id === body.unit.id ? { ...unit, ...body.unit, content: null, attachments: (body.unit.attachments ?? []).map((item: { id?: number; uploadId: number }, index: number) => ({ ...item, id: item.id ?? 8000 + index, url: `/api/v1/lesson-attachment-files/${item.uploadId}/content` })) } : unit) };
    return route.fulfill({ json: lesson });
  });
  return { getLesson: () => lesson, setLesson: (value: typeof lesson) => { lesson = value; } };
}
