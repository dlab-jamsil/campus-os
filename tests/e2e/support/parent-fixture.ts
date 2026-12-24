import { expect, type Page } from "@playwright/test";
import { curriculumSeed } from "./curriculum-board-fixture";

// Synthetic records using BE f29cfba ParentProjection and approved Portfolio projection.
export const parentTestKey = "p".repeat(43);
export const parentReport = { id: 1, semesterId: 11, semesterName: "2026 겨울학기", courseId: 71, courseName: "Python C1", phase: "MIDDLE", authorName: "테스트강사", body: "반복문을 직접 설계하고 친구에게 설명했습니다.\n다음 시간에는 조건문을 연결합니다.", kind: "LEGACY_FEEDBACK", sections: null, attendanceSummary: null, approvedWorks: [], publisherName: null, sharedAt: "2026-12-01T03:00:00Z" };
const plan = { semesterId: 11, semesterName: "2026 겨울학기", courseId: 71, courseName: "Python C1", phase: "ENDING", dueDate: "2026-12-20" };
const pageOf = (items: unknown[], page = 0, total = items.length) => ({ items, page, size: 20, total });
export async function installParentMock(page: Page, options: { showMakeupGuidance?: boolean; longName?: boolean; empty?: boolean; unpublished?: boolean; timezone?: string; latestReport?: unknown } = {}) {
  if (!options.showMakeupGuidance) await page.addInitScript(async (token) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const scope = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(`campus-os.parent.makeup-guidance.seen:${scope}`, '["1"]');
  }, parentTestKey);
  const state = { deviceStatus: 401, forgetStatus: 204, resendIpWait: 0, scheduledMakeups: options.empty ? 0 : 1, requestedMakeups: options.empty ? 0 : 1, verifyStatus: 200, summaryStatus: 200, readStatus: 200, logoutStatus: 200, networkFailure: false };
  const calls: { path: string; method: string; headers: Record<string, string>; body: unknown }[] = [];
  await page.route("**/api/v1/**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    calls.push({ path, method: request.method(), headers: request.headers(), body: request.postData() ? request.postDataJSON() : null });
    const reply = (data: unknown, status = 200) => route.fulfill({ status, json: data });
    if (path === "/api/v1/parent/challenges") return state.networkFailure ? route.abort("failed") : reply({ challengeToken: "test-challenge", expiresAt: new Date(Date.now() + 300_000).toISOString() });
    if (path === "/api/v1/parent/link-codes/resend") {
      if (state.resendIpWait) return route.fulfill({ status: 429, headers: { "Retry-After": String(state.resendIpWait) }, json: {} });
      return reply({ status: "REQUEST_ACCEPTED", retryAfterSeconds: 60 }, 202);
    }
    if (path === "/api/v1/parent/link-devices/forget") return route.fulfill({ status: state.forgetStatus });
    if (path === "/api/v1/parent/link-devices/session") return reply({ sessionToken: "device-session", expiresAt: new Date(Date.now() + 1800000).toISOString() }, state.deviceStatus);
    if (path === "/api/v1/parent/link-codes/verify") {
      if (state.verifyStatus === 202) return reply({ status: "RESEND_QUEUED", retryAfterSeconds: 60 }, 202);
      return route.fulfill({ status: state.verifyStatus, headers: request.postDataJSON().remember ? { "X-Parent-Child": "a".repeat(64) } : {},
        json: { sessionToken: "parent-test-session", expiresAt: new Date(Date.now() + 1800000).toISOString() } });
    }
    if (path === "/api/v1/parent/verify") return reply({ sessionToken: "parent-test-session", expiresAt: new Date(Date.now() + 1_800_000).toISOString() }, state.verifyStatus);
    if (path === "/api/v1/parent/logout") return reply({}, state.logoutStatus);
    if (path === "/api/v1/public/campuses/1/curriculum") return reply({ revision: 1, content: curriculumSeed.content, layout: curriculumSeed.layout, linkedContests: [] }, options.unpublished ? 404 : 200);
    if (!path.startsWith("/api/v1/parent/")) return reply({ message: "Unexpected operating API" }, 500);
    if (state.readStatus !== 200) return reply({}, state.readStatus);
    if (path.endsWith("/summary")) return reply({ studentName: options.longName ? "긴이름을가진테스트학생과보호자확인용" : "테스트학생", campusName: "예시 학원", timezone: options.timezone ?? "Asia/Seoul", latestReport: options.empty ? null : options.latestReport ?? parentReport, nextReport: options.empty ? null : plan, attendance: { total: 4, present: 1, late: 1, absent: 1, unconfirmed: 1 }, nextClass: options.empty ? null : { courseName: "Python C1", date: "2026-12-05", startsAt: "13:00:00", endsAt: "14:50:00", room: "변경된 3강의실", instructorName: "테스트강사" }, scheduledMakeups: state.scheduledMakeups, requestedMakeups: state.requestedMakeups }, state.summaryStatus);
    if (path.endsWith("/curriculum")) return reply({ campusId: 1, position: { revision: 2, currentNodeId: options.empty ? null : "pas1", currentStageIndex: null, nextNodeId: options.empty ? null : "pas2", completedNodeIds: ["intro"] } });
    if (options.empty) return reply(pageOf([]));
    if (path.endsWith("/attendance")) return reply(pageOf(["PRESENT", "LATE", "ABSENT", "NOT_ARRIVED"].map((status, i) => ({ id: i + 1, courseName: "Python C1", sessionNumber: i + 1, date: "2026-12-01", startsAt: "13:00:00", status }))));
    if (path.endsWith("/reports")) return reply(pageOf([parentReport, { ...parentReport, id: 2, phase: "BEGINNING", body: "지난 학습 기록입니다." }]));
    if (path.endsWith("/report-plans")) return reply(pageOf([plan]));
    if (path.endsWith("/makeups")) return reply(pageOf(["REQUESTED", "SCHEDULED", "COMPLETED", "SKIPPED"].map((status, i) => ({ id: i + 1, courseName: "Python C1", absentSessionNumber: i + 1, absentDate: "2026-11-28", status, scheduledAt: status === "SCHEDULED" || status === "COMPLETED" ? "2026-12-06T04:00:00Z" : null, completedAt: status === "COMPLETED" ? "2026-12-06T06:00:00Z" : null, replacementCourseName: "대체 Python 수업" }))));
    if (path.endsWith("/schedule")) return reply(pageOf([{ key: "regular:1", kind: "REGULAR", timeMeaning: "START", title: "Python C1", startsAt: "2026-12-05T04:00:00Z", endsAt: "2026-12-05T05:50:00Z", room: "변경된 3강의실", status: "SCHEDULED", absentDate: null }, { key: "makeup:1", kind: "MAKEUP", timeMeaning: "START", title: "대체 Python 수업", startsAt: "2026-12-06T04:00:00Z", endsAt: null, room: null, status: "COMPLETED", absentDate: "2026-11-28" }, { key: "test:1", kind: "TEST", timeMeaning: "DUE_AT", title: "학습 확인 시험", startsAt: "2026-12-10T14:59:00Z", endsAt: null, room: null, status: "ASSIGNED", absentDate: null }]));
    if (path.endsWith("/works")) return reply(pageOf([{ id: 1, courseId: 71, courseName: "Python C1", title: "내가 만든 미로 게임", description: "방향키로 움직이는 게임입니다.", tool: "PYGAME", sourceUrl: "https://github.com/example/game", mediaType: "IMAGE", mediaUrl: "https://example.test/missing-image.png", mediaAltText: "미로와 플레이어를 표현한 작품", featured: true, publicComment: "규칙을 끝까지 구현했어요.", publishedAt: "2026-12-01T03:00:00Z", aiDraft: "비공개 AI 초안", studentMemo: "비공개 학생 메모", guardianPhone: "010-1234-5678" }]));
    return reply({}, 404);
  });
  await page.route("https://example.test/**", route => route.abort());
  return { state, calls };
}
export async function enterParent(page: Page, path = "/parent") {
  await page.goto(`${path}#key=${parentTestKey}`);
  await expect(page.getByLabel("학생 이름", { exact: true })).toHaveCount(0);
  await page.getByLabel("알림톡 인증번호", { exact: true }).fill("5678");
  await page.getByRole("button", { name: "확인하고 들어가기" }).click();
}
