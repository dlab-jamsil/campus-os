import type { Page, Route } from "@playwright/test";

/**
 * In-memory stand-in for the template-based portal report API (BE #529/#533) with demo data only.
 * It keeps one report per phase and mirrors the server rules the editor depends on:
 * required sections at publish, remedy and override reasons at save, refresh keeping instructor values.
 */
type Phase = "BEGINNING" | "MIDDLE" | "ENDING";
type Section = { key: string; type: string; label: string; help?: string; required: boolean; parentVisible: boolean; config: Record<string, unknown> };
type Block = { key: string; type: string; hidden: boolean; value: Record<string, unknown> };

const rubric = (labels: string[]) => labels.map((label, i) => ({ level: i + 1, label, descriptor: `${label} 수준으로 해결해요.` }));
export const demoGoals = [
  { goalKey: "loop", sequence: 1, title: "반복문으로 같은 동작을 줄인다", description: "for 문으로 반복되는 그림을 그린다.", levels: 4, rubric: rubric(["시작", "연습", "도달", "응용"]), weight: 1, lessonIds: [301], source: null },
  { goalKey: "branch", sequence: 2, title: "조건에 따라 다르게 움직인다", description: "if 문으로 두 가지 경우를 나눈다.", levels: 4, rubric: rubric(["시작", "연습", "도달", "응용"]), weight: 1, lessonIds: [], source: null },
];
export const demoTemplates: Record<Phase, { id: number; versionId: number; name: string; sections: Section[] }> = {
  BEGINNING: { id: 11, versionId: 111, name: "학기 초 안내", sections: [
    { key: "classIntro", type: "CLASS_INTRO", label: "수업 소개", required: true, parentVisible: true, config: {} },
    { key: "goals", type: "GOAL_LIST", label: "이번 학기 학습 목표", required: true, parentVisible: true, config: { allowStudentNote: true } },
    { key: "plan", type: "TEXT", label: "첫 수업 관찰", help: "첫 2주 동안 본 모습을 적어 주세요.", required: true, parentVisible: true, config: { maxLength: 1000 } },
    { key: "attendance", type: "ATTENDANCE", label: "출결", required: false, parentVisible: true, config: {} },
    { key: "memo", type: "INTERNAL_NOTE", label: "검토자 메모", required: false, parentVisible: false, config: {} },
  ] },
  MIDDLE: { id: 12, versionId: 121, name: "중간 점검", sections: [
    { key: "scores", type: "GOAL_SCORES", label: "목표별 도달", required: true, parentVisible: true, config: { scale: "RUBRIC", passLevel: 3 } },
    { key: "metrics", type: "METRICS", label: "학습 지표", required: true, parentVisible: true, config: { metrics: ["ATTENDANCE", "LESSON_PROGRESS"] } },
    { key: "strengths", type: "STRENGTHS", label: "잘한 점", required: true, parentVisible: true, config: { min: 1, max: 3 } },
    { key: "improvements", type: "IMPROVEMENTS", label: "보완할 점", required: true, parentVisible: true, config: { max: 3 } },
  ] },
  ENDING: { id: 13, versionId: 131, name: "학기 마무리", sections: [
    { key: "summary", type: "TEXT", label: "총평", required: true, parentVisible: true, config: { maxLength: 1000 } },
    { key: "scores", type: "GOAL_SCORES", label: "목표 점수", required: true, parentVisible: true, config: { scale: "PERCENT" } },
    { key: "achievements", type: "ACHIEVEMENTS", label: "이번 학기 성과", required: false, parentVisible: true, config: { allowedKinds: ["WORK", "CERTIFICATION", "EXTRA"] } },
    { key: "metrics", type: "METRICS", label: "작품 수", required: false, parentVisible: true, config: { metrics: ["WORK_COUNT"] } },
    { key: "attendance", type: "ATTENDANCE", label: "학기 출결", required: true, parentVisible: true, config: {} },
  ] },
};
const intro = "블록 코딩으로 시작해 파이썬 기초 문법까지 다루는 수업이에요.";

export async function installReportBlockMock(page: Page, options: { missingTemplate?: Phase[]; withoutPeriod?: Phase[]; existing?: Partial<Record<Phase, "legacy">> } = {}) {
  const state = {
    reports: {} as Partial<Record<Phase, Record<string, unknown>>>,
    goalRatio: { numerator: 9, denominator: 12 },
    attendance: { present: 8, late: 1, absent: 1 },
    nextFailure: null as null | { status: number; body: Record<string, unknown> },
    reviewComment: {} as Partial<Record<Phase, string>>,
    reviewRequired: {} as Partial<Record<Phase, boolean>>,
  };
  const calls: { method: string; path: string; body: Record<string, unknown> | null }[] = [];

  const metrics = (from: string, through: string) => ({
    from, through, computedAt: "2026-10-16T01:00:00Z",
    attendance: { from, through, total: 11, ...state.attendance, unconfirmed: 1, scheduledMakeups: 0, completedMakeups: 0, entries: [] },
    lessonProgress: { numerator: 18, denominator: 24 }, lessonAccuracy: { numerator: 15, denominator: 20 }, assessment: { attempts: 1, averagePercent: 82 },
    works: [{ id: 701, title: "미로 탈출 게임", date: "2026-09-20", detail: "Scratch" }, { id: 702, title: "거북이 그림", date: "2026-10-04", detail: "Python" }], workCount: 2,
    certifications: [{ id: 801, title: "코딩 기초 2급", date: "2026-10-10", detail: "취득" }], contests: [], goals: { loop: state.goalRatio },
  });
  const autoFor = (block: Block, section: Section, m: ReturnType<typeof metrics>) => {
    if (block.type === "GOAL_SCORES") {
      const rubricScale = section.config.scale === "RUBRIC";
      const items = (block.value.items as Record<string, unknown>[]).map(item => {
        const ratio = item.goalKey === "loop" ? m.goals.loop : null;
        const rate = ratio ? ratio.numerator / ratio.denominator : null;
        const value = rate === null ? null : rubricScale ? Math.max(1, Math.round(rate * 4)) : Math.round(rate * 100);
        return { ...item, auto: value === null ? null : { value, basis: [`관련 챕터 ${ratio!.denominator}페이지 중 ${ratio!.numerator}페이지 정답·읽음 완료`] } };
      });
      const scored = items.filter(item => item.value !== null);
      const passed = rubricScale ? scored.filter(item => (item.value as number) >= (section.config.passLevel as number)).length : null;
      const rate = scored.length === items.length ? rubricScale ? passed! / items.length : scored.reduce((sum, item) => sum + (item.value as number), 0) / items.length / 100 : null;
      return { ...block, value: { items, attainment: { scale: rubricScale ? "RUBRIC" : "PERCENT", passLevel: rubricScale ? section.config.passLevel : null, passedGoals: passed, scoredGoals: scored.length, totalGoals: items.length, rate } } };
    }
    if (block.type === "METRICS") {
      const confirmed = state.attendance.present + state.attendance.late + state.attendance.absent;
      const values: Record<string, { value: number; basis: string }> = {
        ATTENDANCE: { value: Math.round((state.attendance.present + state.attendance.late) * 100 / confirmed), basis: `정규 11회 중 출석 ${state.attendance.present}·지각 ${state.attendance.late}·결석 ${state.attendance.absent}·미확인 1` },
        LESSON_PROGRESS: { value: 75, basis: "볼 수 있는 교안 24페이지 중 18페이지 완료" }, WORK_COUNT: { value: 2, basis: "승인된 작품 2개" },
      };
      return { ...block, value: { items: (block.value.items as Record<string, unknown>[]).map(item => ({ ...item, auto: { value: values[item.metric as string].value, basis: [values[item.metric as string].basis] } })) } };
    }
    if (block.type === "GOAL_LIST") return { ...block, value: { ...block.value, goals: demoGoals.map(goal => ({ goalKey: goal.goalKey, title: goal.title, description: goal.description })) } };
    if (block.type === "CLASS_INTRO") return { ...block, value: { ...block.value, source: block.value.text === intro ? "CLASS_PLAN" : "CUSTOM" } };
    return block;
  };
  const decorate = (phase: Phase, report: Record<string, unknown>) => {
    const document = report.document as Record<string, unknown>;
    const m = document.metrics as ReturnType<typeof metrics>;
    document.blocks = (document.blocks as Block[]).map((block, i) => autoFor(block, demoTemplates[phase].sections[i], m));
    return report;
  };
  const initialValue = (section: Section): Record<string, unknown> => {
    switch (section.type) {
      case "TEXT": case "INTERNAL_NOTE": return { text: "" };
      case "CLASS_INTRO": return { text: intro };
      case "GOAL_LIST": return { studentNote: "" };
      case "GOAL_SCORES": return { items: demoGoals.map(goal => ({ goalKey: goal.goalKey, value: null, reason: null, comment: "" })) };
      case "METRICS": return { items: (section.config.metrics as string[]).map(metric => ({ metric, value: null, reason: null })) };
      case "STRENGTHS": case "IMPROVEMENTS": return { items: [] };
      case "ACHIEVEMENTS": return { works: [], certifications: [], contests: [], extra: [] };
      default: return {};
    }
  };
  const create = (phase: Phase) => {
    const template = demoTemplates[phase];
    return decorate(phase, {
      id: 950 + Object.keys(state.reports).length, enrollmentId: 51, semesterId: 101, phase, status: "DRAFT", version: 0, authorName: "Young", reviewedAt: null, published: false, publishedAt: null,
      contentSchema: 2, content: null, submittedAt: null, reviewComment: state.reviewComment[phase] ?? null, reviewRequired: !!state.reviewRequired[phase],
      document: { templateId: template.id, templateVersionId: template.versionId, templateName: template.name, templateRevision: 2, templateSchema: { schemaVersion: 1, sections: template.sections }, goalPlanRevision: 1, goalPlanIntro: intro, goals: demoGoals, period: options.withoutPeriod?.includes(phase) ? null : { from: "2026-08-01", through: "2026-10-16" }, metrics: options.withoutPeriod?.includes(phase) ? null : metrics("2026-08-01", "2026-10-16"), blocks: template.sections.map(section => ({ key: section.key, type: section.type, hidden: false, value: initialValue(section) })) },
    });
  };
  if (options.existing) for (const [phase, kind] of Object.entries(options.existing)) if (kind === "legacy") state.reports[phase as Phase] = { id: 940, enrollmentId: 51, semesterId: 101, phase, status: "DRAFT", version: 1, authorName: "Young", reviewedAt: null, published: false, publishedAt: null, contentSchema: 1, document: null, content: { sections: { learning: "기존 형식 학습", growth: "기존 형식 성장", nextGoal: "기존 형식 방향" }, attendanceReference: null, approvedWorkIds: [] } };

  const invalid = (code: string, message: string) => ({ status: 422, json: { status: 422, code, message, fieldErrors: {}, timestamp: "2026-12-05T00:00:00Z" } });
  const validate = (phase: Phase, blocks: Block[]) => {
    for (const [i, block] of blocks.entries()) {
      const items = (block.value.items ?? []) as Record<string, unknown>[];
      for (const [j, item] of items.entries()) if (block.type === "IMPROVEMENTS" && !String(item.remedy ?? "").trim()) return invalid("PORTAL_REPORT_INVALID_CONTENT", `blocks[${i}].value.items[${j}].remedy: 보완 방법을 입력해 주세요.`);
      if (demoTemplates[phase].sections[i].type === "TEXT" && String(block.value.text ?? "").includes("금지어")) return invalid("PORTAL_REPORT_INVALID_CONTENT", `blocks[${i}].value.text: 보호자에게 보낼 수 없는 표현이 있어요.`);
    }
    return null;
  };
  const incomplete = (phase: Phase, report: Record<string, unknown>) => {
    const blocks = (report.document as { blocks: Block[] }).blocks;
    for (const [i, section] of demoTemplates[phase].sections.entries()) {
      if (!section.required) continue;
      const value = blocks[i].value;
      if (["TEXT", "CLASS_INTRO"].includes(section.type) && !String(value.text ?? "").trim()) return invalid("PORTAL_REPORT_INCOMPLETE", `blocks[${i}].value.text: 필수 섹션을 채운 뒤 공개해 주세요.`);
      if (["GOAL_SCORES", "METRICS"].includes(section.type)) { const at = (value.items as Record<string, unknown>[]).findIndex(item => item.value === null); if (at >= 0) return invalid("PORTAL_REPORT_INCOMPLETE", `blocks[${i}].value.items[${at}].value: 필수 섹션을 채운 뒤 공개해 주세요.`); }
      if (["STRENGTHS", "IMPROVEMENTS"].includes(section.type) && !(value.items as unknown[]).length) return invalid("PORTAL_REPORT_INCOMPLETE", `blocks[${i}].value.items: 필수 섹션을 채운 뒤 공개해 주세요.`);
    }
    return null;
  };

  const handle = async (route: Route) => {
    const req = route.request(), path = new URL(req.url()).pathname, method = req.method();
    const body = method === "GET" ? null : (req.postDataJSON() as Record<string, unknown> | null);
    calls.push({ method, path, body });
    const match = /\/phases\/(BEGINNING|MIDDLE|ENDING)(\/.*)?$/.exec(path);
    if (!match) return route.fulfill({ status: 404, json: {} });
    const phase = match[1] as Phase, suffix = match[2] ?? "";
    const report = state.reports[phase];
    if (method === "GET" && !suffix) return report ? route.fulfill({ json: report }) : route.fulfill({ status: 404, json: { code: "PORTAL_REPORT_NOT_FOUND", message: "없음" } });
    if (state.nextFailure) { const failure = state.nextFailure; state.nextFailure = null; return route.fulfill({ status: failure.status, json: failure.body }); }
    if (suffix === "/draft") {
      if (options.missingTemplate?.includes(phase)) return route.fulfill(invalid("PORTAL_REPORT_TEMPLATE_REQUIRED", "적용할 양식이 없습니다."));
      state.reports[phase] = report ?? create(phase);
      return route.fulfill({ json: state.reports[phase] });
    }
    if (!report && method === "PUT" && !suffix) {
      state.reports[phase] = { id: 945, enrollmentId: 51, semesterId: 101, phase, status: "DRAFT", version: 1, authorName: "Young", reviewedAt: null, published: false, publishedAt: null, contentSchema: 1, document: null, content: { sections: body!.sections, attendanceReference: body!.attendanceReference ?? null, approvedWorkIds: body!.approvedWorkIds ?? [] } };
      return route.fulfill({ json: state.reports[phase] });
    }
    if (!report) return route.fulfill({ status: 404, json: {} });
    if (method === "PUT" && !suffix) { // schema 1 sections
      if (report.contentSchema === 2 || body?.version !== report.version) return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_VERSION_CONFLICT", message: "version" } });
      report.content = { sections: body!.sections, attendanceReference: body!.attendanceReference ?? null, approvedWorkIds: body!.approvedWorkIds ?? [] };
      report.version = (report.version as number) + 1; report.status = "DRAFT";
      return route.fulfill({ json: report });
    }
    if ((body?.version ?? body?.expectedVersion) !== report.version) return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_VERSION_CONFLICT", message: "version" } });
    const document = report.document as Record<string, unknown>;
    if (suffix === "/content") {
      const incoming = (body!.blocks as Block[]);
      const error = validate(phase, incoming.map((block, i) => ({ ...block, type: demoTemplates[phase].sections[i].type })));
      if (error) return route.fulfill(error);
      document.blocks = incoming.map((block, i) => ({ key: block.key, type: demoTemplates[phase].sections[i].type, hidden: block.hidden, value: block.value }));
      report.version = (report.version as number) + 1; report.status = "DRAFT"; report.reviewedAt = null;
      return route.fulfill({ json: decorate(phase, report) });
    }
    if (suffix === "/metrics/refresh") {
      document.period = { from: body!.from, through: body!.through };
      document.metrics = { ...metrics(body!.from as string, body!.through as string), computedAt: "2026-10-17T02:30:00Z" };
      report.version = (report.version as number) + 1; report.status = "DRAFT";
      return route.fulfill({ json: decorate(phase, report) });
    }
    if (suffix === "/publish") {
      if (report.status === "CHANGES_REQUESTED") return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_INVALID_STATUS", message: "status" } });
      const error = report.contentSchema === 2 ? incomplete(phase, report) : null;
      if (error) return route.fulfill(error);
      report.version = (report.version as number) + 1; report.status = "PUBLISHED"; report.published = true; report.publishedAt = "2026-12-05T00:00:00Z";
      return route.fulfill({ json: { kind: "REPORT", schemaVersion: report.contentSchema === 2 ? 2 : undefined } });
    }
    return route.fulfill({ status: 404, json: {} });
  };
  await page.route("**/api/v1/portfolio/students/*/works?*", route => route.fulfill({ json: { items: [], total: 0, page: 0, size: 20 } }));
  await page.route("**/api/v1/portal-reports/**", handle);
  return { state, calls, createdElsewhere: (phase: Phase) => { state.reports[phase] = create(phase); }, rejected: (phase: Phase, comment: string) => { const report = state.reports[phase]; if (report) { report.status = "CHANGES_REQUESTED"; report.reviewComment = comment; } } };
}
