import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ApiError } from "../../src/shared/api/api-error";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { mapLesson } from "../../src/entities/lesson/api/lesson-material-mapper";
import { saveLessonDraft } from "../../src/entities/lesson/api/lesson-draft-repository";
import type { LessonDto } from "../../src/entities/lesson/api/lesson-material-dto";
import type { LessonRequester } from "../../src/entities/lesson/api/lesson-material-repository";

const fixture = () => JSON.parse(readFileSync(new URL("./fixtures/lesson-page.json", import.meta.url), "utf8")).content[0] as LessonDto;
const conflict = () => new ApiError({ kind: "http", status: 409, message: "충돌", details: { code: "LESSON_VERSION_CONFLICT" } });
const response = <T>(data: T) => ({ data, status: 200, headers: new Headers() }) as ApiResponse<T>;
function server(initial: LessonDto, alwaysConflict = false) {
  let current = structuredClone(initial); const requests: { path: string; version?: number }[] = [];
  const requester: LessonRequester = { async request<T>(path, options) {
    const body = options?.body as { version?: number; unit?: LessonDto["units"][0] } | undefined;
    requests.push({ path, version: body?.version });
    if (options?.method !== "PUT") return response(current as T);
    if (alwaysConflict || body?.version !== current.version) throw conflict();
    current = { ...current, version: current.version + 1, units: current.units.map(unit => unit.id === body?.unit?.id ? { ...unit, ...body.unit, attachments: unit.attachments, content: null } : unit) };
    return response(current as T);
  } };
  return { requester, requests };
}
const change = (base: ReturnType<typeof mapLesson>, index = 0) => ({ ...base, units: base.units!.map((unit, i) => i === index ? { ...unit, title: "계속 작성한 페이지" } : unit) });

test("응답이 유실된 저장은 DB 내용과 비교해 이미 저장된 것으로 복구한다", async () => {
  const original = fixture(); const base = mapLesson(original); const lesson = change(base);
  const remote = { ...original, version: original.version + 1, units: original.units.map((unit, i) => i === 0 ? { ...unit, title: lesson.units![0].title } : unit) };
  const { requester, requests } = server(remote);
  expect((await saveLessonDraft(requester, { base, lesson, unitId: "401" })).version).toBe(remote.version);
  expect(requests).toHaveLength(2); // Initial conflict and a read; no duplicate write.
});

test("다른 페이지의 변경을 보존하면서 최신 버전으로 한 번만 다시 저장한다", async () => {
  const original = fixture(); const base = mapLesson(original); const lesson = change(base);
  const remote = { ...original, version: original.version + 1, units: original.units.map((unit, i) => i === 1 ? { ...unit, title: "다른 창에서 바꾼 페이지" } : unit) };
  const { requester, requests } = server(remote);
  const saved = await saveLessonDraft(requester, { base, lesson, unitId: "401" });
  expect(saved.units?.slice(0, 2).map(unit => unit.title)).toEqual(["계속 작성한 페이지", "다른 창에서 바꾼 페이지"]);
  expect(requests.map(item => item.version)).toEqual([original.version, undefined, remote.version]);
});

test("같은 페이지의 동시 수정과 원격 수정 페이지 삭제는 자동 덮어쓰지 않는다", async () => {
  const original = fixture(); const base = mapLesson(original);
  const remote = { ...original, version: original.version + 1, units: original.units.map((unit, i) => i === 0 ? { ...unit, title: "먼저 저장된 다른 내용" } : unit) };
  for (const lesson of [change(base), { ...base, units: base.units!.slice(1) }]) {
    const { requester, requests } = server(remote);
    await expect(saveLessonDraft(requester, { base, lesson })).rejects.toMatchObject({ status: 409 });
    expect(requests).toHaveLength(2);
  }
});

test("재시도 중 다시 충돌하면 무한 요청 없이 작성자에게 오류를 전달한다", async () => {
  const original = fixture(); const base = mapLesson(original);
  const { requester, requests } = server({ ...original, version: original.version + 1 }, true);
  await expect(saveLessonDraft(requester, { base, lesson: change(base), unitId: "401" })).rejects.toMatchObject({ status: 409 });
  expect(requests).toHaveLength(3);
});

test("새 페이지 저장 응답이 유실돼도 발급된 ID로 기존 저장을 확인한다", async () => {
  const original = fixture(); const base = mapLesson(original);
  const lesson = { ...base, units: [...base.units!, { id: "draft-new", sequence: 5, title: "새 페이지", blocks: [], resources: [] }] };
  const { requester, requests } = server({ ...original, version: original.version + 1, units: [...original.units, { id: 405, sequence: 5, title: "새 페이지", content: null, contentSchemaVersion: 1, contentBlocks: [], attachments: [], gradingRules: null, answerRules: null }] });
  const saved = await saveLessonDraft(requester, { base, lesson });
  expect(saved.units?.at(-1)?.id).toBe("405"); expect(requests).toHaveLength(2);
});
