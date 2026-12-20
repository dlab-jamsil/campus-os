import type { Page } from "@playwright/test";

export const lifecycleEnrollment = { enrollmentId: 51, version: 3, classId: 61, className: "토요 파이썬", status: "ENROLLED", effectiveFrom: "2026-08-24", effectiveTo: null as string | null, sourceEnrollmentId: null };
export const lifecyclePeriod = { id: 70, kind: "PAUSE", startDate: "2026-12-05", returnDate: "2026-12-19" as string | null, endDate: null as string | null, holdSeat: true, reason: "가족 여행" as string | null, state: "SCHEDULED", failureCode: null as string | null, version: 1, enrollments: [lifecycleEnrollment] };
export const lifecycleSnapshot = () => ({ studentId: 4, status: "ACTIVE", version: 4, enrollments: [lifecycleEnrollment], periods: [] as typeof lifecyclePeriod[], history: [] as { id: number; periodId: number; action: string; effectiveDate: string; actorAccountId: number | null; failureCode: string | null; occurredAt: string }[] });
export async function installLifecycleMock(page: Page, initial = lifecycleSnapshot(), failure?: "network" | "conflict") {
  let data = structuredClone(initial);
  let fail = failure;
  const requests: { action: string; body: Record<string, unknown> }[] = [];
  await page.route(/\/api\/v1\/students\/4\/(lifecycle|pauses|withdrawals|returns|status-cancellations)$/, async (route) => {
    const action = new URL(route.request().url()).pathname.split("/").at(-1)!;
    if (action === "lifecycle") return route.fulfill({ json: data });
    const body = route.request().postDataJSON(); requests.push({ action, body });
    if (fail) { const cause = fail; fail = undefined; if (cause === "network") return route.abort("failed"); data.version += 1; return route.fulfill({ status: 409, json: { timestamp: "2026-12-02T00:00:00Z", status: 409, code: "STUDENT_STATUS_VERSION_CONFLICT", message: "conflict", fieldErrors: {} } }); }
    data.version += 1;
    if (action === "pauses") data.periods = [{ ...lifecyclePeriod, startDate: body.startDate, returnDate: body.returnDate, holdSeat: body.holdSeat, reason: body.reason }];
    if (action === "withdrawals") {
      const startDate = new Date(Date.parse(body.lastClassDate) + 86400000).toISOString().slice(0, 10);
      const active = startDate <= "2026-12-02";
      if (active) data.status = "WITHDRAWN";
      data.periods = [{ ...lifecyclePeriod, kind: "WITHDRAWAL", state: active ? "ACTIVE" : "SCHEDULED", startDate, returnDate: null, holdSeat: false, reason: body.reason }];
    }
    if (action === "status-cancellations") data.periods = data.periods.map((p) => ({ ...p, state: "CANCELLED", version: p.version + 1 }));
    if (action === "returns") { data.status = "ACTIVE"; data.periods = data.periods.map((p) => ({ ...p, state: "COMPLETED", failureCode: null, endDate: body.returnDate, version: p.version + 1 })); }
    return route.fulfill({ json: data });
  });
  return { requests, getData: () => data };
}
