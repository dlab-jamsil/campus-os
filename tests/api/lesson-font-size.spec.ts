import { expect, test } from "@playwright/test";
import { formatLessonSelection, lessonInlinePlainText, parseLessonInline } from "../../src/entities/lesson/inline-format";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";

test("선택 글자의 크기를 바꾸고 기본 크기로 돌려도 다른 서식은 유지한다", () => {
  const value = "앞 **중요** 뒤";
  const first = formatLessonSelection(value, 2, 8, { size: 23 });
  expect(first.value).toBe("앞 [size=23]**중요**[/size] 뒤");
  const next = formatLessonSelection(first.value, first.start, first.end, { size: 32 });
  expect(next.value).toBe("앞 [size=32]**중요**[/size] 뒤");
  expect(formatLessonSelection(next.value, next.start, next.end, { size: null }).value).toBe(value);
  expect(formatLessonSelection(next.value, next.start, next.end, "clear").value).toBe("앞 중요 뒤");
});

test("크기·색상·굵기 중첩과 Markdown 왕복을 보존한다", () => {
  const source = "[size=24][color=blue]**중요한 글**[/color][/size]";
  expect(parseLessonInline(source)).toMatchObject([{ type: "size", size: 24, children: [{ type: "color", children: [{ type: "bold" }] }] }]);
  expect(lessonInlinePlainText(source)).toBe("중요한 글");
  expect(lessonBlocksToMarkdown(legacyMarkdownToBlocks(source))).toBe(source);
  expect(lessonInlinePlainText("[size=24]큰 글 [size=12]작은 글[/size][/size]")).toBe("큰 글 작은 글");
  expect(formatLessonSelection("첫 줄\n\n둘째 줄", 0, 10, { size: 20 }).value).toBe("[size=20]첫 줄[/size]\n\n[size=20]둘째 줄[/size]");
});

test("잘못된 크기·미완성 태그와 코드 속 원문은 CSS로 해석하지 않는다", () => {
  expect(parseLessonInline("[size=11]작은 글[/size]")).toMatchObject([{type:"size",size:11}]);
  for (const size of [0, 10, 73, 20.5, NaN, Infinity]) {
    expect(formatLessonSelection("본문", 0, 2, { size }).value).toBe("본문");
    expect(lessonInlinePlainText(`[size=${size}]원문[/size]`)).toBe(`[size=${size}]원문[/size]`);
  }
  expect(parseLessonInline("`[size=24]코드[/size]`")).toEqual([{ type: "code", text: "[size=24]코드[/size]" }]);
  expect(formatLessonSelection("`[size=24]코드[/size]`", 0, 23, { size: null }).value).toBe("`[size=24]코드[/size]`");
  expect(lessonInlinePlainText("[size=24]미완성")).toBe("[size=24]미완성");
  expect(lessonInlinePlainText("[size=24]`[/size]` 글[/size]")).toBe("[/size] 글");
});

test("큰 글씨의 일부만 기본 크기로 되돌려도 양옆 크기와 중첩 서식을 유지한다", () => {
  for (const content of ["앞 중요한 글 뒤", "[color=blue]**앞 중요한 글 뒤**[/color]", "`앞 중요한 글 뒤`"]) {
    const source = `[size=32]${content}[/size]`;
    const start = source.indexOf("중요한 글");
    const reset = formatLessonSelection(source, start, start + 5, { size: null });
    expect(reset.value).not.toBe(source);
    expect(lessonInlinePlainText(reset.value)).toBe(lessonInlinePlainText(source));
    expect(reset.value.slice(reset.start, reset.end)).toBe("중요한 글");
    const styledText: { text: string; size?: number; marks: string[] }[] = [];
    const visit = (nodes: ReturnType<typeof parseLessonInline>, size?: number, marks: string[] = []) => {
      for (const node of nodes) {
        if ("text" in node) styledText.push({ text: node.text, size, marks: node.type === "code" ? [...marks, "code"] : marks });
        else visit(node.children, node.type === "size" ? node.size : size, node.type === "size" ? marks : [...marks, node.type]);
      }
    };
    visit(parseLessonInline(reset.value));
    expect(styledText).toEqual([
      { text: "앞 ", size: 32, marks: content.startsWith("[color") ? ["color", "bold"] : content.startsWith("`") ? ["code"] : [] },
      { text: "중요한 글", size: undefined, marks: content.startsWith("[color") ? ["color", "bold"] : content.startsWith("`") ? ["code"] : [] },
      { text: " 뒤", size: 32, marks: content.startsWith("[color") ? ["color", "bold"] : content.startsWith("`") ? ["code"] : [] },
    ]);
  }
});
