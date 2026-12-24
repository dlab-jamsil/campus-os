import type { Page } from "@playwright/test";

type Row = { enrollmentId: number; studentId: number; studentName: string; classId: number; className: string; courseName: string; reportId: number | null; status: string; published: boolean; notified: boolean; linkMessageStatus: string | null; linkMessagedAt: string | null };
const row = (enrollmentId: number, studentName: string, classId: number, extra: Partial<Row>): Row => ({
  enrollmentId, studentId: enrollmentId - 47, studentName, classId, className: classId === 3 ? "토요 파이썬 10:00" : "평일 스크래치 기초반 오후 4시", courseName: classId === 3 ? "Python C1" : "Scratch 기초",
  reportId: 900 + enrollmentId, status: "PUBLISHED", published: true, notified: false, linkMessageStatus: null, linkMessagedAt: null, ...extra,
});

/** 리포트 안내(#542) 모의 API. 작성 현황·반 전체 보내기·유형별 학생 보내기만 다루며 실제 발송은 하지 않는다. */
export async function installReportNoticeMock(page: Page, options: { batchNetworkFailureOnce?: boolean; batchLostAfterProcessingOnce?: boolean | "FAILED" | "UNKNOWN"; resentFailure?: boolean; total?: number; singleRejectCode?: string; batchStatus?: number; templates?: unknown[] } = {}) {
  const rows: Row[] = [
    row(51, "샘플학생01", 3, {}),
    row(52, "샘플학생02", 3, { notified: true, linkMessageStatus: "SENT", linkMessagedAt: "2026-12-20T01:10:00Z" }),
    row(53, "샘플학생03", 3, { status: "DRAFT", published: false }),
    row(54, "샘플학생04", 3, { linkMessageStatus: "FAILED", linkMessagedAt: "2026-12-19T02:00:00Z" }),
    row(57, "샘플학생07", 3, {}),
    row(55, "샘플학생05", 4, { status: "NOT_STARTED", published: false, reportId: null }),
    row(56, "샘플학생06", 4, {}),
  ];
  // 첫 안내는 성공했지만 같은 공개본으로 다시 보낸 안내가 실패한 수강. 서버는 notified=true와 최신 FAILED를 함께 준다.
  if (options.resentFailure) Object.assign(rows[1], { notified: true, linkMessageStatus: "FAILED", linkMessagedAt: "2026-12-21T01:10:00Z" });
  const calls: { method: string; path: string; query: string; body: Record<string, unknown> | null }[] = [];
  let failNetwork = options.batchNetworkFailureOnce ?? false;
  let loseResponse = options.batchLostAfterProcessingOnce ?? false;
  // 같은 멱등 키로 다시 오면 서버처럼 처음 처리한 결과를 돌려주되, 접수 항목의 안내 상태는 그 사이 바뀐 현재 값으로 싣는다.
  const processed = new Map<string, { item: Row; result: Record<string, unknown> }[]>();
  const linkMessage = (item: Row) => ({ id: 700 + item.enrollmentId, status: item.linkMessageStatus, failureReason: item.linkMessageStatus === "FAILED" ? "통신사에서 수신을 거부했어요." : null });
  await page.route("**/api/v1/portal-reports**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    const body = request.method() === "GET" ? null : request.postDataJSON();
    calls.push({ method: request.method(), path, query: url.search, body });
    if (path.endsWith("/portal-reports") && request.method() === "GET") {
      const counts = { notStarted: 0, draft: 0, submitted: 0, changesRequested: 0, reviewed: 0, published: 0 };
      return route.fulfill({ json: { items: url.searchParams.get("semesterId") === "101" && (url.searchParams.get("page") ?? "0") === "0" ? rows : [], counts, total: options.total ?? rows.length, page: Number(url.searchParams.get("page") ?? 0), size: 100 } });
    }
    if (path.endsWith("/link-messages/batch")) {
      if (failNetwork) { failNetwork = false; return route.abort("internetdisconnected"); }
      if (options.batchStatus) return route.fulfill({ status: options.batchStatus, json: { code: options.batchStatus === 422 ? "PORTAL_REPORT_BATCH_TOO_LARGE" : "PORTAL_REPORT_NOT_FOUND", message: "rejected" } });
      const key = String(body.idempotencyKey);
      const previous = processed.get(key);
      if (previous) {
        const items = previous.map(({ item, result }) => result.result === "QUEUED" ? { ...result, linkMessage: linkMessage(item) } : result);
        const count = (result: string) => items.filter(item => item.result === result).length;
        return route.fulfill({ json: { queued: count("QUEUED"), alreadyNotified: count("ALREADY_NOTIFIED"), notPublished: count("NOT_PUBLISHED"), failed: count("FAILED"), items } });
      }
      const entries = rows.filter(item => item.classId === body.classId).map(item => ({ item, result: ((): Record<string, unknown> => {
        if (!item.published) return { enrollmentId: item.enrollmentId, studentId: item.studentId, studentName: item.studentName, reportId: item.reportId, result: "NOT_PUBLISHED", errorCode: null, errorMessage: null, linkMessage: null };
        if (item.notified) return { enrollmentId: item.enrollmentId, studentId: item.studentId, studentName: item.studentName, reportId: item.reportId, result: "ALREADY_NOTIFIED", errorCode: null, errorMessage: null, linkMessage: null };
        if (item.enrollmentId === 54) return { enrollmentId: 54, studentId: item.studentId, studentName: item.studentName, reportId: item.reportId, result: "FAILED", errorCode: "PORTAL_REPORT_RECIPIENT_NOT_FOUND", errorMessage: "보호자 연락처가 없습니다.", linkMessage: null };
        if (item.enrollmentId === 57) return { enrollmentId: 57, studentId: item.studentId, studentName: item.studentName, reportId: item.reportId, result: "FAILED", errorCode: "PORTAL_REPORT_SEND_FAILED", errorMessage: "안내를 보내지 못했습니다. 잠시 후 이 학생만 다시 보내 주세요.", linkMessage: null };
        Object.assign(item, { notified: true, linkMessageStatus: "PENDING", linkMessagedAt: "2026-12-25T00:30:00Z" });
        return { enrollmentId: item.enrollmentId, studentId: item.studentId, studentName: item.studentName, reportId: item.reportId, result: "QUEUED", errorCode: null, errorMessage: null, linkMessage: linkMessage(item) };
      })() }));
      processed.set(key, entries);
      if (loseResponse) {
        // 서버는 처리했지만 응답이 오는 길에 끊긴 상황. 그 사이 샘플학생01 안내는 발송 실패(기본)나 결과 불명으로 끝난다.
        const status = loseResponse === "UNKNOWN" ? "UNKNOWN" : "FAILED";
        loseResponse = false;
        const first = rows.find(item => item.enrollmentId === 51);
        if (first) Object.assign(first, { notified: status === "UNKNOWN", linkMessageStatus: status });
        return route.abort("internetdisconnected");
      }
      const items = entries.map(entry => entry.result);
      const count = (result: string) => items.filter(item => item.result === result).length;
      return route.fulfill({ json: { queued: count("QUEUED"), alreadyNotified: count("ALREADY_NOTIFIED"), notPublished: count("NOT_PUBLISHED"), failed: count("FAILED"), items } });
    }
    if (/\/phases\/(BEGINNING|MIDDLE|ENDING)\/link-messages\/recipients$/.test(path)) {
      return route.fulfill({ json: [{ guardianRelationId: 31, guardianName: "김보호", guardianRelationship: "어머니", phoneLast4: "5678", primary: true, receivable: true, existingLinkUsable: true }] });
    }
    if (/\/phases\/(BEGINNING|MIDDLE|ENDING)\/link-messages$/.test(path)) {
      if (request.method() === "GET") return route.fulfill({ json: [] });
      if (options.singleRejectCode) return route.fulfill({ status: 422, json: { code: options.singleRejectCode, message: "rejected" } });
      const enrollmentId = Number(/enrollments\/(\d+)/.exec(path)?.[1]);
      const target = rows.find(item => item.enrollmentId === enrollmentId);
      if (target) Object.assign(target, { notified: true, linkMessageStatus: "PENDING", linkMessagedAt: "2026-12-25T00:40:00Z" });
      return route.fulfill({ status: 202, json: { id: 77, reportId: target?.reportId, idempotencyKey: body.idempotencyKey, guardianRelationId: 31, guardianName: "김보호", guardianRelationship: "어머니", phoneLast4: "5678", linkAction: "EXISTING_LINK", revokedOtherGuardianLink: false, linkExpiresAt: null, deliveryId: 88, status: "PENDING", failureReason: null, attemptCount: 0, retryable: false, sentAt: null, providerReferenceKey: null, content: "[캠퍼스] 김보호님, 샘플학생01 학생의 2026 가을학기 학습 리포트가 공개되었습니다.\n기존에 받으신 링크로 확인해 주세요.", senderName: "관리자", channel: "SMS", createdAt: "2026-12-25T00:40:00Z" } });
    }
    return route.fulfill({ status: 404, json: { code: "PORTAL_REPORT_NOT_FOUND", message: "not found" } });
  });
  await page.route("**/api/v1/messages/templates**", route => route.fulfill({ json: options.templates ?? [] }));
  return { calls, rows };
}
