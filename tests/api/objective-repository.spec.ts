import { expect, test } from "@playwright/test";
import { createApiClient } from "../../src/shared/api/api-client";
import { ApiError } from "../../src/shared/api/api-error";
import { WireContractError } from "../../src/shared/api/wire-contract";
import { objectiveRepository } from "../../src/entities/objective/api/objective-repository";
import { objectiveError } from "../../src/entities/objective/api/objective-error";
import { parseSet } from "../../src/entities/objective/api/objective-dto";
import { objectiveDraft, objectiveHandler } from "./fixtures/objectives";

const course = { ownerType: "COURSE", courseId: "71", collectionId: null } as const;
const collection = { ownerType: "COLLECTION", collectionId: "601", courseId: null } as const;

function setup() {
  const handle = objectiveHandler();
  const writes: unknown[] = [];
  const client = createApiClient({
    baseUrl: "https://example.test/api",
    fetch: async (url, init) => {
      const body = init?.body as string | undefined;
      if (body) writes.push(JSON.parse(body));
      const { json, status } = handle(new URL(String(url)), init?.method ?? "GET", body);
      return Response.json(json, { status });
    },
  });
  return { api: objectiveRepository(client), writes };
}

for (const owner of [course, collection]) {
  test(`${owner.ownerType} 전체 교체, 단계 변경과 삭제 뒤에도 이력을 보존한다`, async () => {
    const { api, writes } = setup();
    const empty = await api.load(owner);
    expect(empty).toMatchObject({ ...owner, id: null, version: null, revision: 0, items: [] });
    const lessonIds = owner.collectionId ? ["201"] : [];
    const first = await api.save(owner, { version: empty.version, items: [{ ...objectiveDraft, lessonIds }] });
    expect(first.items[0]).toMatchObject({ levels: 2, sequence: 1, lessonIds, objectiveKey: "obj-1" });
    const rubric = Array.from({ length: 5 }, (_, i) => ({ level: i + 1, label: String(i + 1) }));
    const second = await api.save(owner, { version: first.version, items: [objectiveDraft, { ...first.items[0], rubric }] });
    expect(writes[1]).toEqual({ version: first.version, items: [objectiveDraft, {
      title: objectiveDraft.title, objectiveKey: "obj-1", weight: 1, description: "", lessonIds: lessonIds.map(Number), rubric,
    }] });
    expect(second.items.map(item => item.levels)).toEqual([2, 5]);
    await expect(api.save(owner, first)).rejects.toMatchObject({ status: 409 });
    expect(await api.load(owner)).toEqual(second);
    await api.save(owner, { version: second.version, items: [] });
    expect((await api.revisions(owner)).content.map(row => row.itemCount)).toEqual([0, 2, 1]);
    expect((await api.revisions(owner, 1, 1)).content[0].revision).toBe(2);
    expect(await api.revision(owner, 1)).toMatchObject({ setId: first.id, items: first.items, revision: 1 });
    await expect(api.revision(owner, 4)).rejects.toMatchObject({ status: 404 });
    await expect(api.save(owner, { version: (await api.load(owner)).version, items: first.items }).catch(objectiveError))
      .resolves.toMatchObject({ status: 422, code: "OBJECTIVE_KEY_RETIRED", paths: ["items[0].objectiveKey"] });
  });
}

test("과정 후보에 게시 전 교안과 빈 세트도 연결 순서대로 포함한다", async () => {
  const { api } = setup();
  const saved = await api.save(collection, { version: null, items: [objectiveDraft] });
  expect(await api.sources("71")).toMatchObject({
    course: { ...course, items: [] }, collections: [
      { collectionId: "601", set: saved }, { collectionId: "602", published: false, set: { revision: 0, items: [] } },
    ],
  });
});

test("입력 경로를 추출하고 서버 원문을 노출하지 않는다", async () => {
  const { api } = setup();
  for (const [patch, status, field] of [
    [{ title: "" }, 400, "title"], [{ rubric: objectiveDraft.rubric.slice().reverse() }, 400, "rubric[0].level"], [{ lessonIds: ["201"] }, 422, "lessonIds"],
  ] as const) {
    const result = await api.save(course, { version: null, items: [objectiveDraft, { ...objectiveDraft, ...patch }] }).catch(objectiveError);
    expect(result).toMatchObject({ status, paths: [`items[1].${field}`], conflict: false });
  }
  for (const status of [401, 403, 409]) {
    const result = objectiveError(new ApiError({ kind: "http", status, message: "raw", details: { message: "raw" } }));
    expect(result.message).not.toContain("raw");
    expect(result.conflict).toBe(status === 409);
  }
});

test("단계 수와 번호 또는 소유자가 틀린 응답은 거부한다", () => {
  const handle = objectiveHandler();
  const { json } = handle(new URL("https://example.test/v1/academic/courses/71/objectives"), "PUT", JSON.stringify({ items: [objectiveDraft] }));
  if (!("items" in json)) throw new Error("Expected set");
  expect(() => parseSet(json, collection)).toThrow(WireContractError);
  for (const patch of [{ levels: 1 }, { levels: 3 }, { levels: 6 }, { rubric: json.items[0].rubric.slice().reverse() }]) {
    expect(() => parseSet({ ...json, items: [{ ...json.items[0], ...patch }] }, course)).toThrow(WireContractError);
  }
});

test("교안에 속하지 않거나 중복된 챕터는 저장하지 않는다", async () => {
  const { api } = setup();
  for (const [lessonIds, code] of [
    [["201", "201"], "OBJECTIVE_LESSON_DUPLICATE"], [["202"], "OBJECTIVE_LESSON_NOT_IN_COLLECTION"],
  ] as const) {
    await expect(api.save(collection, { version: null, items: [{ ...objectiveDraft, lessonIds: [...lessonIds] }] }).catch(objectiveError))
      .resolves.toMatchObject({ code, paths: ["items[0].lessonIds"] });
  }
  expect((await api.load(collection)).revision).toBe(0);
});
