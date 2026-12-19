import { expect, test } from "@playwright/test";
import { applyMatches, boardCourseLanes, migrationPlan } from "../../src/entities/curriculum/course-migration";
import type { CurriculumDraft } from "../../src/entities/curriculum/models";
import type { CourseDefinition } from "../../src/entities/models";
import { readFileSync } from "node:fs";
const seed = JSON.parse(readFileSync(new URL("./fixtures/curriculum-v12.json", import.meta.url), "utf8"));

const catalog = (id: string, name: string, status: CourseDefinition["status"] = "운영 중"): CourseDefinition =>
  ({ id, name, status, category: "", code: "", target: "", description: "", durationMinutes: 60, version: 1 });

function makeDraft() {
  const draft = structuredClone(seed) as unknown as CurriculumDraft;
  draft.content.courses[0].title = "Python 기초";
  draft.bindings = [{ nodeId: draft.content.courses[0].id, courseIds: [], contestIds: ["81"] },
    { nodeId: draft.content.courses[1].id, courseIds: ["72", "73"], contestIds: [] }];
  return draft;
}

test("유일하게 일치하는 운영 과정만 연결하고 기존 연결과 대회 및 원본은 보존한다", () => {
  const draft = makeDraft();
  const { matches } = migrationPlan(draft, [catalog("71", "  PYTHON   기초 ")]);
  expect(matches).toHaveLength(1);
  const next = applyMatches(draft, matches);
  expect(next.bindings[0]).toEqual({ ...draft.bindings[0], courseIds: ["71"] });
  expect(next.bindings[1]).toEqual(draft.bindings[1]);
  expect(draft.bindings[0].courseIds).toEqual([]);
  expect(applyMatches(next, matches)).toEqual(next);
});

test("부분 일치, 중복, 보관, 준비 중, 다른 과목에 연결된 과정은 자동 연결하지 않는다", () => {
  const draft = makeDraft();
  const name = draft.content.courses[0].title;
  for (const courses of [[catalog("71", "Python")], [catalog("71", name), catalog("74", name)],
    [catalog("71", name, "보관됨")], [catalog("71", name, "준비 중")], [catalog("72", name)]]) {
    expect(migrationPlan(draft, courses).matches).toEqual([]);
  }
  draft.content.courses[2].title = name;
  expect(migrationPlan(draft, [catalog("71", name)]).matches).toEqual([]);
});

test("게시된 모든 과목의 색상은 보드 배치를 따르고 연결이 없을 때만 유일한 운영명으로 보완한다", () => {
  const board = seed.layout.nodes.map(({ id }: { id: string }) => ({ nodeId: id, title: id, courseIds: [id, id + "-2"] }));
  const colors = boardCourseLanes(board, []);
  for (const node of seed.layout.nodes) {
    expect(colors[node.id]).toBe(node.lane);
    expect(colors[node.id + "-2"]).toBe(node.lane);
  }
  expect(boardCourseLanes([
    { nodeId: "pas1", title: "Python", courseIds: [] },
    { nodeId: "koai1", title: "AI", courseIds: [] },
    { nodeId: "m4", title: "Maker", courseIds: ["4"] },
  ], [catalog("1", " python "), catalog("2", "AI"), catalog("3", "AI"), catalog("4", "Python2"), catalog("5", "Maker")]))
    .toEqual({ "1": "python", "4": "maker" });
});

test("기존 과정 분류는 게시된 보드의 색상만 보완하며 명시적 연결과 정확한 이름이 우선한다", () => {
  const board = seed.layout.nodes.map(({ id }: { id: string }) =>
    ({ nodeId: id, title: id === "m4" ? "Python 로봇" : id, courseIds: id === "ais1" ? ["linked"] : [] }));
  const courses = [
    { ...catalog("intro", "기초"), category: "블록코딩" }, { ...catalog("py", "기초"), category: "Python" },
    catalog("koai", "Python KOAI 2"), catalog("data", "Python Data PBL"), catalog("analysis", "데이터 분석"),
    catalog("maker", "레고 코딩"), catalog("ai", "AI"), catalog("project", "Python 프로젝트"),
    catalog("intensive", "Code 속성"), catalog("cert", "자격증프로젝트"),
    catalog("unknown", "프로젝트"), catalog("closed", "Python 7", "보관됨"),
    catalog("linked", "Python 3"), catalog("exact", "Python 로봇"),
  ];
  expect(boardCourseLanes(board, courses)).toEqual({
    intro: "common", py: "python", koai: "data", data: "data", analysis: "data", maker: "maker",
    intensive: "python", cert: "python", ai: "aistudio", project: "python", linked: "aistudio", exact: "maker",
  });
  expect(boardCourseLanes([], courses)).toEqual({});
});
