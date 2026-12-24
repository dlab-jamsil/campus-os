import type { Page } from "@playwright/test";

type Rubric = { level: number; label: string; descriptor: string }[];
type Item = { objectiveKey: string; sequence: number; title: string; description: string; levels: number; rubric: Rubric; weight: number; lessonIds: number[] };
type Goal = Omit<Item, "objectiveKey"> & {
  goalKey: string;
  source: { type: "COLLECTION" | "COURSE"; setId: number; collectionId: number | null; courseId: number | null; objectiveKey: string; revision: number } | null;
};
type GoalRequest = { goalKey?: string; source?: { setId: number; objectiveKey: string }; title?: string; description?: string; rubric?: Rubric; weight?: number };

const rubric = (...labels: string[]): Rubric => labels.map((label, i) => ({ level: i + 1, label, descriptor: `${label} 단계 설명` }));
const at = "2026-08-20T01:00:00Z";
const item = (key: string, sequence: number, title: string, levels: Rubric, lessonIds: number[] = []): Item => ({
  objectiveKey: key, sequence, title, description: `${title}을 수업에서 확인합니다.`, levels: levels.length, rubric: levels, weight: 1, lessonIds,
});

export type ClassGoalMockOptions = {
  /** 담당 밖으로 응답할 반. 실제 서버처럼 404 CLASS_GOAL_CLASS_NOT_FOUND를 준다. */
  outOfScopeClassIds?: number[];
  forbidden?: boolean;
  /** 첫 조회 한 번을 500으로 실패시킨다. */
  failLoadOnce?: boolean;
  /** 교안·과정 지표가 하나도 없는 과정. */
  emptyCandidates?: boolean;
  /** 리포트 양식의 RUBRIC 도달 기준. 이보다 단계가 적은 목표가 있으면 확정이 422다. */
  passLevel?: number;
  delayMs?: number;
};

export function classGoalPlanHandler(options: ClassGoalMockOptions = {}) {
  const sets = {
    course: { id: 9100, ownerType: "COURSE", collectionId: null, courseId: 71, version: 1, revision: 1,
      items: options.emptyCandidates ? [] : [item("obj-1", 1, "친구에게 작품을 설명한다", rubric("시작", "보통", "능숙"))] },
    basics: { id: 9001, ownerType: "COLLECTION", collectionId: 601, courseId: null, version: 3, revision: 3,
      items: options.emptyCandidates ? [] : [
        item("obj-1", 1, "반복문으로 같은 동작을 줄인다", rubric("시작", "보통", "능숙", "탁월"), [201]),
        item("obj-2", 2, "조건문으로 상황을 나눈다", rubric("도전", "도달"), [201]),
      ] },
  };
  const meta = (set: typeof sets.course | typeof sets.basics) => ({ ...set, items: set.items, updatedByName: "교안 담당", updatedAt: at });
  const empty = (collectionId: number) => ({ id: null, ownerType: "COLLECTION", collectionId, courseId: null, version: null, revision: 0, items: [], updatedByName: null, updatedAt: null });
  let plan: null | { id: number; classId: number; semesterId: number; courseId: number; status: "DRAFT" | "CONFIRMED"; version: number; intro: string; goals: Goal[]; confirmedRevision: number; confirmedAt: string | null; confirmedByName: string | null; updatedByName: string; updatedAt: string } = null;
  const confirmations: { revision: number; intro: string; goals: Goal[]; confirmedByName: string; confirmedAt: string }[] = [];
  let keySequence = 0;
  let failLoad = options.failLoadOnce ?? false;
  const requests: { method: string; path: string; body: unknown }[] = [];

  const fail = (status: number, code: string, path = "") => ({ status, json: { status, code, message: `${path}${path ? ": " : ""}입력 오류`, fieldErrors: {} } });
  const candidates = () => ({
    courseId: 71, course: meta(sets.course),
    collections: [
      { collectionId: 601, title: "파이썬 기초 학습 순서", published: true, sequence: 1, set: meta(sets.basics) },
      { collectionId: 602, title: "함수 프로젝트", published: false, sequence: 2, set: empty(602) },
    ],
  });
  const findSource = (setId: number, key: string) => {
    const set = [sets.course, sets.basics].find(row => row.id === setId);
    const found = set?.items.find(row => row.objectiveKey === key);
    return set && found ? { set, found } : null;
  };

  function save(body: { version?: number | null; intro?: string; goals: GoalRequest[] }) {
    if ((body.version ?? null) !== (plan?.version ?? null)) return fail(409, "CLASS_GOAL_PLAN_VERSION_CONFLICT");
    const used = new Set<string>();
    const goals: Goal[] = [];
    for (const [i, goal] of body.goals.entries()) {
      const path = `goals[${i}]`;
      const existing = goal.goalKey ? plan?.goals.find(row => row.goalKey === goal.goalKey) : undefined;
      if (goal.goalKey && !existing) return fail(422, "CLASS_GOAL_KEY_UNKNOWN", `${path}.goalKey`);
      if (goal.source) {
        if (goal.title !== undefined || goal.rubric !== undefined) return fail(400, "CLASS_GOAL_SOURCE_CONTENT_NOT_ALLOWED", path);
        const key = `${goal.source.setId}:${goal.source.objectiveKey}`;
        if (used.has(key)) return fail(400, "CLASS_GOAL_SOURCE_DUPLICATE", `${path}.source`);
        used.add(key);
        const source = findSource(goal.source.setId, goal.source.objectiveKey);
        if (!source) return fail(422, "CLASS_GOAL_SOURCE_NOT_FOUND", `${path}.source`);
        if (existing && existing.source?.objectiveKey !== goal.source.objectiveKey) return fail(422, "CLASS_GOAL_SOURCE_CHANGED", `${path}.source`);
        const { objectiveKey, ...content } = source.found;
        goals.push({ ...content, goalKey: existing?.goalKey ?? "", sequence: i + 1, source: {
          type: source.set.ownerType as "COURSE" | "COLLECTION", setId: source.set.id, collectionId: source.set.collectionId, courseId: source.set.courseId,
          objectiveKey, revision: source.set.revision,
        } });
      } else {
        if (existing?.source) return fail(422, "CLASS_GOAL_SOURCE_CHANGED", `${path}.source`);
        if (!goal.title?.trim() || !goal.rubric || goal.rubric.length < 2 || goal.rubric.length > 5) return fail(400, "CLASS_GOAL_CONTENT_REQUIRED", path);
        goals.push({ goalKey: existing?.goalKey ?? "", sequence: i + 1, title: goal.title.trim(), description: goal.description?.trim() ?? "",
          levels: goal.rubric.length, rubric: goal.rubric, weight: goal.weight ?? 1, lessonIds: [], source: null });
      }
    }
    const intro = body.intro?.trim() ?? "";
    // 서버처럼 키까지 비교한다. 같은 지표를 빼고 새 목표로 다시 넣으면(키 없음) 새 키를 받는 변경이다.
    const comparable = (rows: Goal[]) => JSON.stringify(rows);
    if (plan && plan.intro === intro && comparable(plan.goals) === comparable(goals)) return { status: 200, json: plan };
    for (const goal of goals) if (!goal.goalKey) goal.goalKey = `goal-${++keySequence}`;
    plan = {
      id: 7001, classId: 46007, semesterId: 101, courseId: 71, confirmedRevision: 0, confirmedAt: null, confirmedByName: null,
      ...plan, status: "DRAFT", version: (plan?.version ?? 0) + 1, intro, goals, updatedByName: "Young", updatedAt: at,
    };
    return { status: 200, json: plan };
  }

  function confirm(body: { expectedVersion: number }) {
    if (!plan) return fail(404, "CLASS_GOAL_PLAN_NOT_FOUND");
    if (body.expectedVersion !== plan.version) return fail(409, "CLASS_GOAL_PLAN_VERSION_CONFLICT");
    if (plan.status === "CONFIRMED") return { status: 200, json: plan };
    if (!plan.goals.length) return fail(422, "CLASS_GOAL_PLAN_EMPTY");
    const short = plan.goals.findIndex(goal => options.passLevel && goal.levels < options.passLevel);
    if (short !== -1) return fail(422, "CLASS_GOAL_PASS_LEVEL_EXCEEDS_LEVELS", `goals[${short}].levels`);
    const revision = plan.confirmedRevision + 1;
    const confirmedAt = `2026-08-2${revision}T02:00:00Z`;
    confirmations.unshift({ revision, intro: plan.intro, goals: plan.goals, confirmedByName: "Young", confirmedAt });
    plan = { ...plan, status: "CONFIRMED", version: plan.version + 1, confirmedRevision: revision, confirmedAt, confirmedByName: "Young" };
    return { status: 200, json: plan };
  }

  const handle = (url: URL, method: string, raw?: string | null) => {
    const match = url.pathname.match(/\/v1\/class-goal-plans\/classes\/(\d+)\/semesters\/(\d+)(\/[a-z]+)?(\/\d+)?$/);
    if (!match) throw new Error("Unexpected class goal URL");
    const body = raw ? JSON.parse(raw) : null;
    requests.push({ method, path: url.pathname, body });
    const [, classId, semesterId, suffix = "", revision] = match;
    if (options.forbidden) return fail(403, "CLASS_GOAL_PLAN_FORBIDDEN");
    if (classId !== "46007" || semesterId !== "101" || options.outOfScopeClassIds?.includes(Number(classId))) return fail(404, "CLASS_GOAL_CLASS_NOT_FOUND");
    if (method === "GET" && !suffix) {
      if (failLoad) { failLoad = false; return fail(500, "INTERNAL_ERROR"); }
      return plan ? { status: 200, json: plan } : fail(404, "CLASS_GOAL_PLAN_NOT_FOUND");
    }
    if (method === "GET" && suffix === "/candidates") return { status: 200, json: candidates() };
    if (method === "GET" && suffix === "/confirmations" && !revision) {
      return { status: 200, json: confirmations.map(row => ({ revision: row.revision, goalCount: row.goals.length, confirmedByName: row.confirmedByName, confirmedAt: row.confirmedAt })) };
    }
    if (method === "PUT" && !suffix) return save(body);
    if (method === "POST" && suffix === "/confirm") return confirm(body);
    throw new Error(`Unexpected class goal request ${method} ${url.pathname}`);
  };

  return {
    handle, requests,
    /** 교안 지표 세트를 다시 저장해 revision이 오른 상황. */
    reviseBasics() { sets.basics = { ...sets.basics, version: sets.basics.version + 1, revision: sets.basics.revision + 1, items: sets.basics.items.map((row, i) => i ? row : { ...row, title: `${row.title} (개정)` }) }; },
    /** 다른 사람이 먼저 저장해 version이 오른 상황. */
    bumpVersion() { if (plan) plan = { ...plan, version: plan.version + 1 }; },
  };
}

export async function installClassGoalPlanMock(page: Page, options: ClassGoalMockOptions = {}) {
  const mock = classGoalPlanHandler(options);
  await page.route(/\/v1\/class-goal-plans\//, async route => {
    const request = route.request();
    if (options.delayMs) await new Promise(resolve => setTimeout(resolve, options.delayMs));
    return route.fulfill(mock.handle(new URL(request.url()), request.method(), request.postData()));
  });
  return mock;
}
