import type { Page } from "@playwright/test";
import { invalidSchemaPath, storedSchema } from "./report-template-schema-rules";

/**
 * In-memory report template API (backend REPORT_TEMPLATE_API.md). Synthetic data only.
 * Like the server it validates schemas (400 with the first invalid path), checks versions and ARCHIVED templates
 * (409), rejects duplicate binding scopes (400), unknown courses or templates (404) and unpublished, other-phase or
 * archived templates (422). Stored schemas come back trimmed and with keys in jsonb order.
 */
type Section = { key: string; type: string; label: string; help?: string; required: boolean; parentVisible: boolean; config: Record<string, unknown> };
type Revision = { id: number; revision: number; status: "DRAFT" | "PUBLISHED" | "RETIRED"; schema: { schemaVersion: 1; sections: Section[] }; createdBy: number | null; createdAt: string; publishedBy: number | null; publishedAt: string | null };
type Template = { id: number; phase: "BEGINNING" | "MIDDLE" | "ENDING"; name: string; status: "ACTIVE" | "ARCHIVED"; version: number; versions: Revision[] };
type Binding = { phase: string; courseId: number | null; templateId: number };

export type ReportTemplateMockOptions = {
  role?: "ADMIN" | "INSTRUCTOR";
  empty?: boolean;
  conflictOnSaveOnce?: boolean;
  invalidLabelOnSaveOnce?: boolean;
  bindingsConflictOnce?: boolean;
  /** Another admin archives the template right before this admin's next draft save. */
  archiveBeforeSaveOnce?: boolean;
  /** This course disappears right before the next bindings save. */
  removeCourseBeforeBindingsSave?: number;
};

const text = (key: string, label: string, extra: Partial<Section> = {}): Section => ({ key, type: "TEXT", label, required: true, parentVisible: true, config: { maxLength: 1000 }, ...extra });

export function createReportTemplateSeed(): Template[] {
  return [
    {
      id: 101, phase: "ENDING", name: "마무리 기본(이전 형식)", status: "ACTIVE", version: 0,
      versions: [{ id: 1001, revision: 1, status: "PUBLISHED", createdBy: null, createdAt: "2026-12-01T00:00:00Z", publishedBy: null, publishedAt: "2026-12-01T00:00:00Z",
        schema: { schemaVersion: 1, sections: [text("learning", "이번 시기 학습"), text("growth", "성장 및 잘하는 점"), text("nextGoal", "다음 목표와 방향")] } }],
    },
    {
      id: 102, phase: "MIDDLE", name: "중간 리포트 시안", status: "ACTIVE", version: 3,
      versions: [
        { id: 1022, revision: 2, status: "DRAFT", createdBy: 1, createdAt: "2026-12-20T05:00:00Z", publishedBy: null, publishedAt: null,
          schema: { schemaVersion: 1, sections: [
            { key: "attendance", type: "ATTENDANCE", label: "출결", required: false, parentVisible: true, config: {} },
            { key: "goalScores", type: "GOAL_SCORES", label: "목표 평가", help: "목표마다 단계를 고르고 근거를 남겨 주세요.", required: true, parentVisible: true, config: { scale: "RUBRIC", passLevel: 3, showAuto: true } },
            { key: "strengths", type: "STRENGTHS", label: "잘한 점", required: true, parentVisible: true, config: { min: 1, max: 3 } },
            { key: "internalNote", type: "INTERNAL_NOTE", label: "내부 메모", required: false, parentVisible: false, config: {} },
          ] } },
        { id: 1021, revision: 1, status: "PUBLISHED", createdBy: 1, createdAt: "2026-12-10T05:00:00Z", publishedBy: 1, publishedAt: "2026-12-11T01:00:00Z",
          schema: { schemaVersion: 1, sections: [{ key: "attendance", type: "ATTENDANCE", label: "출결", required: false, parentVisible: true, config: {} }, text("summary", "총평")] } },
      ],
    },
  ];
}

const seedCourses = [
  { id: 71, code: "PY-C1", name: "Python C1", category: "PYTHON", target: "초등 고학년", description: "기본 문법", durationMinutes: 120, status: "ACTIVE", version: 3 },
  { id: 72, code: "SC-B1", name: "스크래치 기초", category: "BLOCK_CODING", target: "초등 저학년", description: "블록 코딩", durationMinutes: 90, status: "ACTIVE", version: 1 },
  { id: 73, code: "OLD-1", name: "보관한 과정", category: "PYTHON", target: "중등", description: "", durationMinutes: 90, status: "INACTIVE", version: 2 },
];

const invalidSchema = (path: string) => apiError(400, "PORTAL_REPORT_INVALID_SCHEMA", { [path]: "유효하지 않은 값입니다." });
const apiError = (status: number, code: string, fieldErrors: Record<string, string> = {}) => ({ timestamp: "2026-12-24T00:00:00Z", status, code, message: "요청을 확인해 주세요.", fieldErrors });

export async function installReportTemplateApi(page: Page, options: ReportTemplateMockOptions = {}) {
  const templates = options.empty ? [] : createReportTemplateSeed().map((template) => ({
    ...template, versions: template.versions.map((version) => ({ ...version, schema: storedSchema(version.schema) })),
  }));
  let courses = [...seedCourses];
  let archiveBeforeSave = options.archiveBeforeSaveOnce ?? false;
  let bindings: Binding[] = options.empty ? [] : [{ phase: "ENDING", courseId: null, templateId: 101 }];
  let bindingVersion = 0;
  let nextId = 200;
  let conflictOnSave = options.conflictOnSaveOnce ?? false;
  let invalidLabel = options.invalidLabelOnSaveOnce ?? false;
  let bindingsConflict = options.bindingsConflictOnce ?? false;
  const requests: { method: string; path: string; body: unknown }[] = [];
  const role = options.role ?? "ADMIN";

  const summary = (template: Template) => ({
    id: template.id, phase: template.phase, name: template.name, status: template.status, version: template.version,
    publishedRevision: template.versions.find((version) => version.status === "PUBLISHED")?.revision ?? null,
    draftRevision: template.versions.find((version) => version.status === "DRAFT")?.revision ?? null,
  });
  const detail = (template: Template) => ({ template: summary(template), versions: [...template.versions].sort((a, b) => b.revision - a.revision) });
  const writeDraft = (template: Template, schema: Revision["schema"]) => {
    const draft = template.versions.find((version) => version.status === "DRAFT");
    const stored = storedSchema(schema);
    if (draft) draft.schema = stored;
    else template.versions.push({ id: nextId++, revision: Math.max(0, ...template.versions.map((version) => version.revision)) + 1, status: "DRAFT", schema: stored, createdBy: 1, createdAt: "2026-12-24T03:00:00Z", publishedBy: null, publishedAt: null });
  };
  /** Another admin saves the draft first: version moves on and one label changes. */
  const otherAdminSaves = (template: Template) => {
    const draft = template.versions.find((version) => version.status === "DRAFT");
    if (draft) draft.schema = { ...draft.schema, sections: draft.schema.sections.map((section, index) => index === 0 ? { ...section, label: "다른 관리자가 고친 라벨" } : section) };
    template.version += 1;
  };

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v1/, "");
    const method = request.method();
    const body = method === "GET" ? null : request.postDataJSON();
    if (path.startsWith("/report-templates")) requests.push({ method, path, body });
    if (path === "/auth/login") return route.fulfill({ json: { accessToken: "access", refreshToken: "refresh", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: false } });
    if (path === "/auth/refresh") return route.fulfill({ json: { accessToken: "access-2", refreshToken: "refresh-2", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: false } });
    if (path === "/auth/logout") return route.fulfill({ status: 204, body: "" });
    if (path === "/accounts/me") return route.fulfill({ json: { id: role === "ADMIN" ? 1 : 2, campusId: 1, loginId: role === "ADMIN" ? "admin" : "young", displayName: role === "ADMIN" ? "캠퍼스 관리자" : "Young", role, status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false } });
    if (path === "/dashboard") return route.fulfill({ json: role === "ADMIN"
      ? { role: "ADMIN", date: "2026-12-24", classCount: 0, rosterCount: 0, checkedAttendanceCount: 0, lateCount: 0, absentCount: 0, notArrivedCount: 0, pendingMakeupCount: 0, unconfirmedOperationCount: 0 }
      : { role: "INSTRUCTOR", date: "2026-12-24", weekStart: "2026-12-21", weekEnd: "2026-12-27", feedbackTodoCount: 0, classes: [] } });
    if (path === "/notifications") return route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, unreadCount: 0 } });
    if (path === "/announcements") return route.fulfill({ json: [] });
    if (path === "/campus/settings") return route.fulfill({ json: { settingId: 11, temporaryPasswordPrefix: "", temporaryPasswordDigitCount: 6, name: "예시 학원", timezone: "Asia/Seoul", semesterDefaults: { defaultWeeks: 11, configured: true, suggestedDefaultWeeks: 11 }, sms: { senderNumberMasked: null, senderConfigured: false, providerConfigured: false, ready: false }, notifications: { absence: { enabled: false, timing: "DISABLED" }, makeup: { enabled: false, timing: "DISABLED" }, feedback: { enabled: false, timing: "DISABLED" } }, version: 1, lastChange: null } });
    if (path === "/campus/settings/audits") return route.fulfill({ json: [] });
    if (path === "/academic/courses" && method === "GET") return route.fulfill({ json: courses });

    if (role !== "ADMIN" && path.startsWith("/report-templates")) return route.fulfill({ status: 403, json: apiError(403, "PORTAL_REPORT_FORBIDDEN") });
    if (path === "/report-templates" && method === "GET") return route.fulfill({ json: templates.map(summary) });
    if (path === "/report-templates" && method === "POST") {
      const input = body as { phase: Template["phase"]; name: string; schema: Revision["schema"] };
      const name = typeof input.name === "string" ? input.name.trim() : "";
      if (!name || name.length > 100) return route.fulfill({ status: 400, json: apiError(400, "VALIDATION_ERROR", { name: "이름을 확인해 주세요." }) });
      const invalid = invalidSchemaPath(input.schema);
      if (invalid) return route.fulfill({ status: 400, json: invalidSchema(invalid) });
      const template: Template = { id: nextId++, phase: input.phase, name, status: "ACTIVE", version: 0, versions: [] };
      writeDraft(template, input.schema);
      templates.push(template);
      return route.fulfill({ json: detail(template) });
    }
    if (path === "/report-templates/bindings") {
      if (method === "GET") return route.fulfill({ json: { version: bindingVersion, bindings } });
      const input = body as { version: number; bindings: Binding[] };
      if (bindingsConflict) { bindingsConflict = false; bindingVersion += 1; return route.fulfill({ status: 409, json: apiError(409, "PORTAL_REPORT_VERSION_CONFLICT") }); }
      if (options.removeCourseBeforeBindingsSave) courses = courses.filter((course) => course.id !== options.removeCourseBeforeBindingsSave);
      if (input.version !== bindingVersion) return route.fulfill({ status: 409, json: apiError(409, "PORTAL_REPORT_VERSION_CONFLICT") });
      const scopes = new Set<string>();
      for (const binding of input.bindings) {
        const scope = `${binding.phase}:${binding.courseId ?? "campus"}`;
        if (scopes.has(scope)) return route.fulfill({ status: 400, json: apiError(400, "PORTAL_REPORT_DUPLICATE_SCOPE") });
        scopes.add(scope);
        if (binding.courseId !== null && !courses.some((course) => course.id === binding.courseId)) return route.fulfill({ status: 404, json: apiError(404, "PORTAL_REPORT_NOT_FOUND") });
        const target = templates.find((item) => item.id === binding.templateId);
        if (!target) return route.fulfill({ status: 404, json: apiError(404, "PORTAL_REPORT_NOT_FOUND") });
        const usable = target.phase === binding.phase && target.status === "ACTIVE" && target.versions.some((version) => version.status === "PUBLISHED");
        if (!usable) return route.fulfill({ status: 422, json: apiError(422, "PORTAL_REPORT_INVALID_TEMPLATE") });
      }
      bindingVersion += 1;
      bindings = input.bindings;
      return route.fulfill({ json: { version: bindingVersion, bindings } });
    }
    const match = /^\/report-templates\/(\d+)(\/draft|\/publish)?$/.exec(path);
    const template = match ? templates.find((item) => item.id === Number(match[1])) : undefined;
    if (match && !template) return route.fulfill({ status: 404, json: apiError(404, "PORTAL_REPORT_NOT_FOUND") });
    if (template && !match![2] && method === "GET") return route.fulfill({ json: detail(template) });
    if (template && match![2] === "/draft" && method === "PUT") {
      const input = body as { version: number; schema: Revision["schema"] };
      if (conflictOnSave) { conflictOnSave = false; otherAdminSaves(template); return route.fulfill({ status: 409, json: apiError(409, "PORTAL_REPORT_VERSION_CONFLICT") }); }
      if (invalidLabel) { invalidLabel = false; return route.fulfill({ status: 400, json: invalidSchema("schema.sections[1].label") }); }
      const invalid = invalidSchemaPath(input.schema);
      if (invalid) return route.fulfill({ status: 400, json: invalidSchema(invalid) });
      if (archiveBeforeSave) { archiveBeforeSave = false; template.status = "ARCHIVED"; template.version += 1; }
      if (input.version !== template.version || template.status === "ARCHIVED") return route.fulfill({ status: 409, json: apiError(409, "PORTAL_REPORT_VERSION_CONFLICT") });
      template.version += 1;
      writeDraft(template, input.schema);
      return route.fulfill({ json: detail(template) });
    }
    if (template && match![2] === "/publish" && method === "POST") {
      const input = body as { revision: number; expectedVersion: number };
      const draft = template.versions.find((version) => version.status === "DRAFT" && version.revision === input.revision);
      if (input.expectedVersion !== template.version || template.status === "ARCHIVED" || !draft) return route.fulfill({ status: 409, json: apiError(409, "PORTAL_REPORT_VERSION_CONFLICT") });
      template.version += 1;
      for (const version of template.versions) if (version.status === "PUBLISHED") version.status = "RETIRED";
      draft.status = "PUBLISHED"; draft.publishedBy = 1; draft.publishedAt = "2026-12-24T04:00:00Z";
      return route.fulfill({ json: detail(template) });
    }
    return route.fulfill({ status: 404, json: {} });
  });

  return {
    requests,
    templates: () => templates,
    bindings: () => ({ version: bindingVersion, bindings }),
  };
}

export async function loginAs(page: Page, loginId = "admin") {
  await page.getByLabel("아이디", { exact: true }).fill(loginId);
  await page.getByLabel("비밀번호", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
}
