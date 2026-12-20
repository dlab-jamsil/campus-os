import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

export const curriculumSeed = JSON.parse(readFileSync(new URL("../../api/fixtures/curriculum-v12.json", import.meta.url), "utf8"));
export async function installCurriculumBoardMock(page: Page, options: { migrate?: boolean; unpublished?: boolean; saveConflict?: boolean; publishConflict?: boolean; placementConflict?: boolean; failPublished?: boolean; failPlacement?: boolean; saveFailure?: boolean; longTitle?: boolean; placement?: Record<string, unknown>; placementsByStudent?: Record<number, Record<string, unknown>> } = {}) {
  let draft = structuredClone(curriculumSeed);
  if (options.longTitle) draft.content.courses[3].title = "파이썬으로 스스로 생각하고 인공지능 서비스를 만드는 긴 한국어 과정";
  draft.revision = options.unpublished ? 0 : 1; draft.publishedRevision = options.unpublished ? null : 1;
  draft.bindings = [{ nodeId: "pas1", courseIds: [71], contestIds: [] }];
  if (options.migrate) {
    draft.content.courses.find((node: { id: string }) => node.id === "pas1").title = "Python C1";
    draft.bindings = [{ nodeId: "pas1", courseIds: [], contestIds: [81] }];
  }
  let published = options.unpublished ? null : { revision: 1, content: structuredClone(draft.content), layout: structuredClone(draft.layout), linkedContests: [] };
  const placements = new Map<number, Record<string, any>>();
  const placement = (studentId: number) => {
    if (!placements.has(studentId)) placements.set(studentId, { studentId, revision: 0, currentNodeId: "pas1", currentStageIndex: null, nextNodeId: "pas2", completedNodeIds: ["intro"], legacyCurrentStageId: 91, history: [], ...options.placement, ...options.placementsByStudent?.[studentId] });
    return placements.get(studentId)!;
  };
  const writes: { path: string; body: any }[] = []; const reads: string[] = [];
  let saveConflict = options.saveConflict, publishConflict = options.publishConflict, placementConflict = options.placementConflict;
  await page.route("**/api/v1/**", async route => {
    const request = route.request(), path = new URL(request.url()).pathname, method = request.method();
    if (!path.includes("/curriculum")) return route.fallback();
    if (method === "GET") reads.push(path);
    if (path.endsWith("/curriculum/course-map")) return route.fulfill({ json: published ? [{ nodeId: "pas1", title: "Python AI Studio 1", courseIds: [71] }] : [] });
    const fail = (status: number) => route.fulfill({ status, json: { code: "CURRICULUM_REVISION_CONFLICT", message: "다른 변경이 먼저 저장되었습니다." } });
    if (path.includes("/public/campuses/")) {
      if (options.failPublished) return fail(500);
      return published ? route.fulfill({ json: published }) : fail(404);
    }
    if (path.endsWith("/curriculum/draft")) {
      if (method === "GET") return route.fulfill({ json: draft });
      if (saveConflict) { saveConflict = false; draft.revision++; return fail(409); }
      if (options.saveFailure) return fail(500);
      const body = request.postDataJSON(); if (body.revision !== draft.revision) return fail(409);
      writes.push({ path, body }); draft = { ...draft, ...body, revision: draft.revision + 1 }; return route.fulfill({ json: draft });
    }
    if (path.endsWith("/curriculum/publish")) {
      if (publishConflict) { publishConflict = false; draft.publishedRevision = draft.revision; return fail(409); }
      const body = request.postDataJSON(); if (body.revision !== draft.revision || body.publishedRevision !== draft.publishedRevision) return fail(409);
      writes.push({ path, body }); draft.publishedRevision = draft.revision;
      published = { revision: draft.revision, content: structuredClone(draft.content), layout: structuredClone(draft.layout), linkedContests: [] };
      return route.fulfill({ json: draft });
    }
    if (path.endsWith("/curriculum/level-up-conditions")) return route.fulfill({ json: [] });
    if (path.endsWith("/curriculum/placement-summary")) {
      const params = new URL(request.url()).searchParams;
      const node = params.get("node");
      const rows = [{ studentId: 4, name: "샘플학생01", grade: "초4" }, { studentId: 5, name: "이서윤", grade: "초5" }]
        .filter(row => row.name.includes(params.get("keyword") ?? ""));
      const nodesOf = (row: typeof rows[number]) => {
        const p = placement(row.studentId);
        return new Set<string>([p.currentNodeId, ...(p.enrolledNodeIds ?? [])].filter(Boolean));
      };
      const unplaced = rows.filter(row => !nodesOf(row).size);
      const inNode = (id: string) => rows.filter(row => nodesOf(row).has(id));
      const nodes = [...new Set(rows.flatMap(row => [...nodesOf(row)]))].map(nodeId => ({ nodeId, studentCount: inNode(nodeId).length }));
      return route.fulfill({ json: { studentCount: rows.length, unplacedCount: unplaced.length, nodes,
        members: node === "all" ? rows : node === "none" ? unplaced : node ? inNode(node) : [] } });
    }

    if (path.endsWith("/curriculum/history")) return route.fulfill({ json: [] });
    if (path.endsWith("/curriculum/timetable")) return route.fulfill({ json: published ? [{ nodeId: "pas1", courseId: 71, courseName: "Python C1", semesterId: 11, startsOn: "2026-11-28", endsOn: null, dayOfWeek: "SATURDAY", startTime: "13:00:00", durationMinutes: 110, timezone: "Asia/Seoul" }] : [] });
    const match = path.match(/\/curriculum\/students\/(\d+)$/);
    if (match && method === "GET") return options.failPlacement ? fail(403) : route.fulfill({ json: placement(Number(match[1])) });
    if (method === "PUT" && (match || path.endsWith("/students/batch"))) {
      const body = request.postDataJSON(); const items = match ? [{ studentId: Number(match[1]), placement: body }] : body.items;
      if (placementConflict) { placementConflict = false; placement(items[0].studentId).revision++; placement(items[0].studentId).completedNodeIds.push("ais1"); return fail(409); }
      if (items.some((item: any) => item.placement.revision !== placement(item.studentId).revision)) return fail(409);
      writes.push({ path, body });
      const result = items.map((item: any) => {
        const previous = placement(item.studentId), current = { ...item.placement }; delete current.revision;
        const saved = { ...previous, ...item.placement, revision: previous.revision + 1, legacyCurrentStageId: null, history: [...previous.history, { revision: previous.revision + 1, previous: { currentNodeId: previous.currentNodeId, currentStageIndex: previous.currentStageIndex, nextNodeId: previous.nextNodeId, completedNodeIds: previous.completedNodeIds }, current, changedAt: "2026-12-02T08:00:00Z" }] };
        placements.set(item.studentId, saved); return saved;
      });
      return route.fulfill({ json: match ? result[0] : result });
    }
    return route.fallback();
  });
  return { getWrites: () => writes, getReads: () => reads, getDraft: () => draft, getPublished: () => published };
}
