import type { Page, Route } from "@playwright/test";
import { installReportBlockMock } from "./report-block-fixture";

/**
 * Review flow, writing status and per-type review policy (BE #533) on top of the template report mock, demo data only.
 * Enrollment 51 is the editable report from installReportBlockMock; the others are list-only rows.
 */
type Phase = "BEGINNING" | "MIDDLE" | "ENDING";
type Row = { enrollmentId: number; studentName: string; classId: number; status: string; submittedAt?: string | null };
const classNames: Record<number, [string, string]> = { 3: ["토요 파이썬 10:00", "Python C1"], 4: ["평일 스크래치 기초반 오후 4시", "Scratch 기초"] };
const countKeys: Record<string, string> = { NOT_STARTED: "notStarted", DRAFT: "draft", SUBMITTED: "submitted", CHANGES_REQUESTED: "changesRequested", REVIEWED: "reviewed", PUBLISHED: "published" };

type Options = {
  reviewRequired?: Phase[];
  batchFailure?: string;
  /** The server commits the batch but the answer never arrives, or arrives unreadable with 200. */
  batchAnswer?: "lost" | "corrupt";
  /** Every writing status read after the batch request fails. */
  progressFailsAfterBatch?: boolean;
  policyConflictOnce?: boolean;
  /** GET review-policy fails this many times after a save conflict. */
  policyReloadFailures?: number;
  existing?: Partial<Record<Phase, "legacy">>;
};

export async function installReportReviewMock(page: Page, options: Options = {}) {
  const block = await installReportBlockMock(page, { existing: options.existing });
  // holdReview() parks the next submit/review answer until the returned release() runs.
  let gate: Promise<void> | null = null;
  const holdReview = () => { let release!: () => void; gate = new Promise<void>(resolve => { release = resolve; }); return () => release(); };
  let policyFailures = 0, batchRequested = false;
  const rows: Row[] = [
    { enrollmentId: 51, studentName: "샘플학생01", classId: 3, status: "NOT_STARTED" },
    { enrollmentId: 52, studentName: "담당학생02", classId: 3, status: "DRAFT" },
    { enrollmentId: 53, studentName: "담당학생03", classId: 3, status: "SUBMITTED", submittedAt: "2026-10-20T01:00:00Z" },
    { enrollmentId: 54, studentName: "담당학생04", classId: 3, status: "CHANGES_REQUESTED" },
    { enrollmentId: 57, studentName: "담당학생07", classId: 3, status: "NOT_STARTED" },
    { enrollmentId: 55, studentName: "담당학생05", classId: 4, status: "NOT_STARTED" },
    { enrollmentId: 56, studentName: "담당학생06", classId: 4, status: "PUBLISHED" },
  ];
  const policy = { version: 0, phases: (["BEGINNING", "MIDDLE", "ENDING"] as Phase[]).map(phase => ({ phase, reviewRequired: !!options.reviewRequired?.includes(phase) })), updatedByName: null as string | null, updatedAt: null as string | null };
  const events: Partial<Record<Phase, Record<string, unknown>[]>> = {};
  const calls: { method: string; path: string; query: string; body: Record<string, unknown> | null }[] = [];
  let policyConflict = options.policyConflictOnce ?? false;
  const statusOf = (row: Row, phase: Phase) => row.enrollmentId === 51 ? String(block.state.reports[phase]?.status ?? "NOT_STARTED") : row.status;
  const created = () => ({ id: 1, action: "CREATED", actorName: "Young", reportVersion: 0, fromStatus: null, toStatus: "DRAFT", comment: null, createdAt: "2026-10-16T01:00:00Z" });
  const record = (phase: Phase, action: string, from: unknown, to: unknown, version: unknown, actorName: string, comment: string | null = null) => {
    (events[phase] ??= [created()]).push({ id: (events[phase]!.length + 1) * 10, action, actorName, reportVersion: version, fromStatus: from, toStatus: to, comment, createdAt: `2026-10-2${events[phase]!.length}T0${events[phase]!.length}:00:00Z` });
  };
  const track = (route: Route) => {
    const request = route.request(), url = new URL(request.url());
    const body = request.method() === "GET" ? null : request.postDataJSON() as Record<string, unknown>;
    calls.push({ method: request.method(), path: url.pathname, query: url.search, body });
    return { request, url, body };
  };

  await page.route(/\/api\/v1\/portal-reports\?/, route => {
    const { url } = track(route);
    if (batchRequested && options.progressFailsAfterBatch) return route.fulfill({ status: 503, json: { code: "UNAVAILABLE", message: "잠시 뒤" } });
    const phase = url.searchParams.get("phase") as Phase, classId = url.searchParams.get("classId");
    const scoped = url.searchParams.get("semesterId") === "101" ? rows.filter(row => !classId || String(row.classId) === classId) : [];
    const counts = Object.fromEntries(Object.values(countKeys).map(key => [key, 0]));
    const items = scoped.map(row => {
      const status = statusOf(row, phase);
      counts[countKeys[status]] += 1;
      const [className, courseName] = classNames[row.classId];
      return { enrollmentId: row.enrollmentId, studentId: row.enrollmentId - 47, studentName: row.studentName, classId: row.classId, className, courseName, dueDate: "2026-10-31", reportId: status === "NOT_STARTED" ? null : 900 + row.enrollmentId, status, version: status === "NOT_STARTED" ? null : 1, contentSchema: 2, authorName: status === "NOT_STARTED" ? null : "Young", submittedAt: row.submittedAt ?? null, reviewedAt: null, published: status === "PUBLISHED", updatedAt: "2026-10-20T01:00:00Z", notified: false, linkMessageStatus: null, linkMessagedAt: null };
    });
    return route.fulfill({ json: { items, counts, total: items.length, page: 0, size: 100 } });
  });
  await page.route("**/api/v1/portal-reports/batch-drafts", route => {
    const { body } = track(route);
    if (options.batchFailure) return route.fulfill({ status: 422, json: { code: options.batchFailure, message: "rejected" } });
    const phase = body!.phase as Phase;
    let created = 0, existing = 0;
    for (const row of rows.filter(item => item.classId === body!.classId)) {
      if (statusOf(row, phase) !== "NOT_STARTED") { existing += 1; continue; }
      created += 1;
      if (row.enrollmentId === 51) block.createdElsewhere(phase); else row.status = "DRAFT";
    }
    batchRequested = true;
    if (options.batchAnswer === "lost") return route.abort("failed");
    if (options.batchAnswer === "corrupt") return route.fulfill({ status: 200, contentType: "application/json", body: "{\"created\":" });
    return route.fulfill({ json: { created, existing, items: [] } });
  });
  await page.route("**/api/v1/portal-reports/review-policy", route => {
    const { request, body } = track(route);
    if (request.method() === "GET") {
      if (policyFailures > 0) { policyFailures -= 1; return route.fulfill({ status: 503, json: { code: "UNAVAILABLE", message: "잠시 뒤" } }); }
      return route.fulfill({ json: policy });
    }
    if (policyConflict) { policyConflict = false; Object.assign(policy, { version: policy.version + 1, updatedByName: "다른 관리자", updatedAt: "2026-10-21T02:00:00Z" }); policy.phases[2].reviewRequired = true; }
    if (body!.version !== policy.version) { policyFailures = options.policyReloadFailures ?? 0; return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_VERSION_CONFLICT", message: "version" } }); }
    Object.assign(policy, { version: policy.version + 1, phases: body!.phases, updatedByName: "캠퍼스 관리자", updatedAt: "2026-10-22T03:00:00Z" });
    syncPolicy();
    return route.fulfill({ json: policy });
  });
  const syncPolicy = () => { for (const item of policy.phases) { block.state.reviewRequired[item.phase] = item.reviewRequired; const report = block.state.reports[item.phase]; if (report) report.reviewRequired = item.reviewRequired; } };
  syncPolicy();
  await page.route(/\/phases\/(BEGINNING|MIDDLE|ENDING)\/(submit|review|events|publish)$/, async route => {
    const path = new URL(route.request().url()).pathname;
    const match = /\/phases\/(BEGINNING|MIDDLE|ENDING)\/(submit|review|events|publish)$/.exec(path)!;
    const phase = match[1] as Phase, suffix = match[2];
    if (suffix === "publish") {
      const report = block.state.reports[phase];
      if (report?.reviewRequired && report.status !== "REVIEWED" && route.request().postDataJSON()?.expectedVersion === report.version) return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_REVIEW_REQUIRED", message: "review" } });
      if (report && report.status !== "CHANGES_REQUESTED") record(phase, "PUBLISHED", report.status, "PUBLISHED", (report.version as number) + 1, "캠퍼스 관리자");
      return route.fallback();
    }
    const { body } = track(route);
    const report = block.state.reports[phase];
    if (!report) return route.fulfill({ status: 404, json: { code: "PORTAL_REPORT_NOT_FOUND", message: "없음" } });
    if (suffix === "events") return route.fulfill({ json: events[phase] ?? [created()] });
    if (gate) { const waiting = gate; gate = null; await waiting; }
    if (block.state.nextFailure) { const failure = block.state.nextFailure; block.state.nextFailure = null; return route.fulfill({ status: failure.status, json: failure.body }); }
    if (body!.expectedVersion !== report.version) return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_VERSION_CONFLICT", message: "version" } });
    const from = report.status;
    if (suffix === "submit") {
      if (from !== "DRAFT") return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_INVALID_STATUS", message: "status" } });
      Object.assign(report, { status: "SUBMITTED", version: (report.version as number) + 1, submittedAt: "2026-10-23T01:00:00Z" });
      record(phase, "SUBMITTED", from, "SUBMITTED", report.version, "Young");
      return route.fulfill({ json: report });
    }
    if (body!.decision === "REQUEST_CHANGES") {
      if (!String(body!.comment ?? "").trim()) return route.fulfill({ status: 422, json: { code: "PORTAL_REPORT_REVIEW_COMMENT_REQUIRED", message: "comment" } });
      if (from !== "SUBMITTED" && from !== "REVIEWED") return route.fulfill({ status: 409, json: { code: "PORTAL_REPORT_INVALID_STATUS", message: "status" } });
      Object.assign(report, { status: "CHANGES_REQUESTED", version: (report.version as number) + 1, reviewComment: body!.comment, reviewedAt: null });
      record(phase, "CHANGES_REQUESTED", from, "CHANGES_REQUESTED", report.version, "캠퍼스 관리자", String(body!.comment));
      return route.fulfill({ json: report });
    }
    Object.assign(report, { status: "REVIEWED", version: (report.version as number) + 1, reviewedAt: "2026-10-24T01:00:00Z" });
    record(phase, "REVIEWED", from, "REVIEWED", report.version, "캠퍼스 관리자");
    return route.fulfill({ json: report });
  });
  return { block, rows, policy, events, calls, holdReview };
}
