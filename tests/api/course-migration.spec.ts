import { expect, test } from "@playwright/test";
import { applyMatches, migrationPlan } from "../../src/entities/curriculum/course-migration";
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
