import { expect, test } from "@playwright/test";
import { readLearningSites } from "../../src/entities/lesson/learning-sites";

test("사이트 설정이 없거나 읽을 수 없으면 바로가기를 노출하지 않는다", () => {
  for (const value of [undefined, "", "{", "null", "{}"]) expect(readLearningSites(value)).toEqual([]);
});

test("잘못된 주소와 중복 항목을 제외하고 설정 순서대로 사이트를 표시한다", () => {
  const sites = readLearningSites(JSON.stringify([
    null,
    { name: " ", host: "empty.example.test" },
    { name: "연습", host: "Code.example.test", icon: "/mark.svg" },
    { name: "중복", host: "code.example.test" },
    { name: "주소 오류", host: "example.test@other.test" },
    { name: "실습", host: "quiz.example.test", icon: "https://other.test/image" },
  ]));
  expect(sites).toEqual([
    { name: "연습", host: "code.example.test", icon: "/mark.svg" },
    { name: "실습", host: "quiz.example.test", icon: "/favicon.ico" },
  ]);
});
