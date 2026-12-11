import type { Page } from "@playwright/test";

// BE #423 학습 현황 요약·검토 대기 큐 계약 mock입니다. 목록은 LessonPage(content, page, size, totalElements, totalPages) 형태입니다.
export type MockChapter = { chapterId: number; title: string; unitIds: number[] };
export type MockAnswer = { id: number; lessonId: number; unitId: number; blockId: string; kind: "choice" | "short" | "essay"; answer: string; status: string; feedback: string; version: number; submittedAt: string; reviewedAt: string | null };
export type MockStudent = {
  studentId: number; name: string; classId: number; className: string;
  completedUnitIds: number[]; visitedUnitIds?: number[]; lastLearnedAt: string | null;
  risk: "NOT_STARTED" | "STALLED" | "LOW_PROGRESS" | null; answers?: MockAnswer[];
};
const page = <T>(items: T[], number: number, size: number) => ({ content: items.slice(number * size, number * size + size), page: number, size, totalElements: items.length, totalPages: Math.ceil(items.length / size) });
const riskOrder = { NOT_STARTED: 0, STALLED: 1, LOW_PROGRESS: 2 } as const;

export async function mockLearningSummary(target: Page, input: { collectionId?: number; collectionTitle?: string; chapters: MockChapter[]; students: MockStudent[]; unitTitle?: (unitId: number) => string; failQueue?: boolean }) {
  const collectionId = input.collectionId ?? 601;
  const students = input.students.map(student => ({ ...student, answers: [...(student.answers ?? [])] }));
  const requests: { summary: URLSearchParams[]; queue: URLSearchParams[]; detail: string[]; reviews: { answerId: number; body: Record<string, unknown> }[]; failQueue: boolean } = { summary: [], queue: [], detail: [], reviews: [], failQueue: Boolean(input.failQueue) };
  const unitTitle = input.unitTitle ?? (unitId => `${(unitId % 20) + 1}쪽 실습`);
  const allUnits = input.chapters.flatMap(chapter => chapter.unitIds);
  const lastUnit = (student: MockStudent) => student.visitedUnitIds?.at(-1) ?? student.completedUnitIds.at(-1);
  const pending = (student: MockStudent) => (student.answers ?? []).filter(answer => answer.status === "PENDING");
  const row = (student: MockStudent) => {
    const completed = student.completedUnitIds.length;
    const stalledUnit = student.risk === "STALLED" ? allUnits.find(id => !student.completedUnitIds.includes(id)) : undefined;
    const stalledChapter = input.chapters.find(chapter => stalledUnit !== undefined && chapter.unitIds.includes(stalledUnit));
    return {
      studentId: student.studentId, name: student.name, className: student.className,
      completedUnitCount: completed, totalUnitCount: allUnits.length, progressRate: allUnits.length ? completed / allUnits.length : 0, lastLearnedAt: student.lastLearnedAt,
      risk: student.risk, stalledAt: stalledChapter && stalledUnit !== undefined ? { chapterId: stalledChapter.chapterId, chapterTitle: stalledChapter.title, unitId: stalledUnit, unitTitle: unitTitle(stalledUnit) } : null,
      pendingReviewCount: pending(student).length,
      chapterProgress: input.chapters.map(chapter => ({ chapterId: chapter.chapterId, completionRate: chapter.unitIds.filter(id => student.completedUnitIds.includes(id)).length / Math.max(1, chapter.unitIds.length), pendingReview: pending(student).some(answer => answer.lessonId === chapter.chapterId) })),
    };
  };
  await target.route(`**/api/v1/lesson-collections/${collectionId}/learning/summary?*`, route => {
    const params = new URL(route.request().url()).searchParams; requests.summary.push(params);
    const classId = params.get("classId"); const query = params.get("query") ?? ""; const sort = params.get("sort") ?? "RISK";
    const scoped = students.filter(student => !classId || String(student.classId) === classId);
    const rows = scoped.filter(student => student.name.includes(query)).map(row);
    const byRisk = (a: ReturnType<typeof row>, b: ReturnType<typeof row>) => (a.risk ? riskOrder[a.risk] : 9) - (b.risk ? riskOrder[b.risk] : 9) || (a.lastLearnedAt ?? "").localeCompare(b.lastLearnedAt ?? "") || a.name.localeCompare(b.name);
    rows.sort(sort === "NAME" ? (a, b) => a.name.localeCompare(b.name) : sort === "PROGRESS_ASC" ? (a, b) => a.progressRate - b.progressRate : sort === "PROGRESS_DESC" ? (a, b) => b.progressRate - a.progressRate : byRisk);
    const scopedRows = scoped.map(row);
    const attention = scopedRows.filter(item => item.risk).sort(byRisk);
    const completedTotal = scopedRows.reduce((sum, item) => sum + item.completedUnitCount, 0);
    return route.fulfill({ json: {
      totals: { targetStudentCount: scoped.length, unitCompletionRate: scoped.length && allUnits.length ? completedTotal / (scoped.length * allUnits.length) : 0, learningStudentCount: scoped.filter(student => student.lastLearnedAt).length, notStartedCount: scoped.filter(student => !student.lastLearnedAt).length, pendingReviewCount: scoped.reduce((sum, student) => sum + pending(student).length, 0) },
      chapters: input.chapters.map((chapter, index) => ({ targetStudentCount: scoped.length, inProgressStudentCount: scoped.filter(student => chapter.unitIds.some(id => student.completedUnitIds.includes(id)) && !chapter.unitIds.every(id => student.completedUnitIds.includes(id))).length, completedStudentCount: scoped.filter(student => chapter.unitIds.every(id => student.completedUnitIds.includes(id))).length, chapterId: chapter.chapterId, sequence: index + 1, title: chapter.title, unitCount: chapter.unitIds.length, practiceCount: 0, quizCount: 1, published: true, completionRate: scoped.length ? scoped.reduce((sum, student) => sum + chapter.unitIds.filter(id => student.completedUnitIds.includes(id)).length, 0) / (scoped.length * Math.max(1, chapter.unitIds.length)) : 0, pendingReviewCount: scoped.reduce((sum, student) => sum + pending(student).filter(answer => answer.lessonId === chapter.chapterId).length, 0) })),
      students: page(rows, Number(params.get("page") ?? 0), Number(params.get("size") ?? 25)),
      attentionStudents: { content: attention.slice(0, 5), totalElements: attention.length },
    } });
  });
  await target.route("**/api/v1/lesson-review-queue?*", route => {
    const params = new URL(route.request().url()).searchParams; requests.queue.push(params);
    if (requests.failQueue) return route.fulfill({ status: 500, json: { message: "잠시 후 다시 시도해 주세요." } });
    const classId = params.get("classId");
    const items = students.filter(student => !classId || String(student.classId) === classId).flatMap(student => pending(student).map(answer => {
      const chapter = input.chapters.find(item => item.chapterId === answer.lessonId)!;
      return { answerId: answer.id, collectionId, collectionTitle: input.collectionTitle ?? "교안", lessonId: answer.lessonId, unitId: answer.unitId, chapterTitle: chapter.title, unitTitle: unitTitle(answer.unitId), answerType: answer.kind, studentId: student.studentId, studentName: student.name, className: student.className, submittedAt: answer.submittedAt, version: answer.version };
    })).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
    return route.fulfill({ json: page(items, Number(params.get("page") ?? 0), Number(params.get("size") ?? 20)) });
  });
  await target.route(`**/api/v1/lesson-collections/${collectionId}/learning?studentId=*`, route => {
    const studentId = new URL(route.request().url()).searchParams.get("studentId")!; requests.detail.push(studentId);
    const student = students.find(item => String(item.studentId) === studentId)!;
    return route.fulfill({ json: { collectionId, pages: input.chapters.flatMap(chapter => chapter.unitIds.map(unitId => ({
      progress: { studentId: student.studentId, studentName: student.name, classNames: student.className, lessonId: chapter.chapterId, chapterTitle: chapter.title, unitId, pageTitle: unitTitle(unitId), visitedAt: unitId === lastUnit(student) ? student.lastLearnedAt : student.completedUnitIds.includes(unitId) || student.visitedUnitIds?.includes(unitId) ? "2026-11-20T03:00:00Z" : null, completedAt: student.completedUnitIds.includes(unitId) ? student.lastLearnedAt : null, attemptCount: 0, finalResult: null },
      answers: (student.answers ?? []).filter(answer => answer.unitId === unitId).map(answer => ({ ...answer, studentId: student.studentId })),
    }))) } });
  });
  await target.route(`**/api/v1/lesson-collections/${collectionId}/answers/*/review`, route => {
    const answerId = Number(route.request().url().split("/").at(-2)); const body = route.request().postDataJSON() as Record<string, unknown>;
    requests.reviews.push({ answerId, body });
    const student = students.find(item => item.answers.some(answer => answer.id === answerId))!;
    const index = student.answers.findIndex(answer => answer.id === answerId);
    const saved = { ...student.answers[index], status: body.approved ? "APPROVED" : "REVISION", feedback: String(body.feedback ?? ""), version: student.answers[index].version + 1, reviewedAt: "2026-12-08T03:00:00Z" };
    student.answers[index] = saved;
    return route.fulfill({ json: { ...saved, studentId: student.studentId } });
  });
  return requests;
}

/** 운영 규모 mock(학생 n명, 챕터 m개)을 만듭니다. 위험 유형과 검토 대기 답안이 섞입니다. */
export function scaleLearningFixture(studentCount: number, chapterCount: number, unitsPerChapter = 3) {
  const chapters: MockChapter[] = Array.from({ length: chapterCount }, (_, index) => ({ chapterId: 1000 + index, title: `파이썬 개념 ${index + 1}`, unitIds: Array.from({ length: unitsPerChapter }, (_, unit) => 5000 + index * 20 + unit) }));
  const units = chapters.flatMap(chapter => chapter.unitIds);
  const classes = Array.from({ length: 4 }, (_, index) => ({ classId: 46100 + index, className: `${["화", "수", "목", "토"][index]} 16:00반` }));
  const students: MockStudent[] = Array.from({ length: studentCount }, (_, index) => {
    const notStarted = index % 11 === 3; const stalled = index % 9 === 4;
    const done = notStarted ? 0 : Math.min(units.length, Math.round(units.length * (((index * 37) % 100) / 100)));
    const klass = classes[index % classes.length];
    const answers: MockAnswer[] = !notStarted && index % 5 === 1 ? [{ id: 9000 + index, lessonId: chapters[Math.min(chapterCount - 1, Math.floor(done / unitsPerChapter))].chapterId, unitId: units[Math.min(units.length - 1, done)], blockId: "q-essay", kind: "essay", answer: `학생 ${index + 1}의 서술형 답안입니다.`, status: "PENDING", feedback: "", version: 0, submittedAt: new Date(Date.UTC(2026, 11, 1, 1, index)).toISOString(), reviewedAt: null }] : [];
    return { studentId: 7000 + index, name: `학생${String(index + 1).padStart(3, "0")}`, ...klass, completedUnitIds: units.slice(0, done), lastLearnedAt: notStarted ? null : new Date(Date.UTC(2026, 11, stalled ? 1 : 7, 3)).toISOString().replace(".000", ""), risk: notStarted ? "NOT_STARTED" : stalled ? "STALLED" : done < units.length * 0.1 ? "LOW_PROGRESS" : null, answers };
  });
  return { chapters, students, classes };
}
