import type { Page } from "@playwright/test";

export const objectiveDraft = {
  title: "반복문을 사용한다",
  rubric: [{ level: 1, label: "예제를 따라 쓴다" }, { level: 2, label: "직접 작성한다" }],
};

type Draft = {
  objectiveKey?: string;
  title: string;
  rubric: { level: number; label: string; descriptor?: string }[];
  lessonIds?: number[];
  description?: string;
  weight?: number;
};

const updatedAt = "2026-01-01T00:00:00Z";
const updatedByName = "교안 담당";
const linked = [
  { collectionId: 601, title: "반복문", published: true, sequence: 1 },
  { collectionId: 602, title: "함수", published: false, sequence: 2 },
];

function store(collectionId: number | null) {
  const owner = { ownerType: collectionId ? "COLLECTION" : "COURSE", collectionId, courseId: collectionId ? null : 71 };
  const history: { revision: number; items: (Draft & { objectiveKey: string })[] }[] = [];
  const used = new Set<string>();
  let counter = 0;
  const setId = collectionId ?? 71;
  const change = { changedAt: updatedAt, changedByName: updatedByName };
  const read = () => history.length
    ? { ...owner, id: setId, version: history.length, ...history[0], updatedAt, updatedByName }
    : { ...owner, id: null, version: null, revision: 0, items: [], updatedAt: null, updatedByName: null };

  function save({ version = null, items }: { version?: number | null; items: Draft[] }) {
    if (version !== read().version) return failure(409, "OBJECTIVE_SET_VERSION_CONFLICT");
    if (!history.length && !items.length) return { status: 200, json: read() };
    const keys = new Set<string>();
    for (const [i, item] of items.entries()) {
      const path = `items[${i}]`;
      if (!item.title.trim()) return failure(400, "VALIDATION_FAILED", "", { [path + ".title"]: "필수" });
      if (item.rubric.length < 2 || item.rubric.length > 5) {
        return failure(400, "VALIDATION_FAILED", "", { [path + ".rubric"]: "2~5단계" });
      }
      const invalid = item.rubric.findIndex((row, j) => row.level !== j + 1);
      if (invalid !== -1) return failure(400, "OBJECTIVE_RUBRIC_LEVEL_INVALID", path + `.rubric[${invalid}].level`);
      const lessons = item.lessonIds ?? [];
      if (new Set(lessons).size !== lessons.length) return failure(400, "OBJECTIVE_LESSON_DUPLICATE", path + ".lessonIds");
      if (collectionId && lessons.some(id => collectionId !== 601 || id !== 201)) {
        return failure(422, "OBJECTIVE_LESSON_NOT_IN_COLLECTION", path + ".lessonIds");
      }
      if (!collectionId && lessons.length) return failure(422, "OBJECTIVE_LESSON_NOT_ALLOWED", path + ".lessonIds");
      const key = item.objectiveKey;
      if (!key) continue;
      if (keys.has(key)) return failure(400, "OBJECTIVE_KEY_DUPLICATE", path + ".objectiveKey");
      keys.add(key);
    }
    for (const [i, { objectiveKey: key }] of items.entries()) {
      if (key && used.has(key) && !read().items.some(row => row.objectiveKey === key)) {
        return failure(422, "OBJECTIVE_KEY_RETIRED", `items[${i}].objectiveKey`);
      }
    }
    // Use a fixed field order for comparison, independent of request property order.
    const normalized = items.map((item, i) => ({
      objectiveKey: item.objectiveKey, sequence: i + 1, title: item.title.trim(),
      description: item.description?.trim() ?? "", lessonIds: item.lessonIds ?? [], weight: item.weight ?? 1,
      levels: item.rubric.length,
      rubric: item.rubric.map(row => ({
        level: row.level, label: row.label.trim(), descriptor: row.descriptor?.trim() ?? "",
      })),
    }));
    if (JSON.stringify(normalized) === JSON.stringify(history[0]?.items)) return { status: 200, json: read() };
    keys.forEach(key => used.add(key));
    const saved = normalized.map(item => {
      let key = item.objectiveKey;
      if (!key) {
        do { key = `obj-${++counter}`; } while (used.has(key));
        used.add(key);
      }
      return { ...item, objectiveKey: key };
    });
    history.unshift({ revision: history.length + 1, items: saved });
    return { status: 200, json: read() };
  }

  function revisions(url: URL, revision?: string) {
    if (revision) {
      const row = history.find(item => item.revision === Number(revision));
      return row ? { status: 200, json: { ...owner, setId, ...row, ...change } } : failure(404, "OBJECTIVE_REVISION_NOT_FOUND");
    }
    const page = Number(url.searchParams.get("page") ?? 0);
    const size = Number(url.searchParams.get("size") ?? 20);
    if (size < 1 || size > 100 || page < 0) return failure(400, "PAGE_INVALID");
    const content = history.slice(page * size, (page + 1) * size).map(row => ({ ...change, revision: row.revision, itemCount: row.items.length }));
    return { status: 200, json: { page, size, content, totalElements: history.length } };
  }
  return { read, save, revisions };
}

function failure(status: number, code: string, path = "", fieldErrors = {}) {
  return { status, json: { status, code, message: path + ": 입력 오류", fieldErrors } };
}

export function objectiveHandler() {
  const course = store(null);
  const collections = new Map(linked.map(row => [row.collectionId, store(row.collectionId)]));
  return (url: URL, method: string, body?: string | null) => {
    const match = url.pathname.match(/\/v1\/(academic\/courses|lesson-collections)\/(\d+)\/objectives(.*)$/);
    if (!match) throw new Error("Unexpected objective URL");
    const [, scope, id, suffix] = match;
    const isCourse = scope === "academic/courses";
    const target = isCourse ? (id === "71" ? course : undefined) : collections.get(Number(id));
    if (!target) return failure(404, isCourse ? "COURSE_NOT_FOUND" : "LESSON_COLLECTION_NOT_FOUND");
    if (method === "PUT" && !suffix) return target.save(JSON.parse(body!));
    if (method !== "GET") throw new Error("Unexpected objective method");
    if (!suffix) return { status: 200, json: target.read() };
    if (/^\/revisions(\/\d+)?$/.test(suffix)) return target.revisions(url, suffix.split("/")[2]);
    if (isCourse && suffix === "/sources") return { status: 200, json: {
      courseId: 71, course: course.read(), collections: linked.map(row => ({ ...row, set: collections.get(row.collectionId)!.read() })),
    } };
    throw new Error("Unexpected objective path");
  };
}

export async function installObjectiveMock(page: Page) {
  const handle = objectiveHandler();
  await page.route(/\/v1\/(academic\/courses|lesson-collections)\/\d+\/objectives(?:[/?]|$)/, route => {
    const request = route.request();
    return route.fulfill(handle(new URL(request.url()), request.method(), request.postData()));
  });
}
