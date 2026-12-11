import { expect, test } from "@playwright/test";
import { formatLessonSelection, lessonInlinePlainText, parseLessonInline } from "../../src/entities/lesson/inline-format";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";

// The browser suite owns rendered DOM checks; these tests cover the persisted text grammar.
test("선택 범위만 강조하고 같은 버튼으로 원문을 복원한다", () => {
  const first = formatLessonSelection("앞 중요한 말 뒤", 2, 7, "bold");
  expect(first).toEqual({ value: "앞 **중요한 말** 뒤", start: 4, end: 9 });
  expect(formatLessonSelection(first.value, first.start, first.end, "bold")).toEqual({ value: "앞 중요한 말 뒤", start: 2, end: 7 });
  const italic = formatLessonSelection(first.value, first.start, first.end, "italic");
  expect(italic.value).toBe("앞 ***중요한 말*** 뒤");
  expect(lessonInlinePlainText(italic.value)).toBe("앞 중요한 말 뒤");
});

test("색상 변경과 기본 색상 복원이 다른 강조와 내용을 유지한다", () => {
  const first = formatLessonSelection("**중요한 말**", 0, 9, "red");
  expect(first.value).toBe("[color=red]**중요한 말**[/color]");
  const blue = formatLessonSelection(first.value, first.start, first.end, "blue");
  expect(blue.value).toBe("[color=blue]**중요한 말**[/color]");
  expect(formatLessonSelection(blue.value, blue.start, blue.end, "default").value).toBe("**중요한 말**");
  expect(formatLessonSelection(blue.value, blue.start, blue.end, "clear").value).toBe("중요한 말");
});

test("여러 줄과 빈 선택에서 서식 적용 후 계속 작성할 수 있다", () => {
  expect(formatLessonSelection("첫 줄\n\n두 번째 줄", 0, 12, "bold").value).toBe("**첫 줄**\n\n**두 번째 줄**");
  expect(formatLessonSelection("앞 뒤", 2, 2, "bold")).toEqual({ value: "앞 **텍스트**뒤", start: 4, end: 7 });
  expect(formatLessonSelection("`값`", 0, 3, "code").value).toBe("`` `값` ``");
  expect(parseLessonInline("`` `값` ``")).toEqual([{ type: "code", text: "`값`" }]);
});

test("중첩 서식, 이스케이프와 코드 원문을 구별한다", () => {
  expect(parseLessonInline("[color=blue]**굵게** *기울임* ~~취소~~[/color]")).toEqual([{ type: "color", color: "blue", children: [
    { type: "bold", children: [{ type: "text", text: "굵게" }] }, { type: "text", text: " " },
    { type: "italic", children: [{ type: "text", text: "기울임" }] }, { type: "text", text: " " },
    { type: "strike", children: [{ type: "text", text: "취소" }] },
  ] }]);
  expect(parseLessonInline("`**원문**` \\*별표\\*")).toEqual([{ type: "code", text: "**원문**" }, { type: "text", text: " " }, { type: "text", text: "*" }, { type: "text", text: "별표" }, { type: "text", text: "*" }]);
  expect(lessonInlinePlainText("**미완성 [color=invalid]그대로[/color]")).toBe("**미완성 [color=invalid]그대로[/color]");
});

test("서식은 Markdown 왕복에 남고 코드와 실행 결과는 그대로 유지된다", () => {
  const source = "## **제목**\n\n[color=red]중요[/color] *설명*\n\n- ~~첫 항목~~\n- `둘째`\n\n> [!NOTE] **참고**\n> [color=blue]안내[/color]\n\n> [!PRACTICE] *실습*\n> **직접 작성**\n\n```text\n**코드**\n```\n\n> [!OUTPUT]\n> **출력**";
  const blocks = legacyMarkdownToBlocks(source);
  const restored = legacyMarkdownToBlocks(lessonBlocksToMarkdown(blocks));
  expect(restored.map(({ id, ...block }) => block)).toEqual(blocks.map(({ id, ...block }) => block));
  expect(blocks.at(-1)).toMatchObject({ type: "output", text: "**출력**" });
  expect(blocks.at(-2)).toMatchObject({ type: "code", code: "**코드**" });
});

test("이미 색상이 있는 문장 일부를 다시 색칠하고 중첩 서식을 지운다", () => {
  const source = "[color=red]앞 **[color=blue]*중요*[/color]** 뒤[/color]";
  const parsed = parseLessonInline(source);
  expect(parsed).toMatchObject([{ type: "color", color: "red", children: [
    { type: "text", text: "앞 " }, { type: "bold", children: [{ type: "color", color: "blue", children: [{ type: "italic", children: [{ type: "text", text: "중요" }] }] }] }, { type: "text", text: " 뒤" },
  ] }]);
  const start = source.indexOf("중요");
  expect(formatLessonSelection(source, start, start + 2, "clear").value).toBe("[color=red]앞 중요 뒤[/color]");
  expect(lessonInlinePlainText("[color=red]`[/color]` 문자[/color]")).toBe("[/color] 문자");
});
