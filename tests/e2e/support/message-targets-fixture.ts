import type { Page } from "@playwright/test";

/** Demo roster for condition-based message targets (#15). Names and guardians are generated placeholders. */
export const targetClasses = [
  { classId: 61, className: "토요 파이썬", instructorId: 2, instructorName: "Young" },
  { classId: 62, className: "수요 스크래치", instructorId: 3, instructorName: "예시강사B" },
  { classId: 63, className: "금요 AI", instructorId: 2, instructorName: "Young" },
  { classId: 64, className: "목요 메이커", instructorId: null, instructorName: null },
] as const;
export const targetGrades = ["초5", "초6", "중1", "중2", "고1"] as const;

export type TargetRosterStudent = { id: number; name: string; grade: string; classIds: number[] };

export function targetRoster(count: number): TargetRosterStudent[] {
  return Array.from({ length: count }, (_, index) => {
    const classIds = [targetClasses[index % targetClasses.length].classId];
    if (index % 7 === 0 && !classIds.includes(62)) classIds.push(62);
    return { id: 5000 + index, name: `예시학생${String(index + 1).padStart(3, "0")}`, grade: targetGrades[index % targetGrades.length], classIds };
  });
}

const toDto = (student: TargetRosterStudent) => ({
  studentId: student.id, name: student.name, grade: student.grade, status: "ACTIVE",
  primaryGuardianRelationId: student.id + 10000, primaryGuardianId: student.id + 20000, primaryGuardianName: `보호자${String(student.id - 4999).padStart(3, "0")}`, primaryGuardianRelationship: "MOTHER", primaryGuardianPhone: null,
  activeEnrollments: student.classIds.map((classId, order) => {
    const item = targetClasses.find(entry => entry.classId === classId)!;
    return { enrollmentId: student.id * 10 + order, enrollmentStatus: "ENROLLED", classId, className: item.className, courseId: 71, courseName: "Python C1", instructorId: item.instructorId, instructorName: item.instructorName };
  }),
  progressSummaries: [], feedbackStatus: "DRAFT", latestMemo: null,
});

/** Serves the roster from GET /students with real paging. Returns the query strings the page requested. */
export async function installMessageTargetRoster(page: Page, count: number) {
  const roster = targetRoster(count);
  const queries: string[] = [];
  await page.route(/\/api\/v1\/students(\?.*)?$/, route => {
    if (route.request().method() !== "GET") return route.fallback();
    const url = new URL(route.request().url());
    queries.push(url.search);
    const size = Number(url.searchParams.get("size") ?? 20); const pageIndex = Number(url.searchParams.get("page") ?? 0);
    const items = roster.slice(pageIndex * size, (pageIndex + 1) * size).map(toDto);
    return route.fulfill({ json: { items, page: pageIndex, size, totalElements: roster.length, totalPages: Math.ceil(roster.length / size) } });
  });
  return { roster, queries };
}
