import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test } from "@playwright/test";

test("오프라인 따라 만들기는 주석과 문자열의 # 및 공백을 구별한다", () => {
  const script = readFileSync("src/features/lessons/offline/grading.js", "utf8");
  const matches = runInNewContext(script + "\n;matchesOutput") as (code: string, expected: string, mode: string) => boolean;
  for (const [code, expected, passed] of [
    ["color='#0f0'", "color='#f00'", false],
    ["print('ab')", "print('a b')", false],
    ["returnx", "return x", false],
    ["color='#ff0' # yellow", "color = '#ff0'", true],
    ['s = """first\n# second"""', 's = """first\n# other"""', false],
  ] as const) expect(matches(code, expected, "CODE_LINES")).toBe(passed);
});
