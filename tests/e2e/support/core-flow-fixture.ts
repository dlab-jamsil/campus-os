import { installCurriculumBoardMock } from "./curriculum-board-fixture";
import { workspaceServer } from "./lesson-workspace-server";
import { expect, test as base } from "@playwright/test";

export { expect };

export type AuthMockOptions = {
  constructorExample?: boolean;
  /** 보호자 성함을 받지 않은 학원 데이터: 이름 없음과 이관 자리표시 값 */
  unnamedGuardians?: boolean;
  assessmentSubmitDelayMs?: number;
  dashboardDelayMs?: number;
  attendanceMutationStatus?: number;
  /** 결석 예정 모의 서버의 오늘(캠퍼스 날짜). 기본 2026-08-22. */
  plannedAbsenceToday?: string;
  /** 다음 결석 예정 요청 한 번을 이 상태로 실패시킨다. "network"는 연결 실패다. */
  plannedAbsenceFailureOnce?: 403 | 500 | "network";
  /** 처음부터 둘 결석 예정 */
  plannedAbsences?: { enrollmentId: number; sessionId: number; reason: string; status?: "ACTIVE" | "APPLIED" | "CANCELLED" | "ATTENDED" }[];
  attendanceMutationDelayMs?: number;
  attendanceMutationNetworkError?: boolean;
  delayedAttendanceDate?: string;
  attendanceRefetchDelayMs?: number;
  capabilities?: string[];
  failInstructorRefetchOnce?: boolean;
  emptyMineSchedule?: boolean;
  /** 2026-08-27(목) 15:00 반 보강 회차를 시간표 응답에 넣는다. */
  includeMakeupSession?: boolean;
  sameInstructorForSaturdayClasses?: boolean;
  inactiveCertification?: boolean;
  rejectScheduleOnce?: boolean;
  rejectMeForbidden?: boolean;
  rejectLogin?: boolean;
  rejectRefresh?: boolean;
  feedbackConflictOnce?: boolean;
  feedbackDeliveryStatus?: "PENDING" | "SENT" | "FAILED" | "UNKNOWN";
  feedbackDraftFailureOnce?: 403 | 422;
  feedbackSendNetworkFailureOnce?: boolean;
  feedbackSendDelayMs?: number;
  feedbackSendDelaysMs?: number[];
  feedbackDeliveryStatuses?: ("PENDING" | "SENT" | "FAILED" | "UNKNOWN")[];
  feedbackRecipientMissingOnce?: boolean;
  initialFeedbackVersion?: number;
  includeHistoricalFeedback?: boolean;
  manyFeedbackTargets?: boolean;
  makeupContact?: boolean;
  failOperationStudentCandidates?: boolean;
  curriculumListFailureOnce?: boolean;
  curriculumMutationStatusOnce?: 403 | 404 | 409;
  curriculumBranchConflictOnce?: boolean;
  curriculumRefetchFailureOnce?: boolean;
  emptyCurriculum?: boolean;
  includeSecondCurriculumCourse?: boolean;
  includeSecondCurriculumProgram?: boolean;
  includeSecondStudent?: boolean;
  singleKioskGuardian?: boolean;
  progressConflictOnce?: boolean;
  progressGetDelayMs?: number;
  progressMutationDelayMs?: number;
  contestCreateStatusOnce?: 403 | 422;
  contestDeleteStatusOnce?: 404 | 409;
  contestSourceCreateStatusOnce?: 409;
  emptyContestSources?: boolean;
  studentCurrentStageId?: 91 | 191;
  lessonListFailureOnce?: boolean;
  lessonUploadDelayMs?: number;
  lessonUploadFailureOnce?: boolean;
  includeSecondLessonChapter?: boolean;
  lessonDeletionConflictOnce?: boolean;
  lastLessonPageSubmissionPending?: boolean;
  javascriptRuntimeUnavailable?: boolean;
  manyOperationStudents?: boolean;
  tutoringStudents?: { studentId: number; name: string; grade: string | null }[];
  scheduleRoster?: { studentId: number; studentName: string; grade: string }[];
  scheduleUpdateConflictOnce?: boolean;
  countMessageFailures?: boolean;
  assignmentConflictOnce?: boolean;
  emptyScheduleSemesters?: boolean;
  includeSecondScheduleSemester?: boolean;
  counselingConflictOnce?: boolean | "note";
  messageTemplateFailure?: boolean;
  messageDeliveryStatus?: "FAILED" | "UNKNOWN";
  emptyExternalAccounts?: boolean;
  /** 과정 71(Python C1)에 처음부터 연결해 둘 교안입니다. 기본은 연결 없음입니다. */
  courseLessonLinks?: { collectionId: number; studentDefault: boolean }[];
  externalAccountHasSecret?: boolean;
  externalAccountFailureOnce?: 401 | 403 | 404 | 409 | 429 | 500;
  failInstructorClassesOnce?: boolean;
  certificationLearningFailureId?: number;
  contestRegistrationsFailureOnce?: boolean;
};

export async function installAuthMock(page: import("@playwright/test").Page, options: AuthMockOptions = {}) {
  let accountLoginId = "young";
  let defaultProgram = { programId: null as number | null, version: 0 };
  let tokenSequence = 0;
  let refreshCalls = 0;
  let scheduleCalls = 0;
  const scheduleUrls: string[] = [];
  let scheduleClassDeleted = false;
  let todaySession = { version: 0, startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1" };
  let rejectSchedule = options.rejectScheduleOnce ?? false;
  let attendanceStatus = "NOT_ARRIVED";
  let attendanceVersion = 0;
  let attendanceInputSource: string | null = null;
  let attendanceSmsStatus = "NOT_SENT";
  let studentName = "샘플학생01";
  let guardianRelationship = "MOTHER";
  let instructorCapabilities = ["STUDENT_RECORDS"];
  let instructorAccounts = [{ id: 2, campusId: 1, loginId: "young", displayName: "Young", role: "INSTRUCTOR", status: "ACTIVE", capabilities: instructorCapabilities, studentId: null, active: true, locked: false, temporaryPassword: false, version: 0 }];
  let accountCapabilities = options.capabilities ?? ["ATTENDANCE_MANAGE", "STUDENT_RECORDS", "FEEDBACK_WRITE"];
  let failNextInstructorList = false;
  let failInstructorClasses = options.failInstructorClassesOnce ?? false;
  const studentMutations: { path: string; body: Record<string, unknown> }[] = [];
  const certificationMutations: { path: string; method: string; body: Record<string, unknown> | null }[] = [];
  let certificationMasters = [
    { id: 1201, code: "CERT-1", name: "COS 3급", issuer: "YBM", description: "Python 기초 문법과 문제 해결 능력을 확인합니다.", informationUrl: "https://example.com/cos", active: !options.inactiveCertification, version: 0, createdAt: "2026-08-25T01:00:00Z", updatedAt: "2026-08-25T01:00:00Z" },
    { id: 1202, code: "CERT-2", name: "COS Pro 3급", issuer: "YBM", description: "Python으로 알고리즘 문제를 해결하는 자격증입니다.", informationUrl: null as string | null, active: true, version: 0, createdAt: "2026-08-25T01:00:00Z", updatedAt: "2026-08-25T01:00:00Z" },
  ];
  let studentCertifications = [
    { studentCertificationId: 1301, certificationId: 1201, certificationCode: "COS3", certificationName: "COS 3급", status: "PREPARING", targetDate: "2026-12-20", acquiredAt: null as string | null, memo: "겨울 시험 준비", version: 0, createdAt: "2026-08-25T01:00:00Z", updatedAt: "2026-08-25T01:00:00Z" },
  ];
  let contestRecords: Array<Record<string, unknown> & { id: number; version: number }> = [];
  const contestRecordMutations: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
  const externalAccountMutations: { path: string; method: string; body: Record<string, unknown> | null }[] = [];
  let externalAccountFailure = options.externalAccountFailureOnce;
  let externalAccounts = options.emptyExternalAccounts ? [] : [
    { id: 1501, studentId: 4, siteName: "엔트리", loginUrl: "https://playentry.org/", loginId: "sample-student", accountAlias: "코딩 계정", passwordResetUrl: "https://playentry.org/forgot", internalMemo: "비밀번호 분실 시 재설정 주소를 안내합니다.", hasSecret: options.externalAccountHasSecret ?? false, lastVerifiedAt: "2026-08-25T01:00:00Z", displayOrder: 0, active: true, version: 0, createdAt: "2026-08-25T01:00:00Z", updatedAt: "2026-08-25T01:00:00Z" },
    { id: 1502, studentId: 4, siteName: "백준", loginUrl: "https://www.acmicpc.net/", loginId: "sample-boj", accountAlias: "알고리즘 연습", passwordResetUrl: null as string | null, internalMemo: null as string | null, hasSecret: false, lastVerifiedAt: null as string | null, displayOrder: 1, active: true, version: 0, createdAt: "2026-08-25T01:00:00Z", updatedAt: "2026-08-25T01:00:00Z" },
  ];
  const instructorMutations: string[][] = [];
  const instructorLifecycleMutations: { path: string; body: Record<string, unknown> }[] = [];
  const instructorProfileMutations: Record<string, unknown>[] = [];
  const instructorClassMutations: Record<string, unknown>[] = [];
  let instructorProfile = { accountId: 2, displayName: "Young", phone: "010-1234-5678", memo: "토요일 가능", employmentStatus: "ACTIVE", courses: [{ id: 71, code: "PY-C1", name: "Python C1" }], availabilities: [{ dayOfWeek: "SATURDAY", startsAt: "09:00:00", endsAt: "12:00:00" }], version: 1 };
  let instructorClassCandidates = [
    { id: 46007, semesterId: 101, courseId: 71, name: "토요 파이썬", instructorId: 2, dayOfWeek: "SATURDAY", startTime: "10:00:00", room: "LAB 1", version: 3 },
    { id: 46008, semesterId: 101, courseId: 71, name: "화요 파이썬", instructorId: null as number | null, dayOfWeek: "TUESDAY", startTime: "16:00:00", room: "LAB 2", version: 1 },
  ];
  let studentListCalls = 0;
  let operationStudentCandidateCalls = 0;
  const attendanceMutations: { enrollmentId: string; sessionId: string; status: string }[] = [];
  // 결석 예정 모의 서버(BE #504). 2026-08-29은 샘플학생01의 다음 주 토요 수업 회차 46030이다.
  const plannedAbsenceToday = options.plannedAbsenceToday ?? "2026-08-22";
  const futureSessions: Record<string, number> = { "2026-08-29": 46030 };
  const sessionDates = new Map<number, string>([[46030, "2026-08-29"]]);
  const cancelledSessionIds = new Set([46010]);
  const futureSessionStatus = new Map<number, string>();
  const futureSessionVersion = new Map<number, number>();
  let plannedAbsenceFailure = options.plannedAbsenceFailureOnce;
  let plannedAbsenceSequence = 9000;
  type MockPlannedAbsence = { id: number; enrollmentId: number; sessionId: number; reason: string; status: "ACTIVE" | "APPLIED" | "CANCELLED" | "ATTENDED"; createdByName: string; createdAt: string; cancelledAt: string | null; closedAt: string | null; version: number };
  let plannedAbsences: MockPlannedAbsence[] = (options.plannedAbsences ?? []).map((item) => ({ id: ++plannedAbsenceSequence, status: "ACTIVE", createdByName: "데스크", createdAt: "2026-08-21T01:00:00Z", cancelledAt: null, closedAt: null, version: 0, ...item }));
  const plannedAbsenceMutations: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
  const sessionStatusOf = (sessionId: number) => sessionId === 46009 ? attendanceStatus : futureSessionStatus.get(sessionId) ?? "NOT_ARRIVED";
  const sessionDateOf = (sessionId: number) => sessionDates.get(sessionId) ?? plannedAbsenceToday;
  const plannedAbsenceView = (item: MockPlannedAbsence) => ({
    ...item, studentId: 4, studentName: "샘플학생01", source: "SCREEN",
    session: { date: sessionDateOf(item.sessionId), startsAt: "10:00:00", endsAt: "12:00:00", courseId: 46001, courseName: "Python C1" },
  });
  const activePlannedAbsence = (enrollmentId: number, sessionId: number) => plannedAbsences.find((item) => item.enrollmentId === enrollmentId && item.sessionId === sessionId && item.status === "ACTIVE");
  // 출결 저장이 결석 예정을 닫는다: ABSENT는 APPLIED, PRESENT·LATE는 ATTENDED. 닫힌 예정은 서로만 오가고 ACTIVE로 다시 열리지 않는다.
  const closePlannedAbsence = (enrollmentId: number, sessionId: number, status: string) => {
    const next = status === "ABSENT" ? "APPLIED" : status === "PRESENT" || status === "LATE" ? "ATTENDED" : null;
    if (!next) return;
    plannedAbsences = plannedAbsences.map((item) => item.enrollmentId === enrollmentId && item.sessionId === sessionId && ["ACTIVE", "APPLIED", "ATTENDED"].includes(item.status) && item.status !== next
      ? { ...item, status: next, closedAt: "2026-08-22T01:05:00Z", version: item.version + 1 } : item);
  };
  const attendanceDates: string[] = [];
  const attendanceCompletions: string[] = [];
  const attendanceRequestCounts = new Map<string, number>();
  let feedbackBody = "학기 초 적응 상태를 기록한 초안입니다.";
  let feedbackVersion = options.initialFeedbackVersion ?? 1;
  let feedbackStatus = "DRAFT";
  let rejectFeedbackConflict = options.feedbackConflictOnce ?? false;
  let feedbackDraftFailure = options.feedbackDraftFailureOnce;
  let feedbackSendNetworkFailure = options.feedbackSendNetworkFailureOnce ?? false;
  let feedbackRecipientMissing = options.feedbackRecipientMissingOnce ?? false;
  const feedbackDeliveryStatuses = [...(options.feedbackDeliveryStatuses ?? [])];
  const feedbackSendDelays = [...(options.feedbackSendDelaysMs ?? [])];
  const feedbackMutations: Record<string, unknown>[] = [];
  const feedbackContacts: Record<string, unknown>[] = [];
  const lessonMutations: Record<string, unknown>[] = [];
  const lessonCollectionMutations: Record<string, unknown>[] = [];
  const lessonCodeRuns: Record<string, unknown>[] = [];
  const lessonUploadRequests: { id: number; method: string }[] = [];
  const operationMutations: Record<string, unknown>[] = [];
  const operationPaths: string[] = [];
  const classStudentNoteMutations: Record<string, unknown>[] = [];
  let classStudentNotes: Array<Record<string, unknown>> = [];
  let operationConfirmed = false;
  let curriculumListFailure = options.curriculumListFailureOnce ?? false;
  let curriculumMutationStatus = options.curriculumMutationStatusOnce;
  let curriculumBranchConflict = options.curriculumBranchConflictOnce ?? false;
  let curriculumRefetchFailure = false;
  let courseLessonLinks: { collectionId: number; studentDefault: boolean }[] = options.courseLessonLinks ?? [];
  let curriculumCourse = { id: 71, code: "PY-C1", name: "Python C1", category: "PYTHON", target: "초등 고학년", description: "기본 문법", durationMinutes: 120, status: "ACTIVE", version: 3 };
  const secondCurriculumCourse = { id: 72, code: "PY-C2", name: "Python C2", category: "PYTHON", target: "초등 고학년", description: "응용 문법", durationMinutes: 120, status: "ACTIVE", version: 1 };
  let curriculumTracks = [
    { id: 81, name: "파이썬", description: "기초 경로", order: 0, style: "BLUE", version: 4, nextTracks: [{ id: 82, name: "파이썬 심화" }], stages: [{ id: 91, courseId: 71, courseName: "Python C1", description: "for와 while", sequence: 1, version: 5 }, { id: 93, courseId: 72, courseName: "Python C2", description: "객체와 모듈", sequence: 2, version: 0 }] },
    { id: 82, name: "파이썬 심화", description: "심화 경로", order: 1, style: "VIOLET", version: 2, nextTracks: [], stages: [{ id: 92, courseId: 71, courseName: "Python C1", description: "프로젝트 응용", sequence: 1, version: 1 }] },
  ];
  let curriculumProgram = { id: 61, name: "정규 수업 과정", description: "기초부터 심화까지 이어지는 과정", order: 0, version: 2 };
  const pythonProgram = { id: 62, name: "Python 정규 과정", description: "Python 수업 전용 정규 과정", order: 1, version: 0, tracks: [{ id: 181, name: "Python 트랙", description: "Python 기초부터 프로젝트까지", order: 0, style: "GREEN", version: 0, nextTracks: [], stages: [{ id: 191, courseId: 71, courseName: "Python C1", description: "Python 정규 과정 C1", sequence: 1, version: 0 }] }] };
  const curriculumPrograms = () => [{ ...curriculumProgram, tracks: curriculumTracks }, ...(options.includeSecondCurriculumProgram ? [pythonProgram] : [])];
  const studentPrograms = (currentStageId: number) => curriculumPrograms().filter((program) => program.tracks.some((track) => track.stages.some((stage) => stage.id === currentStageId))).map((program) => ({ ...program, tracks: program.tracks.map((track) => ({ ...track, stages: track.stages.map((stage) => ({ ...stage, status: stage.id === currentStageId ? "CURRENT" : stage.id === 91 && currentStageId !== 91 ? "COMPLETED" : "UPCOMING" })) })) }));
  const curriculumMutations: { path: string; body: Record<string, unknown> }[] = [];
  const curriculumCourseQueries: string[] = [];
  const scheduleMutations: { path: string; body: Record<string, unknown> }[] = [];
  const classLessonAssignmentMutations: { path: string; body: Record<string, unknown> }[] = [];
  let scheduleClass = { id: 46007, semesterId: 101, courseId: 71, learningStageId: 91, name: "토요 파이썬", instructorId: 2, dayOfWeek: "SATURDAY", startTime: "10:00:00", room: "LAB 1", version: 3 };
  let scheduleSemesters: Array<{ id: number; name: string; startDate: string; weekCount: number; excludedDates: unknown[]; memo: unknown; version: number }> = options.emptyScheduleSemesters ? [] : [
    ...(options.includeSecondScheduleSemester ? [{ id: 102, name: "2027 봄학기", startDate: "2027-03-01", weekCount: 11, excludedDates: [], memo: null, version: 0 }] : []),
    { id: 101, name: "2026 가을학기", startDate: "2026-08-01", weekCount: 11, excludedDates: [], memo: null, version: 0 },
  ];
  let defaultSemesterId: number | null = options.emptyScheduleSemesters ? null : 101;
  let scheduleUpdateConflict = options.scheduleUpdateConflictOnce ?? false;
  let assignmentConflict = options.assignmentConflictOnce ?? false;
  let assignmentRoster = [{ enrollmentId: 902, enrollmentVersion: 4, studentId: 4, studentName: "샘플학생01", grade: "초5", status: "ENROLLED", effectiveFrom: "2026-08-24" }];
  const otherAssignmentRosters: Record<string, typeof assignmentRoster> = {
    "46008": [{ enrollmentId: 906, enrollmentVersion: 2, studentId: 6, studentName: "정서윤", grade: "초4", status: "ENROLLED", effectiveFrom: "2026-08-24" }],
    "46009": [{ enrollmentId: 908, enrollmentVersion: 1, studentId: 8, studentName: "김진우", grade: "중1", status: "ENROLLED", effectiveFrom: "2026-08-24" }],
  };
  const initialStudentStageId = options.studentCurrentStageId ?? 91;
  const initialStudentStage = initialStudentStageId === 191
    ? { id: 191, trackId: 181, trackName: "Python 트랙", courseId: 71, courseName: "Python C1" }
    : { id: 91, trackId: 81, trackName: "파이썬", courseId: 71, courseName: "Python C1" };
  let learningProgress = { studentId: 4, currentStage: initialStudentStage, recommendedStage: null, latestAttemptId: null, version: 6, programs: studentPrograms(initialStudentStageId) };
  const secondLearningProgress = { studentId: 5, currentStage: { id: 91, trackId: 81, trackName: "파이썬", courseId: 71, courseName: "Python C1" }, recommendedStage: null, latestAttemptId: null, version: 9, programs: studentPrograms(91) };
  let progressConflict = options.progressConflictOnce ?? false;
  let lessonRecord = {
    id: 201, courseId: 71, title: "객체지향: class와 object", description: "클래스와 객체를 예제 중심으로 설명하는 긴 문서형 교안입니다.",
    type: "DOCUMENT", externalUrl: null, audience: "INSTRUCTOR", version: 3, stageIds: [91], classIds: [], tags: ["Python", "OOP"],
    units: [{ id: 401, sequence: 1, title: "객체지향", content: null, contentSchemaVersion: 1, contentBlocks: [
      { id: "goal", type: "heading", level: 2, text: "이번 시간에 배울 내용" },
      { id: "intro", type: "paragraph", text: "class는 객체를 만들기 위한 설계도입니다." },
      { id: "code-1", type: "code", language: "python", code: "class Student:\n    pass" },
      { id: "output-1", type: "output", text: "<class '__main__.Student'>" },
      { id: "code-2", type: "code", language: "python", code: "student = Student()" },
      { id: "practice", type: "practice", title: "실습", body: "속성을 추가해 보세요." },
    ], attachments: [], gradingRules: [{ blockId: "code-1", tests: [{ input: "", expectedOutput: "<class '__main__.Student'>" }] }] },
    { id: 402, sequence: 2, title: "생성자와 self", content: null, contentSchemaVersion: 1, contentBlocks: [
      { id: "constructor-heading", type: "heading", level: 2, text: "생성자로 값 준비하기" },
      { id: "constructor-body", type: "paragraph", text: "__init__은 객체가 만들어질 때 값을 준비합니다." },
      { id: "constructor-code", ...(options.constructorExample ? { purpose: "example" } : {}), type: "code", language: "python", code: "def __init__(self, name):\n    self.name = name" },
    ], attachments: [], gradingRules: null },
    { id: 403, sequence: 3, title: "메서드 만들기", content: null, contentSchemaVersion: 1, contentBlocks: [
      { id: "method-heading", type: "heading", level: 2, text: "객체의 동작 표현하기" },
      { id: "method-body", type: "paragraph", text: "메서드는 객체가 수행하는 동작입니다." },
    ], attachments: [], gradingRules: null },
    { id: 404, sequence: 4, title: "학생 관리 프로젝트", content: null, contentSchemaVersion: 1, contentBlocks: [
      { id: "project-heading", type: "heading", level: 2, text: "여러 객체 함께 다루기" },
      { id: "project-practice", type: "practice", title: "학생 목록 실습", body: "학생 객체 네 개를 리스트에 담아 출력하세요." },
    ], attachments: [], gradingRules: null }],
  };
  let secondLessonRecord = {
    ...lessonRecord,
    id: 202,
    title: "반복문 프로젝트",
    description: "첫 챕터의 학습을 마친 뒤 이어지는 프로젝트입니다.",
    audience: "STUDENT",
    version: 1,
    units: [{ id: 405, sequence: 1, title: "반복문으로 목록 출력하기", content: null, contentSchemaVersion: 1, contentBlocks: [
      { id: "loop-heading", type: "heading", level: 2, text: "반복문 프로젝트 시작" },
      { id: "loop-body", type: "paragraph", text: "앞 챕터에서 만든 객체를 반복문으로 출력합니다." },
    ], attachments: [], gradingRules: null }],
  } as typeof lessonRecord;
  const createdLessons: Array<typeof lessonRecord> = [];
  let classLessonIds: number[] = [];
  let collectionClassIds: number[] = [];
  let partialCollectionClassIds: number[] = [46007];
  let lessonUnitProgress = options.lastLessonPageSubmissionPending ? [
    { unitId: 401, sequence: 1, attemptCount: 1, finalResult: "CORRECT", completedAt: "2026-09-10T01:00:00Z", canProceed: true, completionType: "SUBMISSION", submissionBlockIds: ["code-1"] },
    { unitId: 402, sequence: 2, attemptCount: 0, finalResult: "READ", completedAt: "2026-09-10T01:01:00Z", canProceed: true, completionType: "READING", submissionBlockIds: [] },
    { unitId: 403, sequence: 3, attemptCount: 0, finalResult: "READ", completedAt: "2026-09-10T01:02:00Z", canProceed: true, completionType: "READING", submissionBlockIds: [] },
    { unitId: 404, sequence: 4, attemptCount: 0, finalResult: null as string | null, completedAt: null as string | null, canProceed: true, completionType: "SUBMISSION", submissionBlockIds: ["project-practice"] },
  ] : [
    { unitId: 401, sequence: 1, attemptCount: 0, finalResult: null as string | null, completedAt: null as string | null, canProceed: true, completionType: "SUBMISSION", submissionBlockIds: ["code-1"] },
    { unitId: 402, sequence: 2, attemptCount: 0, finalResult: null as string | null, completedAt: null as string | null, canProceed: true, completionType: "READING", submissionBlockIds: [] },
    { unitId: 403, sequence: 3, attemptCount: 0, finalResult: null as string | null, completedAt: null as string | null, canProceed: true, completionType: "READING", submissionBlockIds: [] },
    { unitId: 404, sequence: 4, attemptCount: 0, finalResult: null as string | null, completedAt: null as string | null, canProceed: true, completionType: "READING", submissionBlockIds: [] },
  ];
  const secondLessonUnitProgress = [{ unitId: 405, sequence: 1, attemptCount: 0, finalResult: null as string | null, completedAt: null as string | null, canProceed: true, completionType: "READING", submissionBlockIds: [] }];
  let lessonCollection = { allStudents: false, published: true, id: 601, courseId: 71, title: "파이썬 기초 학습 순서", summary: "객체지향까지 이어지는 수업교안입니다.", displayOrder: 0, version: 2, items: [{ id: 701, sequence: 1, lessonId: 201, title: lessonRecord.title, audience: "INSTRUCTOR" }, ...(options.includeSecondLessonChapter ? [{ id: 702, sequence: 2, lessonId: 202, title: secondLessonRecord.title, audience: "STUDENT" }] : [])] };
  let lessonDeletionConflict = options.lessonDeletionConflictOnce ?? false;
  let lessonCollectionDeleted = false;
  const deletedLessonIds = new Set<number>();
  const lessonDeletions: string[] = [];
  let lessonListFailure = options.lessonListFailureOnce ?? false;
  let lessonUploadFailure = options.lessonUploadFailureOnce ?? false;
  const lessonUploadMetadata = new Map<number, { originalFileName: string; contentType: string; sizeBytes: number }>();
  let lessonUploadSequence = 8000;
  let notificationReadAt: string | null = null;
  let announcements = [{ id: 901, title: "가을학기 안내", content: "토요일 수업은 10시에 시작합니다.", audience: "ALL", pinned: true, publishedAt: "2026-08-25T01:00:00Z", expiresAt: null, authorAccountId: 1, authorName: "캠퍼스 관리자" }];
  let counselingLead = { createdAt: "2026-08-25T01:00:00Z", trialClassAt: "2026-08-29T01:00:00Z", lastTrialGuideContact: null, lastFollowUpContact: null, leadId: 31, studentName: "상담학생", grade: "초5", guardianName: "김보호", guardianRelationship: "MOTHER", maskedPhone: "010-****-1234", interestedCourseId: 71, interestedCourseName: "Python C1", preferredSchedule: "토요일 오전", source: "검색", fit: "HIGH", recommendedCourseId: 71, recommendedCourseName: "Python C1", recommendationNote: "체험 뒤 C1 배정 검토", status: "FOLLOW_UP", assigneeAccountId: 2 as number | null, assigneeName: "Young" as string | null, nextContactAt: "2026-08-26T01:00:00Z" as string | null, convertedStudentId: null, version: 1, updatedAt: "2026-08-25T01:00:00Z" };
  let counselingLeads = [counselingLead, { ...counselingLead, leadId: 32, studentName: "상담학생", guardianName: "이보호", maskedPhone: "010-****-5678" }];
  const counselingMutations: Record<string, unknown>[] = [];
  let counselingNotes = [{ noteId: 41, authorAccountId: 2, authorName: "Young", content: "첫 문의 접수", recordedAt: "2026-08-25T01:00:00Z" }];
  let counselingContacts: Array<Record<string, unknown>> = [];
  let counselingConflict = options.counselingConflictOnce ?? false;
  const assessmentMutations: { path: string; method: string; body: Record<string, unknown> | null }[] = [];
  const assessmentQuestions = [
    { id: 3001, type: "MULTIPLE_CHOICE", prompt: "변수 이름으로 올바른 것은?", order: 1, points: 5, starterCode: null, referenceAnswer: null, gradingMethod: "AUTOMATIC", options: [{ id: 3101, content: "student_name", order: 1, correct: true }, { id: 3102, content: "1student", order: 2, correct: false }] },
    { id: 3002, type: "CODE", prompt: "두 수를 더하는 함수를 작성하세요.", order: 2, points: 10, starterCode: "def add(a, b):\n    pass", referenceAnswer: "REFERENCE_ONLY_TEACHER_ANSWER", gradingMethod: "MANUAL", options: [] },
  ];
  let assessmentDraft = { id: 2001, number: 1, title: "Python 기초 진단", description: "Python 핵심 개념의 현재 수준을 확인합니다.", status: "DRAFT", targetStageId: 91, durationMinutes: 30, publishedAt: null as string | null, version: 2, questions: assessmentQuestions, bands: [{ id: 3201, minimumPercentage: 0, recommendedStageId: 91 }] };
  let managedAssessment = { id: 1001, courseId: 71, title: assessmentDraft.title, description: assessmentDraft.description, active: true, version: 4, draft: assessmentDraft, published: { ...assessmentDraft, id: 2000, status: "PUBLISHED", publishedAt: "2026-08-24T01:00:00Z", version: 1 }, versions: [assessmentDraft] };
  let assessmentAttempt = { id: 4001, assessmentId: 1001, assignmentId: 5001, studentId: 4, status: "IN_PROGRESS", score: null as number | null, maximumScore: null as number | null, recommendedStageId: null as number | null, startedAt: "2026-08-25T04:30:00Z", expiresAt: "2026-08-25T05:00:00Z", remainingSeconds: 1800, submittedAt: null as string | null, version: 0, answers: [] as Array<Record<string, unknown>> };
  let assessmentReviewAttempt = { id: 4002, assessmentId: 1001, assignmentId: 5002, studentId: 5, status: "REVIEW_REQUIRED", score: 5, maximumScore: 15, recommendedStageId: null as number | null, startedAt: "2026-08-25T02:30:00Z", expiresAt: "2026-08-25T03:00:00Z", remainingSeconds: 0, submittedAt: "2026-08-25T03:00:00Z", version: 3, answers: [{ questionId: 3001, selectedOptionId: 3101, textAnswer: null, codeAnswer: null, gradingStatus: "AUTO_GRADED", correct: true, awardedPoints: 5 }, { questionId: 3002, selectedOptionId: null, textAnswer: null, codeAnswer: "def add(a, b):\n    return a + b", gradingStatus: "REVIEW_REQUIRED", correct: null, awardedPoints: null }] };
  const assessmentAssignment = { id: 5001, assessmentId: 1001, assessmentTitle: "Python 기초 진단", assessmentDescription: "Python 핵심 개념의 현재 수준을 확인합니다.", studentId: 4, status: "ASSIGNED", assignedAt: "2026-08-25T04:00:00Z", availableFrom: null, dueAt: null, durationMinutes: 30, questionCount: 2, attemptId: null as number | null, attemptStatus: null as string | null, startedAt: null as string | null, expiresAt: null as string | null, remainingSeconds: 0, version: 0 };
  const messageMutations: { path: string; method: string; body: Record<string, unknown> | null }[] = [];
  let messageTemplates = [
    { id: 1201, code: "HOLIDAY", name: "휴강 안내", content: "{{student}} 학생 휴강 안내입니다.", channel: "TEXT", providerBinding: null, active: true, version: 1 },
    { id: 1202, code: "MSG-ALIMTALK", name: "수업 전 알림톡", content: "{{student}} 학생의 수업이 곧 시작됩니다.", channel: "ALIMTALK", providerBinding: { id: 2201, provider: "PPURIO", channel: "ALIMTALK", providerTemplateId: "KA-LESSON", status: "PENDING", providerRevision: null, lastSyncedAt: "2026-08-25T03:00:00Z", failureCode: null, version: 0 }, active: true, version: 1 },
  ];
  let messageCampaign = { id: 801, idempotencyKey: "existing-campaign", title: "기존 휴강 안내", targetType: "STUDENT", templateName: null as string | null, content: "기존 발송 내용", status: "PARTIALLY_FAILED", recipientCount: 1, sentCount: 0, sentAt: null as string | null, scheduledAt: null as string | null, createdAt: "2026-08-25T06:00:00Z", version: 2, recipients: [{ id: 901, studentId: 4, studentName: "샘플학생01", guardianRelationId: 31, guardianId: 41, guardianName: "김보호", guardianRelationship: "MOTHER", maskedPhone: "010-****-5678", content: "기존 발송 내용", dismissed: false, status: options.messageDeliveryStatus ?? "FAILED", failureReason: "공급자 거절", attemptCount: 1, retryable: true, sentAt: null as string | null, version: 1 }] };
  let contestSequence = 1402;
  let contestRegistrationsFailure = options.contestRegistrationsFailureOnce ?? false;
  let contestCreateStatus = options.contestCreateStatusOnce;
  let contestDeleteStatus = options.contestDeleteStatusOnce;
  let contestSourceCreateStatus = options.contestSourceCreateStatusOnce;
  let contests = [
    { id: 1401, name: "NYPC", organizer: "넥슨", summary: "프로그래밍으로 아이디어를 펼치는 청소년 대회", fit: "문제 해결을 즐기고 알고리즘에 도전하고 싶은 학생", officialUrl: "https://new.nypc.co.kr/ko/", schedule: ["참가 접수 · 2026년 8월 10일(월) 오후 6:00까지", "온라인 예선 · 2026년 8월 22일(토) 오전 10:00"], preparation: ["공식 참가 자격 확인", "기출 문제 풀이", "예선 환경 점검"], status: "PUBLISHED", version: 1, updatedByAccountId: 1, updatedAt: "2026-08-25T01:00:00Z" },
    { id: 1402, name: "KOI 준비반", organizer: "한국정보과학회", summary: "교내 검토 중인 알고리즘 대회 준비 정보", fit: "알고리즘 심화 과정을 수강하는 학생", officialUrl: "https://koi.or.kr/", schedule: ["운영자가 공식 공고를 검토합니다."], preparation: ["담당 강사와 참가 여부 상담"], status: "DRAFT", version: 0, updatedByAccountId: 1, updatedAt: "2026-08-25T01:00:00Z" },
  ];
  let contestSourceSequence = 1501;
  const contestSourceMutations: Array<{ name: string; baseUrl: string; adapterKey: string; parserVersion: string; active: boolean }> = [];
  let contestSources = options.emptyContestSources ? [] : [{ id: 1501, name: "NYPC 공식 공지", baseUrl: "https://new.nypc.co.kr/ko/", allowedHost: "new.nypc.co.kr", adapterKey: "nypc", parserVersion: "nypc-v1", active: true, collectionStatus: "SUCCESS", lastAttemptAt: "2026-08-25T01:00:00Z", lastSuccessAt: "2026-08-25T01:00:00Z", lastFailureCode: null as string | null, version: 1 }];
  let contestCandidates = [{ id: 1601, sourceId: 1501, contestId: 1401, sourceUrl: "https://new.nypc.co.kr/ko/notice/2026", contentHash: "a".repeat(64), parserVersion: "2026.08", collectedAt: "2026-08-26T01:00:00Z", name: "NYPC 2026", organizer: "넥슨", summary: "2026년 청소년 프로그래밍 대회 공식 공고", fit: "문제 해결을 즐기는 청소년", officialUrl: "https://new.nypc.co.kr/ko/notice/2026", schedule: ["참가 접수 · 2026년 8월 10일(월) 오후 6:00까지", "온라인 예선 · 2026년 8월 22일(토) 오전 10:00"], preparation: ["공식 참가 자격 확인", "온라인 예선 환경 점검"], status: "PENDING", reviewedByAccountId: null as number | null, reviewedAt: null as string | null, version: 0 }];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (/\/studio\/units\/\d+\/guide$/.test(path) && request.method() === "GET") {
      return route.fulfill({ json: { version: 0, afterAttempt: false, explanation: "", sampleCode: "", instructorNote: "" } });
    }
    if (path.includes("/operation-logs")) operationPaths.push(request.url());
    if (path.endsWith("/auth/login")) {
      if (options.rejectLogin) return route.fulfill({ status: 401, json: {} });
      accountLoginId = (request.postDataJSON() as { loginId: string }).loginId;
      tokenSequence += 1;
      return route.fulfill({ json: {
        accessToken: `access-${accountLoginId}-${tokenSequence}`,
        refreshToken: `refresh-${accountLoginId}-${tokenSequence}`,
        tokenType: "Bearer",
        expiresIn: 3600,
        passwordChangeRequired: false,
      } });
    }
    if (path.endsWith("/auth/refresh")) {
      refreshCalls += 1;
      if (options.rejectRefresh) return route.fulfill({ status: 401, json: {} });
      const refreshToken = (request.postDataJSON() as { refreshToken: string }).refreshToken;
      accountLoginId = /^refresh-(.+)-\d+$/.exec(refreshToken)?.[1] ?? "young";
      tokenSequence += 1;
      return route.fulfill({ json: {
        accessToken: `access-${accountLoginId}-${tokenSequence}`,
        refreshToken: `refresh-${accountLoginId}-${tokenSequence}`,
        tokenType: "Bearer",
        expiresIn: 3600,
        passwordChangeRequired: false,
      } });
    }
    if (path.endsWith("/auth/logout")) return route.fulfill({ status: 204, body: "" });
    if (path.endsWith("/accounts/me")) {
      if (options.rejectMeForbidden) return route.fulfill({ status: 403, json: {} });
      const role = accountLoginId === "admin" ? "ADMIN" : accountLoginId === "staff" ? "STAFF" : accountLoginId === "sample-student" ? "STUDENT" : "INSTRUCTOR";
      return route.fulfill({ json: {
        id: role === "ADMIN" ? 1 : role === "INSTRUCTOR" ? 2 : 3,
        campusId: 1,
        loginId: accountLoginId,
        displayName: role === "ADMIN" ? "캠퍼스 관리자" : role === "STAFF" ? "운영 직원" : role === "INSTRUCTOR" ? "Young" : "샘플학생01",
        role,
        status: "ACTIVE",
        capabilities: role === "INSTRUCTOR" || role === "STAFF" ? accountCapabilities : [],
        studentId: role === "STUDENT" ? 4 : null,
        active: true,
        locked: false,
        temporaryPassword: false,
      } });
    }
    if (path.endsWith("/dashboard") && request.method() === "GET") {
      if (options.dashboardDelayMs) await new Promise((resolve) => setTimeout(resolve, options.dashboardDelayMs));
      const role = accountLoginId === "admin" ? "ADMIN" : accountLoginId === "staff" ? "STAFF" : accountLoginId === "sample-student" ? "STUDENT" : "INSTRUCTOR";
      if (role === "STUDENT") return route.fulfill({ json: { role, date: "2026-08-25", availableLessonCount: 3, pendingAssessmentCount: 1, classes: [{ sessionId: 46010, classId: 46007, className: "토요 파이썬", courseId: 71, courseName: "Python C1", startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1", instructorName: "Young" }], progress: [{ currentStageId: 91, currentStageName: "C1-1", currentCourseId: 71, currentCourseName: "Python C1", recommendedStageId: null, recommendedStageName: null, recommendedCourseId: null, recommendedCourseName: null, version: 6 }], enrolledCourses: [{ classId: 46007, className: "토요 파이썬", courseId: 71, courseName: "Python C1", lessonCollectionId: 601, lessons: [{ lessonId: 201, title: "객체지향: class와 object" }] }], attendanceNotices: [{ sessionId: 45990, sessionDate: "2026-08-18", className: "토요 파이썬", attendanceStatus: "ABSENT", makeupStatus: "SCHEDULED", makeupDate: "2026-08-29" }] } });
      if (role === "INSTRUCTOR") return route.fulfill({ json: { role, date: "2026-08-25", weekStart: "2026-08-24", weekEnd: "2026-08-30", feedbackTodoCount: 1, classes: [] } });
      return route.fulfill({ json: { role, date: "2026-08-25", classCount: 2, classes: [
        { sessionId: 46025, className: "오전 코딩반", startsAt: "10:00:00", endsAt: "12:00:00", room: "별관" },
        { sessionId: 46026, className: "오후 코딩반", startsAt: "13:00:00", endsAt: "15:00:00", room: null },
      ], rosterCount: 1, checkedAttendanceCount: attendanceStatus === "PRESENT" || attendanceStatus === "LATE" ? 1 : 0, lateCount: attendanceStatus === "LATE" ? 1 : 0, absentCount: attendanceStatus === "ABSENT" ? 1 : 0, notArrivedCount: attendanceStatus === "NOT_ARRIVED" ? 1 : 0, pendingMakeupCount: 2, unconfirmedOperationCount: 1 } });
    }
    if (path.endsWith("/notifications") && request.method() === "GET") {
      const item = { id: 801, category: "OPERATION", title: "운영 기록 확인", body: "다음 수업 전 확인해 주세요.", actionPath: "/operations", readAt: notificationReadAt, createdAt: "2026-08-25T01:00:00Z", version: notificationReadAt ? 2 : 1 };
      const unreadOnly = new URL(request.url()).searchParams.get("unreadOnly") === "true";
      return route.fulfill({ json: { items: unreadOnly && notificationReadAt ? [] : [item], page: 0, size: 20, totalElements: unreadOnly && notificationReadAt ? 0 : 1, totalPages: 1, unreadCount: notificationReadAt ? 0 : 1 } });
    }
    if (path.endsWith("/notifications/801/read") && request.method() === "PUT") {
      notificationReadAt = "2026-08-25T02:00:00Z";
      return route.fulfill({ json: { id: 801, category: "OPERATION", title: "운영 기록 확인", body: "다음 수업 전 확인해 주세요.", actionPath: "/operations", readAt: notificationReadAt, createdAt: "2026-08-25T01:00:00Z", version: 2 } });
    }
    if (path.endsWith("/announcements/kiosk")) return route.fulfill({ json: [] });
    if (path.endsWith("/announcements") && request.method() === "GET") return route.fulfill({ json: announcements });
    if (path.endsWith("/announcements") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      const saved = { id: 902, ...body, publishedAt: "2026-08-25T03:00:00Z", authorAccountId: 1, authorName: "캠퍼스 관리자" };
      announcements = [saved as typeof announcements[number], ...announcements];
      return route.fulfill({ status: 201, json: saved });
    }
    if (path.endsWith("/consultation-leads/assignees")) return route.fulfill({ json: [{ accountId: 2, displayName: "Young", role: "INSTRUCTOR" }, { accountId: 7, displayName: "Julie", role: "INSTRUCTOR" }] });
    if (path.endsWith("/consultation-leads") && request.method() === "GET") {
      const items = counselingLeads.map(item => item.leadId === counselingLead.leadId ? counselingLead : item);
      const statusCounts: Record<string, number> = {};
      for (const item of items) statusCounts[item.status] = (statusCounts[item.status] ?? 0) + 1;
      return route.fulfill({ json: { items, page: 0, size: 100, totalElements: items.length, totalPages: 1, statusCounts } });
    }
    if (path.endsWith("/consultation-leads") && request.method() === "POST") { const body = request.postDataJSON() as Record<string, unknown>; counselingMutations.push(body); const saved = { ...counselingLead, ...body, leadId: 33, maskedPhone: "010-****-9999", interestedCourseName: Number(body.interestedCourseId) === 71 ? "Python C1" : null, recommendedCourseName: Number(body.recommendedCourseId) === 71 ? "Python C1" : null, status: "NEW", version: 0 }; counselingLeads = [saved as typeof counselingLead, ...counselingLeads]; return route.fulfill({ status: 201, json: { lead: saved, notes: [], contacts: [] } }); }
    if (path.endsWith("/consultation-leads/31") && request.method() === "GET") return route.fulfill({ json: { lead: counselingLead, notes: counselingNotes, contacts: counselingContacts } });
    if (path.endsWith("/consultation-leads/32") && request.method() === "GET") return route.fulfill({ json: { lead: counselingLeads.find(lead => lead.leadId === 32), notes: [], contacts: [] } });
    if (path.endsWith("/consultation-leads/33") && request.method() === "GET") return route.fulfill({ json: { lead: counselingLeads[0], notes: [], contacts: [] } });
    if (path.endsWith("/consultation-leads/31/notes") && request.method() === "POST") {
      if (counselingConflict === "note") {
        counselingConflict = false;
        counselingLead = { ...counselingLead, status: "ON_HOLD", version: counselingLead.version + 1 };
        return route.fulfill({ status: 409, json: { code: "LEAD_VERSION_CONFLICT", message: "다른 사용자가 상담 정보를 변경했습니다." } });
      }
      const body = request.postDataJSON() as { content: string }; counselingNotes = [...counselingNotes, { noteId: 42, authorAccountId: 1, authorName: "캠퍼스 관리자", content: body.content, recordedAt: "2026-08-25T02:00:00Z" }]; return route.fulfill({ json: { lead: counselingLead, notes: counselingNotes, contacts: counselingContacts } }); }
    if (path.endsWith("/consultation-leads/31/contacts") && request.method() === "POST") {
      const body = request.postDataJSON();
      counselingLead = { ...counselingLead, version: counselingLead.version + 1,
        [body.purpose === "TRIAL_GUIDE" ? "lastTrialGuideContact" : "lastFollowUpContact"]: { type: body.type, occurredAt: body.occurredAt } };
      counselingContacts.push({ contactId: 51 + counselingContacts.length, authorAccountId: 1, authorName: "캠퍼스 관리자", ...body });
      return route.fulfill({ json: { lead: counselingLead, notes: counselingNotes, contacts: counselingContacts } });
    }
    if (path.endsWith("/consultation-leads/31/status") && request.method() === "PATCH") { if (counselingConflict === true) { counselingConflict = false; return route.fulfill({ status: 409, json: { code: "LEAD_VERSION_CONFLICT", message: "다른 사용자가 상담 정보를 변경했습니다." } }); } const body = request.postDataJSON() as { status: string; nextContactAt: string | null }; counselingLead = { ...counselingLead, status: body.status, nextContactAt: body.nextContactAt, version: counselingLead.version + 1 }; return route.fulfill({ json: { lead: counselingLead, notes: counselingNotes, contacts: counselingContacts } }); }
    if (path.endsWith("/consultation-leads/31/assignment") && request.method() === "PATCH") { const body = request.postDataJSON() as { assigneeAccountId: number | null }; counselingLead = { ...counselingLead, assigneeAccountId: body.assigneeAccountId, assigneeName: body.assigneeAccountId === 7 ? "Julie" : null, version: counselingLead.version + 1 }; return route.fulfill({ json: { lead: counselingLead, notes: counselingNotes, contacts: counselingContacts } }); }
    if (path.endsWith("/consultation-leads/31/conversion") && request.method() === "POST") { counselingLead = { ...counselingLead, status: "CONVERTED", convertedStudentId: 91, version: counselingLead.version + 1 }; return route.fulfill({ json: { leadId: 31, studentId: 91, alreadyConverted: false, version: counselingLead.version, enrollmentId: 92 } }); }
    if (path.endsWith("/assessments/manage") && request.method() === "GET") return route.fulfill({ json: [managedAssessment] });
    const studentAssignmentsMatch = path.match(/\/assessments\/assignments\/students\/(\d+)$/);
    if (studentAssignmentsMatch && request.method() === "GET") return route.fulfill({ json: Number(studentAssignmentsMatch[1]) === 4 ? [{ ...assessmentAssignment, status: "COMPLETED", attemptId: 4001, attemptStatus: "GRADED" }] : [] });
    if (path.endsWith("/assessments/assignments/mine") && request.method() === "GET") return route.fulfill({ json: [assessmentAssignment] });
    if (path.endsWith("/assessments/attempts/reviews") && request.method() === "GET") return route.fulfill({ json: assessmentReviewAttempt.status === "REVIEW_REQUIRED" ? [assessmentReviewAttempt] : [] });
    if (path.endsWith("/assessments") && request.method() === "GET") return route.fulfill({ json: [{ id: 1001, courseId: 71, title: managedAssessment.published.title, description: managedAssessment.published.description }] });
    if (path.endsWith("/assessments/1001") && request.method() === "GET") return route.fulfill({ json: { id: 1001, courseId: 71, title: managedAssessment.published.title, description: managedAssessment.published.description, assessmentVersionId: managedAssessment.published.id, versionNumber: managedAssessment.published.number, durationMinutes: managedAssessment.published.durationMinutes, questions: managedAssessment.published.questions.map(({ referenceAnswer: _referenceAnswer, options: questionOptions, ...question }) => ({ ...question, options: questionOptions.map(({ correct: _correct, ...item }) => item) })) } });
    if (path.endsWith("/assessments/1001/draft") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; assessmentMutations.push({ path, method: request.method(), body });
      assessmentDraft = { ...assessmentDraft, title: String(body.title), description: body.description as string, durationMinutes: Number(body.durationMinutes), version: assessmentDraft.version + 1 };
      managedAssessment = { ...managedAssessment, title: assessmentDraft.title, description: assessmentDraft.description, version: managedAssessment.version + 1, draft: assessmentDraft, versions: [assessmentDraft] };
      return route.fulfill({ json: managedAssessment });
    }
    if (path.endsWith("/assessments/1001/publish") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; assessmentMutations.push({ path, method: request.method(), body });
      const published = { ...assessmentDraft, status: "PUBLISHED", publishedAt: "2026-08-25T04:00:00Z" };
      managedAssessment = { ...managedAssessment, version: managedAssessment.version + 1, draft: null as typeof assessmentDraft | null, published, versions: [published] };
      return route.fulfill({ json: managedAssessment });
    }
    if (path.endsWith("/assessments/1001/attempts") && request.method() === "POST") {
      assessmentAttempt = { ...assessmentAttempt, status: "IN_PROGRESS", score: null, maximumScore: null, submittedAt: null, version: 0, answers: [] };
      Object.assign(assessmentAssignment, { status: "IN_PROGRESS", attemptId: 4001, attemptStatus: "IN_PROGRESS", startedAt: assessmentAttempt.startedAt, expiresAt: assessmentAttempt.expiresAt, remainingSeconds: assessmentAttempt.remainingSeconds });
      return route.fulfill({ status: 201, json: assessmentAttempt });
    }
    if (path.endsWith("/assessments/1001/assignments") && request.method() === "POST") { const body = request.postDataJSON() as Record<string, unknown>; assessmentMutations.push({ path, method: request.method(), body }); return route.fulfill({ json: { ...assessmentAssignment, studentId: body.studentId, status: "ASSIGNED" } }); }
    if (path.endsWith("/assessments/attempts/4001/answer") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; assessmentMutations.push({ path, method: request.method(), body });
      const questionId = Number(body.questionId); const question = assessmentQuestions.find((item) => item.id === questionId)!;
      const answer = { questionId, selectedOptionId: body.selectedOptionId, textAnswer: body.textAnswer, codeAnswer: body.codeAnswer, gradingStatus: question.type === "CODE" ? "PENDING" : "PENDING", correct: null, awardedPoints: null };
      assessmentAttempt = { ...assessmentAttempt, version: assessmentAttempt.version + 1, answers: [...assessmentAttempt.answers.filter((item) => item.questionId !== questionId), answer] };
      return route.fulfill({ json: assessmentAttempt });
    }
    if (path.endsWith("/assessments/attempts/4001") && request.method() === "GET") return route.fulfill({ json: assessmentAttempt });
    if (path.endsWith("/assessments/attempts/4001/submit") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; assessmentMutations.push({ path, method: request.method(), body });
      if (options.assessmentSubmitDelayMs) await new Promise((resolve) => setTimeout(resolve, options.assessmentSubmitDelayMs));
      const submittedAnswers = (body.answers as Array<Record<string, unknown>>).map((answer) => ({ ...answer, gradingStatus: answer.questionId === 3002 ? "REVIEW_REQUIRED" : "AUTO_GRADED", correct: answer.questionId === 3001 ? answer.selectedOptionId === 3101 : null, awardedPoints: answer.questionId === 3001 && answer.selectedOptionId === 3101 ? 5 : answer.questionId === 3001 ? 0 : null }));
      assessmentAttempt = { ...assessmentAttempt, status: "REVIEW_REQUIRED", score: submittedAnswers.reduce((sum, answer) => sum + (Number(answer.awardedPoints) || 0), 0), maximumScore: 15, submittedAt: "2026-08-25T05:00:00Z", version: assessmentAttempt.version + 1, answers: submittedAnswers };
      return route.fulfill({ json: assessmentAttempt });
    }
    if (path.endsWith("/assessments/attempts/4002/answers/3002/review") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; assessmentMutations.push({ path, method: request.method(), body });
      assessmentReviewAttempt = { ...assessmentReviewAttempt, status: "GRADED", score: 13, recommendedStageId: 91, version: assessmentReviewAttempt.version + 1, answers: assessmentReviewAttempt.answers.map((answer) => answer.questionId === 3002 ? { ...answer, gradingStatus: "MANUALLY_GRADED", correct: body.correct, awardedPoints: body.awardedPoints } : answer) };
      return route.fulfill({ json: assessmentReviewAttempt });
    }
    if (path.endsWith("/messages/status-summary")) return route.fulfill({ json: { needsConfirmationCount: 0, failedCount: options.countMessageFailures ? messageCampaign.recipients.filter(item => item.status === "FAILED" && !item.dismissed).length : 0, practiceMode: true, smsStub: true, alimtalkStub: true, senderNumberConfigured: false, kakaoChannelConfigured: false } });
    if (path.endsWith("/messages/templates") && request.method() === "GET") return options.messageTemplateFailure ? route.fulfill({ status: 503, json: { message: "템플릿 서비스 점검 중" } }) : route.fulfill({ json: messageTemplates });
    if (path.endsWith("/messages/templates") && request.method() === "POST") { const body = request.postDataJSON() as Record<string, unknown>; messageMutations.push({ path, method: request.method(), body }); const saved = { id: 1203, code: "MSG-AUTO123", name: String(body.name), content: String(body.content), channel: String(body.channel), providerBinding: null, active: true, version: 0 }; messageTemplates = [...messageTemplates, saved]; return route.fulfill({ status: 201, json: saved }); }
    if (path.endsWith("/messages") && request.method() === "GET") return route.fulfill({ json: { content: [messageCampaign], page: 0, size: 20, totalElements: 1, totalPages: 1 } });
    if (path.endsWith("/messages/bulk") && request.method() === "POST") { const body = request.postDataJSON() as Record<string, unknown>; messageMutations.push({ path, method: request.method(), body }); messageCampaign = { ...messageCampaign, id: 802, idempotencyKey: String(body.idempotencyKey), title: String(body.title), content: String(body.content), status: "SENDING", version: 0, createdAt: "2026-08-25T08:00:00Z", recipients: [{ ...messageCampaign.recipients[0], id: 902, content: String(body.content), status: "PENDING", failureReason: null, attemptCount: 0, retryable: false, version: 0 }] }; return route.fulfill({ status: 202, json: messageCampaign }); }
    if (path.endsWith(`/messages/${messageCampaign.id}`) && request.method() === "GET") { if (messageCampaign.status === "SENDING") messageCampaign = { ...messageCampaign, status: "COMPLETED", sentCount: 1, sentAt: "2026-08-25T08:01:00Z", version: messageCampaign.version + 1, recipients: messageCampaign.recipients.map((item) => ({ ...item, status: "SENT", sentAt: "2026-08-25T08:01:00Z", attemptCount: 1, retryable: false, version: item.version + 1 })) }; return route.fulfill({ json: messageCampaign }); }
    if (path.endsWith("/messages/deliveries/901/dismissal") && request.method() === "PUT") {
      const params = new URL(request.url()).searchParams;
      const delivery = messageCampaign.recipients[0];
      if (delivery.status !== "FAILED" || String(delivery.version) !== params.get("version")) return route.fulfill({ status: 409 });
      delivery.dismissed = params.get("dismissed") === "true";
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith("/messages/deliveries/901/retry") && request.method() === "POST") { messageMutations.push({ path, method: request.method(), body: null }); const delivery = { ...messageCampaign.recipients[0], status: "PENDING", failureReason: null, retryable: false, attemptCount: 2, version: 2 }; messageCampaign = { ...messageCampaign, status: "SENDING", recipients: [delivery], version: messageCampaign.version + 1 }; return route.fulfill({ json: delivery }); }
    if (path.endsWith("/academic/courses") && request.method() === "GET") {
      curriculumCourseQueries.push(request.url());
      if (curriculumListFailure) { curriculumListFailure = false; return route.fulfill({ status: 500, json: {} }); }
      if (curriculumRefetchFailure) { curriculumRefetchFailure = false; return route.fulfill({ status: 500, json: {} }); }
      return route.fulfill({ json: options.emptyCurriculum ? [] : options.includeSecondCurriculumCourse ? [curriculumCourse, secondCurriculumCourse] : [curriculumCourse] });
    }
    if (path.endsWith("/academic/courses/71") && request.method() === "PUT") {
      if (curriculumMutationStatus) { const status = curriculumMutationStatus; curriculumMutationStatus = undefined; return route.fulfill({ status, json: { message: status === 409 ? "다른 관리자가 먼저 수정했습니다." : status === 404 ? "과정을 찾을 수 없습니다." : "권한이 없습니다." } }); }
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); curriculumCourse = { ...curriculumCourse, ...body, version: curriculumCourse.version + 1 } as typeof curriculumCourse; curriculumRefetchFailure = options.curriculumRefetchFailureOnce ?? false; return route.fulfill({ json: curriculumCourse });
    }
    if (/\/academic\/courses\/\d+\/lesson-collections$/.test(path)) {
      if (request.method() === "PUT") {
        const body = request.postDataJSON(); curriculumMutations.push({ path, body });
        courseLessonLinks = body.links; curriculumCourse = { ...curriculumCourse, version: curriculumCourse.version + 1 };
      }
      return route.fulfill({ json: { courseId: 71, classId: null, version: curriculumCourse.version, links: courseLessonLinks.map((item, index) => ({ ...item, title: lessonCollection.title, published: lessonCollection.published, sequence: index + 1, classOpened: false, openedClassIds: [], openedClasses: [], chapterCount: lessonCollection.items.length })) } });
    }
    // BE #423 과정 연결 개요와 교안 기준 연결입니다. 이 fixture의 과정 71과 교안 601에서 계산합니다.
    if (path.endsWith("/academic/lesson-link-overview") && request.method() === "GET") {
      const contradictions = courseLessonLinks.filter(link => link.studentDefault && !lessonCollection.published).length;
      return route.fulfill({ json: { items: curriculumCourse.status === "INACTIVE" ? [] : [{ courseId: 71, courseName: curriculumCourse.name, track: null, linkCount: courseLessonLinks.length, contradictionCount: contradictions }] } });
    }
    if (path.endsWith("/lesson-collections/601/course-links") && request.method() === "GET") {
      const link = courseLessonLinks.find(item => item.collectionId === 601);
      return route.fulfill({ json: { collectionId: 601, items: link ? [{ courseId: 71, courseName: curriculumCourse.name, track: null, sequence: courseLessonLinks.indexOf(link) + 1, studentDefault: link.studentDefault, openedClasses: [] }] : [] } });
    }
    if (path.endsWith("/academic/courses/71") && request.method() === "DELETE") { curriculumCourse = { ...curriculumCourse, status: "INACTIVE", version: curriculumCourse.version + 1 }; return route.fulfill({ status: 204, body: "" }); }
    if (path.endsWith("/learning-paths/programs/default")) {
      if (request.method() === "GET") return route.fulfill({ json: defaultProgram });
      const body = request.postDataJSON() as { programId: number | null; version: number };
      if (body.version !== defaultProgram.version) return route.fulfill({ status: 409, json: { message: "기본 로드맵이 변경되었습니다." } });
      curriculumMutations.push({ path, body });
      defaultProgram = { programId: body.programId, version: defaultProgram.version + 1 };
      return route.fulfill({ json: defaultProgram });
    }
    if (path.endsWith("/learning-paths/programs") && request.method() === "GET") return route.fulfill({ json: options.emptyCurriculum ? [] : curriculumPrograms() });
    if (path.endsWith("/learning-paths/programs") && request.method() === "POST") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); curriculumProgram = { id: 62, name: String(body.name), description: String(body.description), order: Number(body.order), version: 0 }; return route.fulfill({ status: 201, json: { ...curriculumProgram, tracks: [] } }); }
    if (path.endsWith("/learning-paths/programs/61") && request.method() === "PUT") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); curriculumProgram = { ...curriculumProgram, name: String(body.name), description: String(body.description), order: Number(body.order), version: curriculumProgram.version + 1 }; return route.fulfill({ json: { ...curriculumProgram, tracks: curriculumTracks } }); }
    if (path.endsWith("/learning-paths/programs/61") && request.method() === "DELETE") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); return route.fulfill({ status: 204, body: "" }); }
    if (path.endsWith("/learning-paths/programs/order") && request.method() === "PUT") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); return route.fulfill({ json: [{ ...curriculumProgram, tracks: curriculumTracks }] }); }
    if (path.endsWith("/learning-paths/programs/61/tracks/order") && request.method() === "PUT") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const items = body.items as { id: number }[]; curriculumTracks = items.map((item, order) => ({ ...curriculumTracks.find((track) => track.id === item.id)!, order })); return route.fulfill({ json: curriculumTracks }); }
    if (path.endsWith("/learning-paths/programs/61/tracks/81") && request.method() === "DELETE") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); curriculumTracks = curriculumTracks.filter((track) => track.id !== 81); return route.fulfill({ status: 204, body: "" }); }
    if (path.endsWith("/learning-paths/programs/61/tracks") && request.method() === "POST") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const saved = { id: 83, name: String(body.name), description: String(body.description), order: Number(body.order), style: String(body.style), version: 0, nextTracks: [], stages: [] }; curriculumTracks = [...curriculumTracks, saved].sort((left, right) => left.order - right.order); return route.fulfill({ status: 201, json: saved }); }
    if (path.endsWith("/learning-paths/programs/61/tracks/81") && request.method() === "PUT") { if (curriculumBranchConflict) { curriculumBranchConflict = false; return route.fulfill({ status: 400, json: { message: "순환 경로는 연결할 수 없습니다." } }); } const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const nextIds = body.nextTrackIds as number[]; const saved = { ...curriculumTracks[0], name: String(body.name), description: String(body.description), order: Number(body.order), style: String(body.style), version: curriculumTracks[0].version + 1, nextTracks: nextIds.map((id) => ({ id, name: curriculumTracks.find((track) => track.id === id)?.name ?? "트랙" })) }; curriculumTracks = [saved, curriculumTracks[1]]; return route.fulfill({ json: saved }); }
    if (path.endsWith("/learning-paths/programs/61/tracks/81/stages/91") && request.method() === "PUT") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const saved = { ...curriculumTracks[0].stages[0], courseId: Number(body.courseId), courseName: Number(body.courseId) === 72 ? "Python C2" : "Python C1", description: String(body.description), sequence: Number(body.sequence), version: curriculumTracks[0].stages[0].version + 1 }; curriculumTracks = [{ ...curriculumTracks[0], stages: curriculumTracks[0].stages.map((item) => item.id === saved.id ? saved : item) }, curriculumTracks[1]]; return route.fulfill({ json: saved }); }
    if (path.endsWith("/learning-paths/programs/61/tracks/81/stages/91") && request.method() === "DELETE") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); curriculumTracks = curriculumTracks.map((track) => track.id === 81 ? { ...track, stages: track.stages.filter((stage) => stage.id !== 91) } : track); return route.fulfill({ status: 204, body: "" }); }
    if (path.endsWith("/learning-paths/programs/61/tracks/81/stages") && request.method() === "POST") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const saved = { id: 94, courseId: Number(body.courseId), courseName: Number(body.courseId) === 72 ? "Python C2" : "Python C1", description: String(body.description), sequence: Number(body.sequence), version: 0 }; curriculumTracks = curriculumTracks.map((track) => track.id === 81 ? { ...track, stages: [...track.stages, saved].sort((left, right) => left.sequence - right.sequence) } : track); return route.fulfill({ status: 201, json: saved }); }
    if (path.endsWith("/learning-paths/programs/61/tracks/81/stages/order") && request.method() === "PUT") { const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const items = body.items as { id: number }[]; const saved = items.map((item, index) => ({ ...curriculumTracks[0].stages.find((stage) => stage.id === item.id)!, sequence: index + 1 })); curriculumTracks = [{ ...curriculumTracks[0], stages: saved }, curriculumTracks[1]]; return route.fulfill({ json: saved }); }
    if (path.endsWith("/learning-paths") && request.method() === "GET") return route.fulfill({ json: curriculumTracks });
    if (path.endsWith("/learning-paths/tracks/order") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const items = body.items as { id: number }[]; curriculumTracks = items.map((item, order) => ({ ...curriculumTracks.find((track) => track.id === item.id)!, order })); return route.fulfill({ json: curriculumTracks });
    }
    if (path.endsWith("/learning-paths/tracks/81") && request.method() === "DELETE") {
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); curriculumTracks = curriculumTracks.filter((track) => track.id !== 81); return route.fulfill({ status: 204, body: "" });
    }
    if (path.endsWith("/learning-paths/tracks") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const saved = { id: 83, name: String(body.name), description: String(body.description), order: Number(body.order), style: String(body.style), version: 0, nextTracks: [], stages: [] }; curriculumTracks = [...curriculumTracks, saved].sort((left, right) => left.order - right.order); return route.fulfill({ status: 201, json: saved });
    }
    if (path.endsWith("/learning-paths/tracks/81") && request.method() === "PUT") {
      if (curriculumBranchConflict) { curriculumBranchConflict = false; return route.fulfill({ status: 400, json: { message: "순환 경로는 연결할 수 없습니다." } }); }
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const nextIds = body.nextTrackIds as number[]; const saved = { ...curriculumTracks[0], name: String(body.name), description: String(body.description), order: Number(body.order), style: String(body.style), version: curriculumTracks[0].version + 1, nextTracks: nextIds.map((id) => ({ id, name: curriculumTracks.find((track) => track.id === id)?.name ?? "트랙" })) }; curriculumTracks = [saved, curriculumTracks[1]]; return route.fulfill({ json: saved });
    }
    if (path.endsWith("/learning-paths/tracks/81/stages/91") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const saved = { ...curriculumTracks[0].stages[0], courseId: Number(body.courseId), courseName: Number(body.courseId) === 72 ? "Python C2" : "Python C1", code: String(body.code), description: String(body.description), sequence: Number(body.sequence), version: curriculumTracks[0].stages[0].version + 1 }; curriculumTracks = [{ ...curriculumTracks[0], stages: curriculumTracks[0].stages.map((item) => item.id === saved.id ? saved : item) }, curriculumTracks[1]]; return route.fulfill({ json: saved });
    }
    if (path.endsWith("/learning-paths/tracks/81/stages/91") && request.method() === "DELETE") {
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); curriculumTracks = curriculumTracks.map((track) => track.id === 81 ? { ...track, stages: track.stages.filter((stage) => stage.id !== 91) } : track); return route.fulfill({ status: 204, body: "" });
    }
    if (path.endsWith("/learning-paths/tracks/81/stages") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; curriculumMutations.push({ path, body }); const saved = { id: 94, courseId: Number(body.courseId), courseName: Number(body.courseId) === 72 ? "Python C2" : "Python C1", code: String(body.code), description: String(body.description), sequence: Number(body.sequence), version: 0 }; curriculumTracks = curriculumTracks.map((track) => track.id === 81 ? { ...track, stages: [...track.stages, saved].sort((left, right) => left.sequence - right.sequence) } : track); return route.fulfill({ status: 201, json: saved });
    }
    const progressGetMatch = path.match(/\/learning-paths\/students\/(4|5)$/);
    if (progressGetMatch && request.method() === "GET") { if (options.progressGetDelayMs) await new Promise((resolve) => setTimeout(resolve, options.progressGetDelayMs)); return route.fulfill({ json: progressGetMatch[1] === "4" ? learningProgress : secondLearningProgress }); }
    if (path.endsWith("/learning-paths/students/4/current-stage") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      if (options.progressMutationDelayMs) await new Promise((resolve) => setTimeout(resolve, options.progressMutationDelayMs));
      if (progressConflict) { progressConflict = false; learningProgress = { ...learningProgress, version: learningProgress.version + 1 }; return route.fulfill({ status: 409, json: { message: "다른 선생님이 먼저 단계를 변경했습니다." } }); }
      curriculumMutations.push({ path, body });
      const stageId = Number(body.stageId); const track = curriculumPrograms().flatMap((program) => program.tracks).find((item) => item.stages.some((stage) => stage.id === stageId)); const stageItem = track?.stages.find((stage) => stage.id === stageId);
      learningProgress = { ...learningProgress, currentStage: stageItem && track ? { id: stageItem.id, trackId: track.id, trackName: track.name, courseId: stageItem.courseId, courseName: stageItem.courseName } : learningProgress.currentStage, version: learningProgress.version + 1, programs: studentPrograms(stageId) };
      return route.fulfill({ json: learningProgress });
    }
    if (path.endsWith("/lesson-collections/summary") && request.method() === "GET") {
      // BE #423 교안 목록 요약. 이 fixture의 교안 601 상태에서 계산합니다.
      const search = new URL(request.url()).searchParams;
      const chapters = lessonCollection.items.map(item => item.lessonId === secondLessonRecord.id ? secondLessonRecord : lessonRecord).filter(lesson => !deletedLessonIds.has(lesson.id));
      const contradiction = !lessonCollection.published && courseLessonLinks.some(link => link.collectionId === 601 && link.studentDefault);
      const linked = courseLessonLinks.some(link => link.collectionId === 601);
      const item = { collectionId: 601, title: lessonCollection.title, published: lessonCollection.published, chapterCount: chapters.length, unitCount: chapters.reduce((sum, lesson) => sum + (lesson.units?.length ?? 0), 0), updatedAt: "2026-12-06T09:00:00+09:00",
        courseLinks: { count: linked ? 1 : 0, first: linked ? { courseId: 71, courseName: curriculumCourse.name } : null },
        visibility: { studentDefaultLinkCount: courseLessonLinks.filter(link => link.collectionId === 601 && link.studentDefault).length, openedClassCount: 0, contradiction },
        learningStudentCount: 0, pendingReviewCount: 0 };
      const status = search.get("status") ?? "ALL"; const query = (search.get("query") ?? "").trim(); const courseId = search.get("courseId");
      // 실제 BE MINE 조건: 로그인 강사가 담당한 반의 과정에 연결된 교안만입니다. 강사의 기본 범위입니다.
      const scope = search.get("scope") ?? (accountLoginId === "young" ? "MINE" : "ALL");
      const actorAccountId = accountLoginId === "young" ? 2 : null;
      const mine = linked && actorAccountId !== null && [scheduleClass, ...instructorClassCandidates].some(item => item.courseId === 71 && item.instructorId === actorAccountId);
      const matches = !lessonCollectionDeleted && (scope !== "MINE" || mine) && (!query || item.title.includes(query)) && (!courseId || (linked && courseId === "71"))
        && (status === "ALL" || (status === "PUBLISHED" && item.published) || (status === "DRAFT" && !item.published) || (status === "ATTENTION" && (contradiction || item.chapterCount === 0)));
      const content = matches ? [item] : [];
      return route.fulfill({ json: { content, page: 0, size: Number(search.get("size") ?? 20), totalElements: content.length, totalPages: content.length ? 1 : 0,
        attention: { pendingReviewCount: 0, pendingReviewCollectionCount: 0, pendingReviewStudentCount: 0, contradictionLinkCount: lessonCollectionDeleted || !contradiction ? 0 : 1, emptyCollectionCount: !lessonCollectionDeleted && item.chapterCount === 0 ? 1 : 0 } } });
    }
    if (path.endsWith("/lesson-collections/601/learning/summary") && request.method() === "GET") {
      // BE #423 학습 현황 요약. 기본 fixture에는 학습 기록이 없습니다. 학습 장면은 mockLearningSummary로 덮어씁니다.
      const chapters = lessonCollection.items.filter(item => !deletedLessonIds.has(item.lessonId)).map((item, index) => ({ chapterId: item.lessonId, sequence: index + 1, title: item.title, unitCount: 0, practiceCount: 0, quizCount: 0, published: item.audience === "STUDENT", completionRate: 0, pendingReviewCount: 0 }));
      return route.fulfill({ json: { totals: { targetStudentCount: 0, unitCompletionRate: 0, learningStudentCount: 0, notStartedCount: 0, pendingReviewCount: 0 }, chapters, students: { content: [], page: 0, size: 1, totalElements: 0, totalPages: 0 }, attentionStudents: { content: [], totalElements: 0 } } });
    }
    if (path.endsWith("/lesson-review-queue") && request.method() === "GET") {
      return route.fulfill({ json: { content: [], page: 0, size: 1, totalElements: 0, totalPages: 0 } });
    }
    if (path.endsWith("/lesson-collections") && request.method() === "GET") {
      const visibleCollection = accountLoginId === "sample-student" ? { ...lessonCollection, items: lessonCollection.items.map((item) => ({ ...item, audience: "STUDENT" })) } : lessonCollection;
      return route.fulfill({ json: { content: lessonCollectionDeleted ? [] : [visibleCollection], page: 0, size: 100, totalElements: lessonCollectionDeleted ? 0 : 1, totalPages: 1 } });
    }
    if (path.endsWith("/lesson-collections") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      lessonCollectionMutations.push(body);
      return route.fulfill({ status: 201, json: { ...body, id: 602, courseId: null, published: false, version: 0, items: [] } });
    }
    if (path.endsWith("/lesson-collections/601/publication") && request.method() === "PUT") {
      const body = request.postDataJSON();
      if (body.version !== lessonCollection.version) return route.fulfill({ status: 409, json: { message: "교안이 변경되었습니다." } });
      lessonCollection = { ...lessonCollection, allStudents: body.allStudents, published: body.published, version: lessonCollection.version + 1 };
      lessonCollectionMutations.push(body);
      return route.fulfill({ json: lessonCollection });
    }
    const deleteChapterMatch = path.match(/\/lesson-collections\/601\/chapters\/(\d+)$/);
    if (deleteChapterMatch && request.method() === "DELETE") {
      if (lessonDeletionConflict) {
        lessonDeletionConflict = false;
        lessonCollection = { ...lessonCollection, version: lessonCollection.version + 1 };
        lessonRecord = { ...lessonRecord, version: lessonRecord.version + 1 };
        return route.fulfill({ status: 409, json: {} });
      }
      const params = new URL(request.url()).searchParams;
      const id = Number(deleteChapterMatch[1]);
      const chapter = [lessonRecord, secondLessonRecord, ...createdLessons].find(item => item.id === id);
      if (!chapter || !lessonCollection.items.some(item => item.lessonId === id)) return route.fulfill({ status: 404, json: {} });
      if (Number(params.get("version")) !== lessonCollection.version || Number(params.get("lessonVersion")) !== chapter.version) return route.fulfill({ status: 409, json: {} });
      lessonDeletions.push(request.url()); deletedLessonIds.add(id);
      lessonCollection = { ...lessonCollection, version: lessonCollection.version + 1, items: lessonCollection.items.filter(item => item.lessonId !== id).map((item, index) => ({ ...item, sequence: index + 1 })) };
      return route.fulfill({ json: lessonCollection });
    }
    if (path.endsWith("/lesson-collections/601") && request.method() === "DELETE") {
      if (Number(new URL(request.url()).searchParams.get("version")) !== lessonCollection.version) return route.fulfill({ status: 409, json: {} });
      if (lessonCollection.published && lessonCollection.items.length) return route.fulfill({ status: 400, json: { code: "COLLECTION_PUBLISHED", message: "교안을 비공개로 전환한 뒤 삭제해 주세요." } });
      lessonCollection.items.forEach(item => deletedLessonIds.add(item.lessonId));
      lessonDeletions.push(request.url()); lessonCollectionDeleted = true;
      courseLessonLinks = courseLessonLinks.filter(item => item.collectionId !== 601);
      curriculumCourse = { ...curriculumCourse, version: curriculumCourse.version + 1 };
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith("/lesson-collections/601") && request.method() === "GET") return route.fulfill({ json: lessonCollection });
    if (/\/lessons\/\d+\/units\/\d+\/activity$/.test(path) && request.method() === "PUT") return route.fulfill({ status: 204 });
    if (/\/lessons\/\d+\/units\/\d+\/visit$/.test(path)) return route.fulfill({ status: 200 });
    if (path.endsWith("/lesson-collections/601/class-assignments") && request.method() === "GET") {
      return route.fulfill({ json: { collectionId: 601, courseId: 71, version: lessonCollection.version, classIds: collectionClassIds, partialClassIds: partialCollectionClassIds } });
    }
    if (path.endsWith("/lesson-collections/601/class-assignments") && request.method() === "PUT") {
      const body = request.postDataJSON() as { classIds: number[]; version: number };
      collectionClassIds = body.classIds;
      partialCollectionClassIds = [];
      lessonCollection = { ...lessonCollection, version: lessonCollection.version + 1 };
      classLessonAssignmentMutations.push({ path, body });
      return route.fulfill({ json: { collectionId: 601, courseId: 71, version: lessonCollection.version, classIds: collectionClassIds, partialClassIds: [] } });
    }
    if (path.endsWith("/lesson-collections/601/chapters") && request.method() === "POST") {
      const body = request.postDataJSON() as { version: number; lesson: Record<string, unknown> };
      if (body.version !== lessonCollection.version) return route.fulfill({ status: 409, json: { message: "교안 목차가 변경되었습니다." } });
      const draft = body.lesson;
      const saved = { ...draft, id: 202 + createdLessons.length, courseId: null, version: 0, units: (draft.units as Array<Record<string, unknown>>).map((unit, index) => ({ ...unit, id: 405 + createdLessons.length * 100 + index, content: null, attachments: unit.attachments ?? [] })) } as typeof lessonRecord;
      createdLessons.push(saved);
      lessonMutations.push(draft);
      lessonCollectionMutations.push({ version: body.version, lessonIds: [...lessonCollection.items.map((item) => item.lessonId), saved.id] });
      lessonCollection = { ...lessonCollection, version: lessonCollection.version + 1, items: [...lessonCollection.items, { id: 702, sequence: lessonCollection.items.length + 1, lessonId: saved.id, title: saved.title, audience: saved.audience }] };
      return route.fulfill({ status: 201, json: { lesson: saved, collection: lessonCollection } });
    }
    if (path.endsWith("/lesson-collections/601") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      lessonCollectionMutations.push(body);
      const lessonIds = body.lessonIds as number[];
      const availableLessons = [lessonRecord, ...createdLessons];
      lessonCollection = {
        ...lessonCollection,
        title: String(body.title),
        summary: String(body.summary),
        displayOrder: Number(body.displayOrder),
        items: lessonIds.map((lessonId, index) => {
          const existing = lessonCollection.items.find((item) => item.lessonId === lessonId);
          const lesson = availableLessons.find((item) => item.id === lessonId)!;
          return existing ? { ...existing, sequence: index + 1 } : { id: 702 + index, sequence: index + 1, lessonId, title: lesson.title, audience: lesson.audience };
        }),
        version: lessonCollection.version + 1,
      };
      return route.fulfill({ json: lessonCollection });
    }
    if (/\/lesson-tutoring\/lessons\/\d+\/students$/.test(path) && request.method() === "GET") {
      return route.fulfill({ json: options.tutoringStudents ?? [
        { studentId: 4, name: "샘플학생01", grade: "초5" },
        ...(options.includeSecondStudent ? [{ studentId: 5, name: "이서윤", grade: "초5" }] : []),
      ] });
    }
    if (path.endsWith("/lesson-tutoring/sessions") && request.method() === "GET") {
      return route.fulfill({ json: [] });
    }
    if (path.endsWith("/lesson-attachment-uploads") && request.method() === "POST") {
      const body = request.postDataJSON() as { originalFileName: string; contentType: string; sizeBytes: number };
      const id = ++lessonUploadSequence;
      lessonUploadMetadata.set(id, body);
      lessonUploadRequests.push({ id, method: "CREATE" });
      return route.fulfill({ status: 201, json: {
        id,
        ...body,
        status: "PENDING",
        uploadUrl: `${new URL(request.url()).origin}/api/v1/lesson-attachment-upload-targets/${id}`,
        uploadMethod: "PUT",
        requiredHeaders: { "Content-Type": body.contentType },
        expiresAt: "2026-08-27T01:15:00Z",
      } });
    }
    const uploadTargetMatch = path.match(/\/lesson-attachment-upload-targets\/(\d+)$/);
    if (uploadTargetMatch && request.method() === "PUT") {
      if (options.lessonUploadDelayMs) await new Promise((resolve) => setTimeout(resolve, options.lessonUploadDelayMs));
      if (lessonUploadFailure) { lessonUploadFailure = false; return route.fulfill({ status: 503, body: "" }); }
      lessonUploadRequests.push({ id: Number(uploadTargetMatch[1]), method: "UPLOAD" });
      return route.fulfill({ status: 200, body: "" });
    }
    const uploadCompleteMatch = path.match(/\/lesson-attachment-uploads\/(\d+)\/complete$/);
    if (uploadCompleteMatch && request.method() === "POST") {
      const id = Number(uploadCompleteMatch[1]);
      lessonUploadRequests.push({ id, method: "COMPLETE" });
      return route.fulfill({ json: {
        id,
        ...lessonUploadMetadata.get(id),
        status: "COMPLETED",
        uploadUrl: null,
        uploadMethod: null,
        requiredHeaders: {},
        expiresAt: "2026-08-27T01:15:00Z",
      } });
    }
    if (path.endsWith("/lesson-code-runtimes") && request.method() === "GET") {
      return route.fulfill({ json: [
        { version: "2026-09-01", language: "python", mode: "execution", available: true, failureCode: null, limits: { timeoutMs: 2000 } },
        { version: "2026-09-01", language: "javascript", mode: "execution", available: !options.javascriptRuntimeUnavailable, failureCode: options.javascriptRuntimeUnavailable ? "RUNTIME_NOT_CONFIGURED" : null, limits: { timeoutMs: 2000 } },
        { version: "2026-09-01", language: "typescript", mode: "execution", available: true, failureCode: null, limits: { timeoutMs: 2000 } },
        { version: "2026-09-01", language: "html", mode: "preview", available: true, failureCode: null, limits: { maxCodeBytes: 65536 } },
        { version: "2026-09-01", language: "css", mode: "preview", available: true, failureCode: null, limits: { maxCodeBytes: 65536 } },
      ] });
    }
    if (path.endsWith("/lessons") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      lessonMutations.push(body);
      const units = body.units as Array<Record<string, unknown>>;
      const saved = {
        ...body,
        id: 202,
        courseId: null,
        version: 0,
        units: units.map((unit, index) => ({ ...unit, id: 405 + index, content: null, attachments: unit.attachments ?? [] })),
      } as typeof lessonRecord;
      createdLessons.push(saved);
      return route.fulfill({ status: 201, json: saved });
    }
    if (path.endsWith("/lessons") && request.method() === "GET") {
      if (lessonListFailure) { lessonListFailure = false; return route.fulfill({ status: 500, json: {} }); }
      const visible = [accountLoginId === "sample-student" ? { ...lessonRecord, audience: "STUDENT", units: lessonRecord.units.map(({ gradingRules: _gradingRules, ...unit }) => unit) } : lessonRecord, ...(options.includeSecondLessonChapter ? [secondLessonRecord] : []), ...createdLessons].filter(item => !deletedLessonIds.has(item.id));
      return route.fulfill({ json: { content: visible, page: 0, size: 100, totalElements: visible.length, totalPages: visible.length ? 1 : 0 } });
    }
    if (path.endsWith("/lessons/class-assignments/46007") && request.method() === "GET") {
      return route.fulfill({ json: { classId: 46007, courseId: 71, lessonIds: classLessonIds } });
    }
    if (path.endsWith("/lessons/class-assignments/46007") && request.method() === "PUT") {
      const body = request.postDataJSON() as { lessonIds: number[] };
      classLessonIds = body.lessonIds;
      classLessonAssignmentMutations.push({ path, body });
      lessonRecord = { ...lessonRecord, classIds: classLessonIds.includes(lessonRecord.id) ? [46007] : [] };
      return route.fulfill({ json: { classId: 46007, courseId: 71, lessonIds: classLessonIds } });
    }
    if (path.endsWith("/lessons/my-learning") && request.method() === "GET") {
      // BE #423 5번. fixture 진도에서 교안 601의 상태와 이어서 학습 위치를 계산합니다.
      if (lessonCollectionDeleted) return route.fulfill({ json: { continue: null, collections: [] } });
      const chapters = lessonCollection.items.map(item => ({ lessonId: item.lessonId, title: item.title, units: item.lessonId === 202 ? secondLessonUnitProgress : lessonUnitProgress }));
      const units = chapters.flatMap(chapter => chapter.units.map(unit => ({ ...unit, chapter })));
      const completed = units.filter(unit => unit.completedAt).length;
      const visited = units.some(unit => unit.completedAt || unit.attemptCount > 0);
      const state = !visited ? "NOT_STARTED" : completed === units.length ? "DONE" : "IN_PROGRESS";
      const next = state === "IN_PROGRESS" ? units.find(unit => !unit.completedAt) : undefined;
      const lastLearnedAt = units.map(unit => unit.completedAt).filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
      return route.fulfill({ json: {
        continue: next ? { collectionId: lessonCollection.id, collectionTitle: lessonCollection.title, lessonId: next.chapter.lessonId, chapterTitle: next.chapter.title, unitId: next.unitId, unitSequence: next.sequence, unitTitle: next.unitId === 402 ? "생성자와 self" : `${next.sequence}쪽`, completedUnitCount: completed, totalUnitCount: units.length } : null,
        collections: [{ collectionId: lessonCollection.id, title: lessonCollection.title, state, completedUnitCount: completed, totalUnitCount: units.length,
          completedChapterCount: chapters.filter(chapter => chapter.units.length > 0 && chapter.units.every(unit => unit.completedAt)).length, totalChapterCount: chapters.length, lastLearnedAt }],
      } });
    }
    if (path.endsWith("/lessons/progress-summary") && request.method() === "GET") {
      const chapters = [{lessonId: 201, units: lessonUnitProgress}, {lessonId: 202, units: secondLessonUnitProgress}];
      return route.fulfill({json: chapters.map(chapter => ({
        lessonId: chapter.lessonId,
        units: chapter.units.map(unit => ({
          unitId: unit.unitId, visitedAt: null, completedAt: unit.completedAt,
          finalResult: unit.finalResult, completedBySubmission: unit.completionType === "SUBMISSION" && Boolean(unit.completedAt),
          answerStatuses: [], graded: true, score: null,
        })),
      }))});
    }
    if (path.endsWith("/lessons/201/progress") && request.method() === "GET") {
      return route.fulfill({ json: { lessonId: 201, units: lessonUnitProgress.map(unit => ({ ...unit, guideAvailable: unit.attemptCount > 0 })) } });
    }
    if (path.endsWith("/lessons/202/progress") && request.method() === "GET") {
      return route.fulfill({ json: { lessonId: 202, units: secondLessonUnitProgress } });
    }
    const lessonSubmissionMatch = path.match(/\/lessons\/201\/units\/(\d+)\/submissions$/);
    if (lessonSubmissionMatch && request.method() === "POST") {
      const unitId = Number(lessonSubmissionMatch[1]);
      const body = request.postDataJSON() as { submissionId: string; code: string };
      const correct = body.code.includes("print(Student)");
      lessonUnitProgress = lessonUnitProgress.map((unit, index) => unit.unitId === unitId ? { ...unit, attemptCount: unit.attemptCount + 1, finalResult: correct ? "CORRECT" : "INCORRECT", completedAt: correct ? "2026-09-10T01:00:00Z" : null } : correct && index === 1 ? { ...unit, canProceed: true } : unit);
      return route.fulfill({ json: { submissionId: body.submissionId, unitId, attemptCount: lessonUnitProgress[0].attemptCount, executionSuccess: true, correct, message: correct ? "정답입니다." : "아직 정답이 아닙니다.", output: correct ? "<class '__main__.Student'>\n" : "hello\n", submittedAt: "2026-09-10T01:00:00Z", completedAt: correct ? "2026-09-10T01:00:00Z" : null, nextUnitAvailable: correct } });
    }
    const lessonCompletionMatch = path.match(/\/lessons\/201\/units\/(\d+)\/completion$/);
    if (lessonCompletionMatch && request.method() === "PUT") {
      const unitId = Number(lessonCompletionMatch[1]);
      const completedIndex = lessonUnitProgress.findIndex((unit) => unit.unitId === unitId);
      lessonUnitProgress = lessonUnitProgress.map((unit, index) => unit.unitId === unitId ? { ...unit, finalResult: "READ", completedAt: "2026-09-10T01:00:00Z" } : index === completedIndex + 1 ? { ...unit, canProceed: true } : unit);
      return route.fulfill({ json: { lessonId: 201, units: lessonUnitProgress.map(unit => ({ ...unit, guideAvailable: unit.attemptCount > 0 })) } });
    }
    if (path.endsWith("/lessons/201/code-runs") && request.method() === "POST") {
      const body = request.postDataJSON() as { code: string; language: string };
      lessonCodeRuns.push(body);
      const output = body.language === "javascript" ? "블록 편집 확인\n" : body.code.includes("print(Student)") ? "<class '__main__.Student'>\n" : body.code.includes("print") ? "hello\n" : "";
      return route.fulfill({ json: { ok: true, message: "모든 테스트를 통과했습니다!", output, state: { result: "'hello'" } } });
    }
    if (options.includeSecondLessonChapter && path.endsWith("/lessons/202") && request.method() === "PUT") {
      const body = request.postDataJSON();
      if (body.version !== secondLessonRecord.version) return route.fulfill({ status: 409, json: {} });
      lessonMutations.push(body);
      secondLessonRecord = { ...secondLessonRecord, ...body, version: secondLessonRecord.version + 1, units: body.units.map((unit: Record<string, unknown>) => ({ ...unit, content: null })) };
      return route.fulfill({ json: secondLessonRecord });
    }
    if (path.endsWith("/lessons/201") && request.method() === "GET") return route.fulfill({ json: lessonRecord });
    const pageSave = path.match(/\/lessons\/201\/units\/(\d+)$/);
    if (pageSave && request.method() === "PUT") {
      const body = request.postDataJSON();
      if (body.version !== lessonRecord.version) return route.fulfill({ status: 409, json: { code: "LESSON_VERSION_CONFLICT", message: "다른 곳에서 수정한 교안입니다." } });
      lessonMutations.push({ ...body, units: [body.unit], savedUnitId: Number(pageSave[1]) });
      const unit = body.unit as Record<string, unknown>;
      lessonRecord = { ...lessonRecord, version: lessonRecord.version + 1, units: lessonRecord.units.map(existing => existing.id !== Number(pageSave[1]) ? existing : {
        ...unit, id: existing.id, content: null,
        attachments: (unit.attachments as Array<Record<string, unknown>>).map((attachment, index) => ({
          ...attachment, id: attachment.id ?? 9500 + index, url: attachment.url ?? `/api/v1/lesson-attachment-files/${attachment.uploadId}/content`,
        })),
      }) } as typeof lessonRecord;
      return route.fulfill({ json: lessonRecord });
    }
    if (path.endsWith("/lessons/201") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      lessonMutations.push(body);
      const units = body.units as Array<Record<string, unknown>>;
      lessonRecord = { ...lessonRecord, ...body, version: lessonRecord.version + 1, units: units.map((unit, index) => ({
        ...unit,
        id: unit.id ?? 900 + index,
        content: null,
        attachments: (unit.attachments as Array<Record<string, unknown>>).map((attachment, attachmentIndex) => ({
          ...attachment,
          id: attachment.id ?? 9500 + attachmentIndex,
          url: attachment.url ?? `/api/v1/lesson-attachment-files/${attachment.uploadId}/content`,
        })),
      })) } as typeof lessonRecord;
      return route.fulfill({ json: lessonRecord });
    }
    if (/\/feedback\/enrollments\/\d+\/phases\/(BEGINNING|MIDDLE|ENDING)\/workflow$/.test(path)) {
      return route.fulfill({ json: { version: feedbackVersion, skipReason: null, skippedBy: null, skippedAt: null, reviewStatus: "NOT_REVIEWED", reviewedBy: null, reviewedAt: null, reviewedVersion: null, feedbackVersion: path.includes("BEGINNING") ? feedbackVersion : null } });
    }
    if (path.endsWith("/feedback/semesters") && request.method() === "GET") {
      const items = [{ semesterId: 101, semesterName: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", weekCount: 12, status: "CURRENT" }];
      if (options.includeHistoricalFeedback) items.push({ semesterId: 100, semesterName: "2026 봄학기", startDate: "2026-03-01", endDate: "2026-05-31", weekCount: 12, status: "PAST" });
      return route.fulfill({ json: { items, page: 0, size: 100, totalElements: items.length, totalPages: 1 } });
    }
    if (path.endsWith("/feedback/targets") && request.method() === "GET") {
      const enrollmentStatus = new URL(request.url()).searchParams.get("enrollmentStatus");
      if (options.includeHistoricalFeedback && enrollmentStatus === "COMPLETED") {
        return route.fulfill({ json: { items: [{ enrollmentId: 52, enrollmentStatus: "COMPLETED", student: { id: 4, name: "샘플학생01" }, semester: { id: 100, name: "2026 봄학기", startDate: "2026-03-01", endDate: "2026-05-31", status: "PAST" }, course: { id: 70, name: "Python B2" }, instructor: { id: 2, name: "Young" }, phases: [{ phase: "BEGINNING", feedbackId: 502, version: 2, status: "SENT" }, { phase: "MIDDLE", feedbackId: null, version: null, status: "REQUIRED" }, { phase: "ENDING", feedbackId: null, version: null, status: "REQUIRED" }] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
      }
      if (options.includeHistoricalFeedback && enrollmentStatus === "WITHDRAWN") return route.fulfill({ json: { items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } });
      const items = Array.from({ length: options.manyFeedbackTargets ? 12 : 1 }, (_, index) => ({
        enrollmentId: 51 + index,
        enrollmentStatus: "ENROLLED",
        student: { id: 4 + index, name: index === 0 ? "샘플학생01" : `담당학생${String(index + 1).padStart(2, "0")}` },
        semester: { id: 101, name: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" },
        course: { id: 71 + index, name: index === 11 ? "Python 프로젝트와 데이터 분석 심화 과정" : `Python C${(index % 3) + 1}` },
        instructor: { id: 2, name: "Young" },
        phases: [
          { phase: "BEGINNING", feedbackId: index === 0 ? 501 : null, version: index === 0 ? feedbackVersion : null, status: index === 0 ? feedbackStatus : "REQUIRED" },
          { phase: "MIDDLE", feedbackId: null, version: null, status: "REQUIRED" },
          { phase: "ENDING", feedbackId: null, version: null, status: "REQUIRED" },
        ],
      }));
      return route.fulfill({ json: { items, page: 0, size: 100, totalElements: items.length, totalPages: 1 } });
    }
    if (path.endsWith("/feedback/deliveries") && request.method() === "GET") {
      return route.fulfill({ json: { items: [{ deliveryId: 601, feedbackId: 501, feedbackVersion, guardianRelationId: 31, guardianId: 41, recipientName: "김보호", recipientPhone: "010-****-5678", content: feedbackBody, status: feedbackStatus === "SENT" ? "SENT" : "FAILED", failureReason: feedbackStatus === "SENT" ? null : "이전 전송 확인 필요", attemptCount: 1, createdAt: "2026-08-21T01:02:00Z", sentAt: feedbackStatus === "SENT" ? "2026-08-21T01:10:00Z" : null }], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
    }
    if (path.endsWith("/feedback/contacts") && request.method() === "GET") {
      return route.fulfill({ json: { items: feedbackContacts, page: 0, size: 100, totalElements: feedbackContacts.length, totalPages: feedbackContacts.length > 0 ? 1 : 0 } });
    }
    if (path.endsWith("/feedback") && request.method() === "GET") {
      if (options.includeHistoricalFeedback && new URL(request.url()).searchParams.get("semesterId") === "100") {
        return route.fulfill({ json: { items: [{ feedbackId: 502, enrollmentId: 52, semesterId: 100, semesterName: "2026 봄학기", phase: "BEGINNING", courseId: 70, courseCode: "PY-B2", courseName: "Python B2", authorAccountId: 2, authorName: "Young", status: "SENT", body: "지난 학기 성장 기록입니다.", authoredAt: "2026-03-10T01:00:00Z", sentAt: "2026-03-10T01:10:00Z", version: 2 }], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
      }
      return route.fulfill({ json: { items: [{ feedbackId: 501, enrollmentId: 51, semesterId: 101, semesterName: "2026 가을학기", phase: "BEGINNING", courseId: 71, courseCode: "PY-C1", courseName: "Python C1", authorAccountId: 2, authorName: "Young", status: feedbackStatus, body: feedbackBody, authoredAt: "2026-08-21T01:00:00Z", sentAt: feedbackStatus === "SENT" ? "2026-08-21T01:10:00Z" : null, version: feedbackVersion }], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
    }
    if (/\/feedback\/enrollments\/51\/phases\/(BEGINNING|MIDDLE|ENDING)\/draft$/.test(path) && request.method() === "PUT") {
      if (feedbackDraftFailure) { const status = feedbackDraftFailure; feedbackDraftFailure = undefined; return route.fulfill({ status, json: {} }); }
      if (rejectFeedbackConflict) { rejectFeedbackConflict = false; feedbackBody = "다른 강사가 먼저 저장한 최신 내용입니다."; feedbackVersion += 1; return route.fulfill({ status: 409, json: {} }); }
      const body = request.postDataJSON() as { body: string; version: number | null };
      feedbackMutations.push(body as unknown as Record<string, unknown>); feedbackBody = body.body; feedbackVersion += 1; feedbackStatus = "DRAFT";
      return route.fulfill({ json: { feedbackId: 501, enrollmentId: 51, semesterId: 101, semesterName: "2026 가을학기", phase: path.includes("MIDDLE") ? "MIDDLE" : path.includes("ENDING") ? "ENDING" : "BEGINNING", courseId: 71, courseCode: "PY-C1", courseName: "Python C1", authorAccountId: 2, authorName: "Young", status: "DRAFT", body: feedbackBody, authoredAt: "2026-08-21T01:02:00Z", sentAt: null, version: feedbackVersion } });
    }
    if (/\/feedback\/enrollments\/51\/phases\/(BEGINNING|MIDDLE|ENDING)\/contacts$/.test(path) && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      feedbackMutations.push(body);
      const phase = path.includes("MIDDLE") ? "MIDDLE" : path.includes("ENDING") ? "ENDING" : "BEGINNING";
      const saved = { id: 701 + feedbackContacts.length, enrollmentId: 51, semesterId: 101, phase, channel: body.channel, guardianRelationId: body.guardianRelationId ?? null, guardianNameSnapshot: body.guardianRelationId ? "김보호" : null, actorAccountId: 1, actorNameSnapshot: "관리자", contactedAt: body.contactedAt, note: body.note, createdAt: "2026-08-24T10:00:00Z" };
      feedbackContacts.unshift(saved);
      return route.fulfill({ json: saved });
    }
    if (path.endsWith("/student-term-feedback/501/send") && request.method() === "POST") {
      if (feedbackSendNetworkFailure) { feedbackSendNetworkFailure = false; return route.abort("failed"); }
      if (feedbackRecipientMissing) {
        feedbackRecipientMissing = false;
        return route.fulfill({ status: 422, json: { timestamp: "2026-08-21T01:00:00Z", status: 422, code: "FEEDBACK_RECIPIENT_NOT_FOUND", message: "대표 보호자 연락처가 없습니다.", fieldErrors: {} } });
      }
      const mutation = request.postDataJSON() as Record<string, unknown>;
      const attemptedVersion = mutation.version as number;
      const attemptedBody = feedbackBody;
      const deliveryStatus = feedbackDeliveryStatuses.shift() ?? options.feedbackDeliveryStatus ?? "SENT";
      const delay = feedbackSendDelays.shift() ?? options.feedbackSendDelayMs;
      feedbackMutations.push(mutation);
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (deliveryStatus === "SENT") { feedbackStatus = "SENT"; feedbackVersion += 1; }
      return route.fulfill({ status: deliveryStatus === "SENT" ? 200 : 202, json: { feedback: { feedbackId: 501, enrollmentId: 51, semesterId: 101, semesterName: "2026 가을학기", phase: "BEGINNING", courseId: 71, courseCode: "PY-C1", courseName: "Python C1", authorAccountId: 2, authorName: "Young", status: deliveryStatus === "SENT" ? feedbackStatus : "DRAFT", body: deliveryStatus === "SENT" ? feedbackBody : attemptedBody, authoredAt: "2026-08-21T01:02:00Z", sentAt: deliveryStatus === "SENT" ? "2026-08-21T01:10:00Z" : null, version: deliveryStatus === "SENT" ? feedbackVersion : attemptedVersion }, deliveryId: 601, deliveryStatus, failureCode: deliveryStatus === "SENT" ? null : "PROVIDER_TIMEOUT", failureReason: deliveryStatus === "SENT" ? null : "확인이 필요합니다.", attemptCount: 1, retryable: deliveryStatus === "FAILED" } });
    }
    if (path.endsWith("/operation-logs/mentionables") && request.method() === "GET") return route.fulfill({ json: [{ accountId: 2, displayName: "Young", role: "INSTRUCTOR" }] });
    if (path.endsWith("/operation-logs/students") && request.method() === "GET") {
      operationStudentCandidateCalls += 1;
      if (options.failOperationStudentCandidates && accountLoginId === "staff") return route.fulfill({ status: 500, json: {} });
      const keyword = new URL(request.url()).searchParams.get("keyword")?.toLocaleLowerCase("ko-KR") ?? "";
      const candidates = [{ studentId: 4, name: "샘플학생01", grade: "초6" }];
      if (options.manyOperationStudents) for (let index = 2; index <= 75; index += 1) candidates.push({ studentId: 100 + index, name: `검색학생${String(index).padStart(2, "0")}`, grade: index === 75 ? "중3" : "초5" });
      const items = candidates.filter((student) => !keyword || `${student.name} ${student.grade}`.toLocaleLowerCase("ko-KR").includes(keyword)).slice(0, 20);
      return route.fulfill({ json: { items, page: 0, size: 20, totalElements: items.length, totalPages: items.length > 0 ? 1 : 0 } });
    }
    if (path.endsWith("/operation-logs") && request.method() === "GET") {
      return route.fulfill({ json: { items: [{ id: 701, version: operationConfirmed ? 2 : 1, category: "NOTICE", type: "INSTRUCTOR_HANDOFF", content: "다음 수업 전 확인해 주세요.", authorAccountId: 1, authorName: "캠퍼스 관리자", relatedStudentId: 4, relatedStudentName: "샘플학생01", mentionedAccountIds: [2], mentionedAccounts: [{ accountId: 2, displayName: "Young", confirmedAt: operationConfirmed ? "2026-08-21T02:00:00Z" : null }], confirmedAt: operationConfirmed ? "2026-08-21T02:00:00Z" : null, canEdit: accountLoginId === "admin" && !operationConfirmed, canConfirm: accountLoginId === "young" && !operationConfirmed, occurredAt: "2026-08-21T01:00:00Z", createdAt: "2026-08-21T01:00:00Z" }], page: 0, size: 20, totalElements: 1, totalPages: 1 } });
    }
    if (path.endsWith("/operation-logs") && request.method() === "POST") { operationMutations.push(request.postDataJSON() as Record<string, unknown>); return route.fulfill({ status: 201, json: { id: 702, version: 0, category: "NOTICE", type: "INSTRUCTOR_HANDOFF", content: "새 전달 내용", authorAccountId: 1, authorName: "캠퍼스 관리자", relatedStudentId: 4, relatedStudentName: "샘플학생01", mentionedAccountIds: [2], mentionedAccounts: [{ accountId: 2, displayName: "Young", confirmedAt: null }], confirmedAt: null, canEdit: true, canConfirm: false, occurredAt: "2026-08-21T01:30:00Z", createdAt: "2026-08-21T01:30:00Z" } }); }
    if (path.endsWith("/operation-logs/701/confirmations") && request.method() === "POST") { operationMutations.push({ confirmationLogId: 701 }); operationConfirmed = true; return route.fulfill({ status: 204, body: "" }); }
    if (path.endsWith("/class-student-notes") && request.method() === "GET") return route.fulfill({ json: classStudentNotes });
    if (path.endsWith("/class-student-notes") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; classStudentNoteMutations.push(body);
      const saved = { id: 801, enrollmentId: body.enrollmentId, classSessionId: body.classSessionId, authorAccountId: 2, authorName: "Young", body: body.body, recordedAt: "2026-08-22T03:00:00Z", version: 0 };
      classStudentNotes = [saved]; return route.fulfill({ status: 201, json: saved });
    }
    if (path.endsWith("/class-student-notes/801") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; classStudentNoteMutations.push(body);
      classStudentNotes = [{ ...classStudentNotes[0], body: body.body, version: 1 }]; return route.fulfill({ json: classStudentNotes[0] });
    }
    if (path.endsWith("/accounts/instructors") && request.method() === "GET") {
      if (failNextInstructorList) { failNextInstructorList = false; return route.fulfill({ status: 500, json: {} }); }
      return route.fulfill({ json: instructorAccounts });
    }
    if (path.endsWith("/accounts/instructors") && request.method() === "POST") {
      const body = request.postDataJSON() as { loginId: string; displayName: string };
      instructorLifecycleMutations.push({ path, body });
      const account = { id: 3, campusId: 1, loginId: body.loginId, displayName: body.displayName, role: "INSTRUCTOR", status: "ACTIVE", capabilities: [] as string[], studentId: null, active: true, locked: false, temporaryPassword: true, version: 0 };
      instructorAccounts = [...instructorAccounts, account];
      return route.fulfill({ status: 201, json: { account, temporaryPassword: "TempPass1234" } });
    }
    const instructorStatusMatch = path.match(/\/accounts\/instructors\/(\d+)\/status$/);
    if (instructorStatusMatch && request.method() === "PUT") {
      const body = request.postDataJSON() as { active: boolean; version: number };
      instructorLifecycleMutations.push({ path, body });
      const accountId = Number(instructorStatusMatch[1]);
      instructorAccounts = instructorAccounts.map((account) => account.id === accountId ? { ...account, active: body.active, status: body.active ? "ACTIVE" : "INACTIVE", capabilities: body.active ? account.capabilities : [], version: account.version + 1 } : account);
      instructorCapabilities = instructorAccounts.find((account) => account.id === accountId)?.capabilities ?? instructorCapabilities;
      return route.fulfill({ json: instructorAccounts.find((account) => account.id === accountId) });
    }
    const instructorCapabilityMatch = path.match(/\/accounts\/instructors\/(\d+)\/capabilities$/);
    if (instructorCapabilityMatch && request.method() === "PUT") {
      const body = request.postDataJSON() as { capabilities: string[] };
      instructorCapabilities = body.capabilities;
      instructorAccounts = instructorAccounts.map((account) => account.id === Number(instructorCapabilityMatch[1]) ? { ...account, capabilities: instructorCapabilities, version: account.version + 1 } : account);
      instructorMutations.push([...body.capabilities]);
      failNextInstructorList = options.failInstructorRefetchOnce ?? false;
      return route.fulfill({ json: instructorAccounts.find((account) => account.id === Number(instructorCapabilityMatch[1])) });
    }
    if (path.endsWith("/accounts/instructors/2/profile") && request.method() === "GET") return route.fulfill({ json: instructorProfile });
    if (path.endsWith("/accounts/instructors/2/profile") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      instructorProfileMutations.push(body);
      instructorProfile = { ...instructorProfile, phone: String(body.phone ?? ""), memo: String(body.memo ?? ""), employmentStatus: String(body.employmentStatus), courses: ((body.courseIds as number[]) ?? []).map((id) => ({ id, code: "PY-C1", name: "Python C1" })), availabilities: ((body.availabilities as { dayOfWeek: string; startsAt: string; endsAt: string }[]) ?? []).map((slot) => ({ ...slot, startsAt: slot.startsAt.length === 5 ? `${slot.startsAt}:00` : slot.startsAt, endsAt: slot.endsAt.length === 5 ? `${slot.endsAt}:00` : slot.endsAt })), version: instructorProfile.version + 1 };
      return route.fulfill({ json: instructorProfile });
    }
    if (path.endsWith("/academic/instructors/2/class-candidates") && request.method() === "GET") {
      if (failInstructorClasses) { failInstructorClasses = false; return route.fulfill({ status: 404, json: { timestamp: "2026-08-21T01:00:00Z", status: 404, code: "INSTRUCTOR_NOT_FOUND", message: "강사를 찾을 수 없습니다.", fieldErrors: {} } }); }
      return route.fulfill({ json: instructorClassCandidates });
    }
    if (path.endsWith("/academic/instructors/2/classes") && request.method() === "PUT") {
      const body = request.postDataJSON() as { changes: { classId: number; assigned: boolean; version: number }[] };
      instructorClassMutations.push(body);
      instructorClassCandidates = instructorClassCandidates.map((item) => {
        const change = body.changes.find((candidate) => candidate.classId === item.id);
        return change ? { ...item, instructorId: change.assigned ? 2 : null, version: item.version + 1 } : item;
      });
      return route.fulfill({ json: instructorClassCandidates.filter((item) => item.instructorId === 2) });
    }
    const learningDataMatch = path.match(/\/certifications\/(\d+)\/learning-data$/);
    if (learningDataMatch && request.method() === "GET") {
      const id = Number(learningDataMatch[1]);
      if (options.certificationLearningFailureId === id) return route.fulfill({ status: 500, json: { code: "INTERNAL_ERROR", message: "학습 데이터를 불러오지 못했습니다." } });
      const master = certificationMasters.find((item) => item.id === id);
      if (!master) return route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "자격증을 찾을 수 없습니다." } });
      return route.fulfill({ json: id === 1201 ? { certificationId: id, version: master.version, courses: [{ courseId: 71, name: "Python C1" }], preparingStudentCount: 3, scope: accountLoginId === "sample-teacher" ? "ASSIGNED_STUDENTS" : "CAMPUS" } : { certificationId: id, version: master.version, courses: [], preparingStudentCount: 0, scope: "CAMPUS" } });
    }
    if (path === "/api/v1/certifications" && request.method() === "GET") {
      const includeInactive = new URL(request.url()).searchParams.get("includeInactive") === "true";
      return route.fulfill({ json: certificationMasters.filter((master) => includeInactive || master.active) });
    }
    if (path === "/api/v1/certifications" && request.method() === "POST") {
      const body = request.postDataJSON() as { name: string; issuer: string | null; description: string | null; informationUrl: string | null };
      certificationMutations.push({ path, method: "POST", body });
      const created = { id: 1203, code: "CERT-3", ...body, active: true, version: 0, createdAt: "2026-08-25T03:00:00Z", updatedAt: "2026-08-25T03:00:00Z" };
      certificationMasters = [...certificationMasters, created];
      return route.fulfill({ status: 201, json: created });
    }
    if (path === "/api/v1/certifications/me" && request.method() === "GET") return route.fulfill({ json: certificationMasters.filter((master) => master.active).map((master) => {
      const record = studentCertifications.find((item) => item.certificationId === master.id);
      return { certificationId: master.id, name: master.name, issuer: master.issuer, description: master.description, informationUrl: master.informationUrl, status: record?.status ?? null, targetDate: record?.targetDate ?? null, acquiredAt: record?.acquiredAt ?? null };
    }) });
    const certificationMasterMatch = path.match(/\/certifications\/(\d+)$/);
    if (certificationMasterMatch && !path.includes("/students/") && request.method() === "PUT") {
      const body = request.postDataJSON() as { name: string; issuer: string | null; description: string | null; informationUrl: string | null; active: boolean; version: number };
      certificationMutations.push({ path, method: "PUT", body });
      certificationMasters = certificationMasters.map((master) => master.id === Number(certificationMasterMatch[1]) ? { ...master, name: body.name, issuer: body.issuer, description: body.description, informationUrl: body.informationUrl, active: body.active, version: master.version + 1, updatedAt: "2026-08-25T04:00:00Z" } : master);
      return route.fulfill({ json: certificationMasters.find((master) => master.id === Number(certificationMasterMatch[1])) });
    }
    if (path === "/api/v1/students/4/certifications" && request.method() === "GET") return route.fulfill({ json: { items: studentCertifications, page: 0, size: 100, totalElements: studentCertifications.length, totalPages: studentCertifications.length ? 1 : 0 } });
    if (path === "/api/v1/students/4/certifications" && request.method() === "POST") {
      const body = request.postDataJSON() as { certificationId: number; status: string; targetDate: string | null; acquiredAt: string | null; memo: string | null };
      certificationMutations.push({ path, method: "POST", body });
      const master = certificationMasters.find((item) => item.id === body.certificationId)!;
      const created = { id: 1302, studentId: 4, certificationId: master.id, certificationCode: master.code, certificationName: master.name, status: body.status, targetDate: body.targetDate, acquiredAt: body.acquiredAt, memo: body.memo, version: 0, createdAt: "2026-08-25T03:00:00Z", updatedAt: "2026-08-25T03:00:00Z" };
      studentCertifications = [...studentCertifications, { ...created, studentCertificationId: created.id }];
      return route.fulfill({ status: 201, json: created });
    }
    const studentCertificationMatch = path.match(/\/students\/4\/certifications\/(\d+)$/);
    if (studentCertificationMatch && request.method() === "PUT") {
      const body = request.postDataJSON() as { status: string; targetDate: string | null; acquiredAt: string | null; memo: string | null; version: number };
      certificationMutations.push({ path, method: "PUT", body });
      const recordId = Number(studentCertificationMatch[1]);
      studentCertifications = studentCertifications.map((record) => record.studentCertificationId === recordId ? { ...record, ...body, version: record.version + 1, updatedAt: "2026-08-25T04:00:00Z" } : record);
      const saved = studentCertifications.find((record) => record.studentCertificationId === recordId)!;
      return route.fulfill({ json: { ...saved, id: saved.studentCertificationId, studentId: 4 } });
    }
    if (studentCertificationMatch && request.method() === "DELETE") {
      certificationMutations.push({ path: `${path}?${new URL(request.url()).searchParams.toString()}`, method: "DELETE", body: null });
      studentCertifications = studentCertifications.filter((record) => record.studentCertificationId !== Number(studentCertificationMatch[1]));
      return route.fulfill({ status: 204, body: "" });
    }
    if (/\/api\/v1\/students\/\d+\/contest-records/.test(path)) {
      const recordMatch = /contest-records\/(\d+)$/.exec(path);
      if (request.method() === "GET") return route.fulfill({ json: contestRecords });
      const body = request.method() === "DELETE" ? null : request.postDataJSON() as Record<string, unknown>;
      contestRecordMutations.push({ method: request.method(), path, body });
      if (request.method() === "DELETE") { contestRecords = contestRecords.filter(item => String(item.id) !== recordMatch?.[1]); return route.fulfill({ status: 204, body: "" }); }
      const contestName = body!.contestId ? "한국코드페어" : String(body!.contestName);
      const saved = { studentId: 4, contestName, contestId: body!.contestId ?? null, participatedOn: body!.participatedOn, division: body!.division ?? null, result: body!.result, award: body!.award ?? null, memo: body!.memo ?? null };
      if (request.method() === "POST") { const created = { id: 5100 + contestRecords.length, version: 0, ...saved }; contestRecords = [created, ...contestRecords]; return route.fulfill({ status: 201, json: created }); }
      const current = contestRecords.find(item => String(item.id) === recordMatch?.[1])!;
      const updated = { ...current, ...saved, version: current.version + 1 }; contestRecords = contestRecords.map(item => item.id === current.id ? updated : item);
      return route.fulfill({ json: updated });
    }
    if (path === "/api/v1/students/4/external-accounts" && request.method() === "GET") {
      if (externalAccountFailure) {
        const status = externalAccountFailure; externalAccountFailure = undefined;
        return route.fulfill({ status, json: { timestamp: "2026-08-25T01:00:00Z", status, code: "EXTERNAL_ACCOUNT_REQUEST_FAILED", message: "외부 계정 요청을 처리하지 못했습니다.", fieldErrors: {} } });
      }
      const includeInactive = new URL(request.url()).searchParams.get("includeInactive") === "true";
      const items = externalAccounts.filter((item) => includeInactive || item.active);
      return route.fulfill({ json: { items, page: 0, size: 100, totalElements: items.length, totalPages: items.length ? 1 : 0 } });
    }
    if (path === "/api/v1/students/4/external-accounts" && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      externalAccountMutations.push({ path, method: "POST", body });
      const created = { ...body, id: 1503, studentId: 4, hasSecret: false, active: true, version: 0, displayOrder: body.displayOrder ?? externalAccounts.length, createdAt: "2026-08-25T02:00:00Z", updatedAt: "2026-08-25T02:00:00Z" } as typeof externalAccounts[number];
      externalAccounts = [...externalAccounts, created];
      return route.fulfill({ status: 201, json: created });
    }
    const externalAccountMatch = path.match(/\/students\/4\/external-accounts\/(\d+)$/);
    if (externalAccountMatch && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      externalAccountMutations.push({ path, method: "PUT", body });
      const accountId = Number(externalAccountMatch[1]);
      externalAccounts = externalAccounts.map((item) => item.id === accountId ? { ...item, ...body, version: item.version + 1, updatedAt: "2026-08-25T03:00:00Z" } as typeof item : item);
      return route.fulfill({ json: externalAccounts.find((item) => item.id === accountId) });
    }
    if (externalAccountMatch && request.method() === "DELETE") {
      externalAccountMutations.push({ path: `${path}?${new URL(request.url()).searchParams.toString()}`, method: "DELETE", body: null });
      externalAccounts = externalAccounts.map((item) => item.id === Number(externalAccountMatch[1]) ? { ...item, active: false, version: item.version + 1 } : item);
      return route.fulfill({ status: 204, body: "" });
    }
    const handoffMatch = path.match(/\/accounts\/students\/by-student\/(\d+)$/);
    if (handoffMatch && request.method() === "GET") {
      const studentId = Number(handoffMatch[1]);
      return route.fulfill({ json: { accountId: studentId === 99 ? 399 : 400 + studentId, studentId,
        studentName: studentId === 99 ? "신규학생" : studentName, grade: "초5", loginId: `student-${studentId}`,
        status: studentId === 99 ? "ISSUANCE_PENDING" : "ACTIVE", lastLoginAt: null, instructorName: "Young", version: 0 } });
    }
    if (path.endsWith("/managed-accounts/history") && request.method() === "GET") return route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
    if (path.endsWith("/students") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      studentMutations.push({ path, body });
      return route.fulfill({ status: 201, json: { studentId: 99, studentName: body.name, grade: body.grade, studentStatus: body.status,
        enrollmentId: 199, classId: body.classId, courseId: 46001, instructorId: 2, progressId: 299, stageId: body.initialStageId,
        stageName: null, accountId: 399, loginId: "student-99", accountStatus: "ISSUANCE_PENDING" } });
    }
    if (/\/students\/\d+\/lifecycle$/.test(path) && request.method() === "GET") return route.fulfill({ json: { studentId: Number(path.split("/").at(-2)), status: "ACTIVE", version: 0, enrollments: [], periods: [], history: [] } });
    if (path.endsWith("/seat-holds") && request.method() === "GET") return route.fulfill({ json: [] });
    if (path.endsWith("/students/operation-summaries")) return route.fulfill({ json: { scope: { campusId: 1, kind: "CAMPUS", instructorId: null }, semesterId: 101, asOf: "2026-12-05", items: [], nextCursor: null } });
    if (path.endsWith("/operations/return-alerts")) return route.fulfill({ json: { scope: { campusId: 1, kind: "CAMPUS", instructorId: null }, asOf: "2026-12-05", items: [] } });
    if (path.endsWith("/students") && request.method() === "GET") {
      studentListCalls += 1;
      const isInstructor = accountLoginId !== "admin" && accountLoginId !== "staff" && accountLoginId !== "sample-student";
      if (isInstructor && !accountCapabilities.includes("STUDENT_RECORDS")) return route.fulfill({ status: 403, json: {} });
      const items = [{ studentId: 4, schoolName: "예시초", phone: isInstructor ? null : "010-0000-2222", paymentPhone: isInstructor ? null : "010-0000-3456", scratchId: "practice", githubUrl: "https://github.com/example", name: studentName, grade: "초5", status: "ACTIVE", primaryGuardianRelationId: 31, primaryGuardianId: 41, primaryGuardianName: options.unnamedGuardians ? "대표보호자(이름 미확인)" : "김보호", primaryGuardianPhone: isInstructor ? "010-****-5678" : "010-0000-5678", activeEnrollments: [{ enrollmentId: 51, classTimes: ["토 10:00"], enrollmentStatus: "ENROLLED", classId: 61, className: "토요 파이썬", courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young" }], progressSummaries: [{ progressId: 81, courseId: 71, stageId: 91, stageName: "C1 반복문" }], feedbackStatus: "DRAFT", latestMemo: isInstructor ? null : "수업 적응 중" }];
      if (options.includeSecondStudent) items.push({ ...items[0], studentId: 5, paymentPhone: null, phone: "010-0000-2223", name: "이서윤", primaryGuardianRelationId: 32, primaryGuardianId: 42, primaryGuardianName: "이보호", progressSummaries: [{ progressId: 82, courseId: 71, stageId: 91, stageName: "C1 반복문" }] });
      return route.fulfill({ json: { items, page: 0, size: 20, totalElements: items.length, totalPages: 1 } });
    }
    if (/\/students\/\d+\/(attendance|makeups|class-notes)$/.test(path) && request.method() === "GET") return route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
    if (path.endsWith("/parent-links") && request.method() === "GET") return route.fulfill({ json: { items: [], total: 0, page: 0, size: 100 } });
    if (path.endsWith("/portfolio/review-queue") && request.method() === "GET") return route.fulfill({ json: { items: [], total: 0, page: 0, size: 20 } });
    if (/\/portfolio\/students\/\d+\/works$/.test(path) && request.method() === "GET") return route.fulfill({ json: { items: [], total: 0, page: 0, size: 20 } });
    if (path.endsWith("/students/5") && request.method() === "GET") {
      return route.fulfill({ json: { studentId: 5, name: "이서윤", birthDate: "2014-03-04", schoolName: "예시초", grade: "초5", phone: "010-0000-2223", email: "seoyun@example.com", address: "서울 예시구", memo: null, status: "ACTIVE", guardians: [{ relationId: 32, guardianId: 42, name: "이보호", phone: "010-0000-5677", contactMemo: null, relationship: "MOTHER", primary: true }], activeEnrollments: [{ enrollmentId: 52, enrollmentStatus: "ENROLLED", classId: 61, className: "토요 파이썬", courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young" }], progressSummaries: [{ progressId: 82, courseId: 71, stageId: 91, stageName: "C1 반복문" }], tabCounts: { attendance: 0, feedback: 0 } } });
    }
    if (path.endsWith("/students/99/operations") && request.method() === "GET") return route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
    if (path.endsWith("/students/99") && request.method() === "GET") {
      return route.fulfill({ json: { studentId: 99, name: "신규학생", birthDate: null, schoolName: null, grade: "초5", phone: null, email: null, address: null, memo: null, status: "ACTIVE", guardians: [{ relationId: 131, guardianId: 141, name: "신규보호자", phone: "010-0000-3333", contactMemo: null, relationship: "MOTHER", primary: true }], activeEnrollments: [{ enrollmentId: 199, enrollmentStatus: "ENROLLED", classId: 46007, className: "토요 파이썬", courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young" }], progressSummaries: [], tabCounts: { attendance: 0, feedback: 0, operations: 0 } } });
    }
    if (path.endsWith("/students/4/operations") && request.method() === "GET") {
      return route.fulfill({ json: { items: [{ operationLogId: 701, createdAt: "2026-08-21T04:00:00Z", category: "CONSULTATION", authorAccountId: 1, authorName: "관리자", mentionedAccounts: [], confirmedByAccounts: [], body: "보호자와 다음 학기 과정을 상담했습니다." }], page: 0, size: 20, totalElements: 1, totalPages: 1 } });
    }
    if (path.endsWith("/students/4") && request.method() === "GET") {
      const isInstructor = accountLoginId !== "admin" && accountLoginId !== "staff";
      if (isInstructor && !accountCapabilities.includes("STUDENT_RECORDS")) return route.fulfill({ status: 403, json: {} });
      return route.fulfill({ json: { studentId: 4, name: studentName, birthDate: isInstructor ? null : "2014-01-02", schoolName: "예시초", grade: "초5", phone: isInstructor ? "010-****-2222" : "010-0000-2222", email: isInstructor ? "k***@example.com" : "kid@example.com", address: isInstructor ? null : "서울 예시구", memo: isInstructor ? null : "내부 메모", status: "ACTIVE", guardians: [{ relationId: 31, guardianId: 41, name: options.unnamedGuardians ? null : "김보호", phone: isInstructor ? "010-****-5678" : "010-0000-5678", contactMemo: isInstructor ? null : "문자 우선", relationship: guardianRelationship, primary: true }, { relationId: 32, guardianId: 42, name: options.unnamedGuardians ? "대표보호자(이름 미확인)" : "이보호", phone: isInstructor ? "010-****-8765" : "010-0000-8765", contactMemo: "저녁 연락", relationship: "FATHER", primary: false }], activeEnrollments: [{ enrollmentId: 51, classTimes: ["토 10:00"], enrollmentStatus: "ENROLLED", classId: 61, className: "토요 파이썬", courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young" }], progressSummaries: [{ progressId: 81, courseId: 71, stageId: 91, stageName: "C1 반복문" }], tabCounts: { attendance: 1, feedback: 1, operations: 1 } } });
    }
    if (path.endsWith("/students/4") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      studentName = String(body.name);
      studentMutations.push({ path, body });
      return route.fulfill({ json: {} });
    }
    if (path.endsWith("/students/4/guardians") && request.method() === "PUT") {
      const body = request.postDataJSON() as { guardians: { relationship: string }[] };
      guardianRelationship = body.guardians[0].relationship;
      studentMutations.push({ path, body: body as unknown as Record<string, unknown> });
      return route.fulfill({ json: {} });
    }
    if (path.endsWith("/academic/semesters") && request.method() === "GET") return route.fulfill({ json: scheduleSemesters.map((term) => ({ calendarEvents: [], ...term })) });
    if (path.endsWith("/academic/default-semester") && request.method() === "GET") return route.fulfill({ json: { semesterId: defaultSemesterId } });
    if (path.endsWith("/academic/default-semester") && request.method() === "PUT") {
      defaultSemesterId = Number((request.postDataJSON() as { semesterId: number }).semesterId);
      scheduleMutations.push({ path, body: { semesterId: defaultSemesterId } });
      return route.fulfill({ json: { semesterId: defaultSemesterId } });
    }
    if (path.endsWith("/academic/semesters") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      const semester = { id: 103, name: String(body.name), startDate: String(body.startDate), weekCount: 11, excludedDates: body.excludedDates as unknown[], memo: body.memo, version: 0 };
      scheduleSemesters = [semester, ...scheduleSemesters];
      return route.fulfill({ status: 201, json: semester });
    }
    const previewMatch = path.match(/\/academic\/semesters\/(\d+)\/deletion-preview$/);
    if (previewMatch && request.method() === "GET") {
      const term = scheduleSemesters.find((item) => item.id === Number(previewMatch[1]));
      if (!term) return route.fulfill({ status: 404, json: { message: "학기를 찾을 수 없습니다." } });
      return route.fulfill({ json: { semesterId: term.id, name: term.name, version: term.version, defaultSemester: term.id === defaultSemesterId, classCount: 3, sessionCount: 33, enrollmentCount: 8, studentCount: 6, attendanceCount: 20, feedbackCount: 4 } });
    }
    const semesterDelete = path.match(/\/academic\/semesters\/(\d+)$/);
    if (semesterDelete && request.method() === "DELETE") {
      const body = request.postDataJSON() as Record<string, unknown>;
      const term = scheduleSemesters.find((item) => item.id === Number(semesterDelete[1]));
      if (!term) return route.fulfill({ status: 404, json: { message: "학기를 찾을 수 없습니다." } });
      if (term.id === defaultSemesterId || term.version !== body.version) return route.fulfill({ status: 409, json: { message: "학기 정보를 다시 확인해 주세요." } });
      if (term.name !== body.confirmationName) return route.fulfill({ status: 400, json: { message: "학기 이름을 확인해 주세요." } });
      scheduleMutations.push({ path, body });
      scheduleSemesters = scheduleSemesters.filter((item) => item.id !== term.id);
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith("/academic/semesters/101") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      scheduleSemesters = scheduleSemesters.map((semester) => semester.id === 101 ? { ...semester, ...body, version: semester.version + 1 } as typeof semester : semester);
      return route.fulfill({ json: scheduleSemesters[0] });
    }
    if (path.endsWith("/academic/classes") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      return route.fulfill({ status: 201, json: { ...scheduleClass, ...body, startTime: `${body.startTime}:00`, id: 46020, version: 0 } });
    }
    if (path.endsWith("/academic/classes") && request.method() === "GET") return route.fulfill({ json: scheduleClassDeleted ? [] : [scheduleClass] });
    const otherRoster = path.match(/\/academic\/classes\/(46008|46009)\/roster$/);
    if (otherRoster && request.method() === "GET") {
      const items = otherAssignmentRosters[otherRoster[1]];
      return route.fulfill({ json: { classId: Number(otherRoster[1]), activeCount: items.length, items } });
    }
    const timetableTransfer = path.match(/\/academic\/classes\/(46008|46009)\/enrollment-transfers$/);
    if (timetableTransfer && request.method() === "POST") {
      const body = request.postDataJSON() as { source: { enrollmentId: number; sourceVersion: number }; effectiveDate: string };
      scheduleMutations.push({ path, body });
      if (assignmentConflict) { assignmentConflict = false; return route.fulfill({ status: 409, json: { message: "다른 관리자가 먼저 명단을 변경했습니다." } }); }
      const source = assignmentRoster.find((item) => item.enrollmentId === body.source.enrollmentId);
      if (!source || source.enrollmentVersion !== body.source.sourceVersion) return route.fulfill({ status: 409, json: { message: "수강 버전이 변경되었습니다." } });
      assignmentRoster = assignmentRoster.filter((item) => item.enrollmentId !== source.enrollmentId);
      otherAssignmentRosters[timetableTransfer[1]].push({ ...source, enrollmentId: 910, enrollmentVersion: 0, effectiveFrom: body.effectiveDate });
      return route.fulfill({ json: { items: [{ source: {}, target: {} }] } });
    }
    if (path.endsWith("/academic/classes/46007/roster") && request.method() === "GET") return route.fulfill({ json: { classId: 46007, activeCount: assignmentRoster.length, items: assignmentRoster } });
    if (path.endsWith("/academic/classes/46007/enrollment-candidates") && request.method() === "GET") return route.fulfill({ json: {
      content: [
        { studentId: 5, name: "김코딩", grade: "초6", timeConflict: true, activeEnrollments: [] },
        { studentId: 6, name: "이동학생", grade: "중1", timeConflict: false, activeEnrollments: [{ enrollmentId: 906, enrollmentVersion: 2, classId: 46008, className: "화요 Python C1", dayOfWeek: "TUESDAY", startTime: "16:00:00" }] },
      ], page: 0, size: 30, totalElements: 2, totalPages: 1,
    } });
    if (path.includes("/academic/classes/46007/enrollment-") || path.endsWith("/academic/classes/46007/enrollments")) {
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      if (assignmentConflict) { assignmentConflict = false; return route.fulfill({ status: 409, json: { message: "다른 관리자가 먼저 명단을 변경했습니다." } }); }
      if (path.endsWith("/enrollments")) assignmentRoster = [...assignmentRoster, { enrollmentId: 907, enrollmentVersion: 0, studentId: Number(body.studentId), studentName: "김코딩", grade: "초6", status: "ENROLLED", effectiveFrom: String(body.effectiveDate) }];
      return route.fulfill({ json: { items: [{ source: null, target: {} }] } });
    }
    if (path.endsWith("/academic/classes/46007") && request.method() === "GET") return route.fulfill({ json: scheduleClass });
    if (path.endsWith("/academic/classes/46007/sessions") && request.method() === "GET") return route.fulfill({ json: [
      { id: 45990, sessionNumber: 3, date: "2026-08-15", startsAt: "10:00:00", endsAt: "12:00:00", status: "COMPLETED" },
      { id: 46009, sessionNumber: 4, date: "2026-08-22", startsAt: "10:00:00", endsAt: "12:00:00", status: "SCHEDULED" },
      { id: 46010, sessionNumber: 5, date: "2026-08-29", startsAt: "10:00:00", endsAt: "12:00:00", status: "CANCELLED" },
      { id: 46013, sessionNumber: 6, date: "2026-09-05", startsAt: "10:00:00", endsAt: "12:00:00", status: "SCHEDULED" },
    ] });
    if (path.endsWith("/academic/classes/46007") && request.method() === "DELETE") {
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      scheduleClassDeleted = true;
      return route.fulfill({ status: 204, body: "" });
    }
    if (path.endsWith("/academic/classes/46007/learning-stage") && request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      scheduleClass = { ...scheduleClass, learningStageId: body.learningStageId === null ? null : Number(body.learningStageId), version: scheduleClass.version + 1 };
      return route.fulfill({ json: scheduleClass });
    }
    if (path.endsWith("/academic/classes/46007") && request.method() === "PUT") {
      if (scheduleUpdateConflict) { scheduleUpdateConflict = false; return route.fulfill({ status: 409, json: { message: "다른 관리자가 먼저 수정했습니다." } }); }
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      scheduleClass = { ...scheduleClass, ...body, version: scheduleClass.version + 1 } as typeof scheduleClass;
      return route.fulfill({ json: scheduleClass });
    }
    if (path.endsWith("/academic/semesters/101/copies") && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>; scheduleMutations.push({ path, body });
      const semester = { id: 102, name: String(body.name), startDate: String(body.startDate), weekCount: 11, excludedDates: body.excludedDates as never[], memo: body.memo as null, version: 0 };
      scheduleSemesters = [semester, ...scheduleSemesters];
      return route.fulfill({ status: 201, json: { semester, copiedClassCount: 3, copiedEnrollmentCount: 8, copiedStudentCount: 6, excludedWithdrawnStudentCount: 1 } });
    }
    if (path.endsWith("/academic/classes/46007/sessions/46009") && request.method() === "PUT") {
      const body = request.postDataJSON();
      scheduleMutations.push({ path, body });
      if (body.version !== todaySession.version || body.classVersion !== scheduleClass.version) return route.fulfill({ status: 409, json: {} });
      todaySession = { version: todaySession.version + 1, startsAt: body.startsAt + ":00", endsAt: body.endsAt + ":00", room: body.roomOverride ?? scheduleClass.room };
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith("/academic/schedule")) {
      scheduleCalls += 1;
      scheduleUrls.push(request.url());
      if (rejectSchedule) return route.fulfill({ status: 500, json: {} });
      const url = new URL(request.url());
      const scope = url.searchParams.get("scope");
      const baseItems = scheduleClassDeleted ? [] : [
        {
          sessionId: 46009,
          classId: 46007,
          className: "토요 파이썬",
          courseId: 71,
          courseName: "Python C1",
          instructorId: 2,
          instructorName: "Young",
          date: "2026-08-22",
          startsAt: "10:00:00",
          endsAt: "12:00:00",
          room: "LAB 1",
          sessionType: "REGULAR",
          status: "SCHEDULED",
          roster: options.scheduleRoster ?? [{ studentId: 4, studentName: "샘플학생01", grade: "초5" }, ...(options.includeSecondStudent ? [{ studentId: 5, studentName: "이서윤", grade: "초5" }] : [])],
        },
        {
          sessionId: 46010,
          classId: 46007,
          className: "토요 파이썬",
          courseId: 71,
          courseName: "Python C1",
          instructorId: 2,
          instructorName: "Young",
          date: "2026-08-29",
          startsAt: "10:00:00",
          endsAt: "12:00:00",
          room: "LAB 1",
          sessionType: "REGULAR",
          status: "CANCELLED",
          roster: options.scheduleRoster ?? [{ studentId: 4, studentName: "샘플학생01", grade: "초5" }, ...(options.includeSecondStudent ? [{ studentId: 5, studentName: "이서윤", grade: "초5" }] : [])],
        },
      ];
      if (options.includeMakeupSession && !scheduleClassDeleted) baseItems.push({ ...baseItems[0], sessionId: 46020, date: "2026-08-27", startsAt: "15:00:00", endsAt: "17:00:00", room: "LAB 2", sessionType: "MAKEUP", status: "SCHEDULED", roster: options.scheduleRoster ?? [{ studentId: 4, studentName: "샘플학생01", grade: "초5" }] });
      const campusItems = [
        ...baseItems,
        { ...baseItems[0], sessionId: 46011, classId: 46008, className: "스크래치 프로젝트", courseId: 46002, courseName: "Scratch P1", instructorId: 5, instructorName: "Hyun", roster: [{ studentId: 6, studentName: "정서윤", grade: "초4" }] },
        { ...baseItems[0], sessionId: 46012, classId: 46009, className: "데이터 분석", courseId: 46003, courseName: "Python Data", instructorId: 7, instructorName: "James", roster: [{ studentId: 8, studentName: "김진우", grade: "중1" }] },
      ];
      const withSlot = (item: typeof baseItems[number]) => ({
        ...item, version: 0, classSlot: { dayOfWeek: "SATURDAY", startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1", version: scheduleClass.version },
        ...(options.sameInstructorForSaturdayClasses && item.classId === 46008 ? { instructorId: 2, instructorName: "Young" } : {}),
        ...(item.classId === scheduleClass.id ? { className: scheduleClass.name } : {}),
        ...(item.sessionId === 46009 ? todaySession : {}),
      });
      const isTeacher = accountLoginId !== "admin" && accountLoginId !== "staff" && accountLoginId !== "sample-student";
      const items = scope === "campus"
        ? campusItems.map((item) => isTeacher ? { ...item, roster: [] } : item)
        : options.emptyMineSchedule ? [] : baseItems;
      return route.fulfill({ json: { items: items.filter((item) => item.date).map(withSlot), page: 0, size: 100, totalElements: items.length, totalPages: 1 } });
    }
    if (path.endsWith("/attendance/kiosk/lookup") && request.method() === "POST") {
      const guardians = [
        { guardianSelectionToken: "22222222-2222-4222-8222-222222222222", guardianName: "김보호" },
        { guardianSelectionToken: "33333333-3333-4333-8333-333333333333", guardianName: null, relationship: "FATHER" },
      ];
      return route.fulfill({ json: { guardians: options.singleKioskGuardian ? guardians.slice(0, 1) : guardians } });
    }
    if (path.endsWith("/attendance/kiosk/guardians/22222222-2222-4222-8222-222222222222/candidates") && request.method() === "POST") {
      return route.fulfill({ json: [{ candidateToken: "11111111-1111-4111-8111-111111111111", studentName: "샘플학생01", studentKey: "66666666-6666-4666-8666-666666666666", action: "CHECK_IN", maskedStudentName: "샘*생01", grade: "초5", courseName: "Python C1", scheduledAt: "10:00:00" }] });
    }
    if (path.endsWith("/attendance/kiosk/candidates/11111111-1111-4111-8111-111111111111/check-in") && request.method() === "POST") {
      attendanceStatus = "PRESENT"; attendanceSmsStatus = "FAILED";
      attendanceVersion += 1; attendanceInputSource = "KIOSK";
      closePlannedAbsence(46008, 46009, "PRESENT");
      return route.fulfill({ json: { id: 46010, enrollmentId: 46008, classSessionId: 46009, status: "PRESENT", checkedAt: "2026-08-22T01:01:00Z", modifiedByName: "Young", version: attendanceVersion, inputSource: attendanceInputSource } });
    }
    if (path.match(/\/attendance\/planned-absences(\/\d+)?$/)) {
      const method = request.method();
      const body = method === "GET" ? null : request.postDataJSON() as Record<string, unknown>;
      if (method !== "GET") plannedAbsenceMutations.push({ method, path, body });
      if (plannedAbsenceFailure) {
        const failure = plannedAbsenceFailure;
        plannedAbsenceFailure = undefined;
        if (failure === "network") return route.abort("connectionfailed");
        return route.fulfill({ status: failure, json: { code: failure === 403 ? "FORBIDDEN" : "INTERNAL_ERROR", message: "요청을 처리하지 못했습니다." } });
      }
      const canManage = accountLoginId === "admin" || accountCapabilities.includes("ATTENDANCE_MANAGE");
      if (!canManage) return route.fulfill({ status: 403, json: { code: "FORBIDDEN", message: "권한이 없습니다." } });
      const conflict = (code: string) => route.fulfill({ status: 409, json: { code, message: code } });
      const idMatch = path.match(/\/planned-absences\/(\d+)$/);
      if (method === "GET" && !idMatch) {
        const params = new URL(request.url()).searchParams;
        const from = params.get("from"), to = params.get("to");
        if (!from || !to || to < from || (Date.parse(to) - Date.parse(from)) / 86_400_000 > 92) return route.fulfill({ status: 400, json: { code: "VALIDATION_ERROR", message: "기간을 확인해 주세요." } });
        const studentId = params.get("studentId"), status = params.get("status");
        return route.fulfill({ json: plannedAbsences.map(plannedAbsenceView)
          .filter((item) => item.session.date >= from && item.session.date <= to && (!studentId || String(item.studentId) === studentId) && (!status || item.status === status)) });
      }
      if (method === "POST" && !idMatch) {
        const enrollmentId = Number(body?.enrollmentId), sessionId = Number(body?.sessionId);
        const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
        if (!enrollmentId || !sessionId || reason.length > 500) return route.fulfill({ status: 400, json: { code: "VALIDATION_ERROR", message: "요청을 확인해 주세요." } });
        if (enrollmentId !== 46008 || (sessionId !== 46009 && !sessionDates.has(sessionId))) return route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "대상을 찾을 수 없습니다." } });
        // 서버와 같은 순서: 휴강 → 지난 회차 → 기존 ACTIVE(200) → 출결 기록됨
        if (cancelledSessionIds.has(sessionId)) return conflict("PLANNED_ABSENCE_SESSION_CANCELLED");
        if (sessionDateOf(sessionId) < plannedAbsenceToday) return conflict("PLANNED_ABSENCE_SESSION_PAST");
        const existing = activePlannedAbsence(enrollmentId, sessionId);
        if (existing) return route.fulfill({ status: 200, json: plannedAbsenceView(existing) });
        if (sessionStatusOf(sessionId) !== "NOT_ARRIVED") return conflict("PLANNED_ABSENCE_ATTENDANCE_RECORDED");
        const created: MockPlannedAbsence = { id: ++plannedAbsenceSequence, enrollmentId, sessionId, reason: reason || "보호자 사전 연락", status: "ACTIVE", createdByName: accountLoginId === "admin" ? "관리자" : "Young", createdAt: "2026-08-22T01:00:00Z", cancelledAt: null, closedAt: null, version: 0 };
        plannedAbsences = [...plannedAbsences, created];
        return route.fulfill({ status: 201, json: plannedAbsenceView(created) });
      }
      if (method === "DELETE" && idMatch) {
        const current = plannedAbsences.find((item) => item.id === Number(idMatch[1]));
        if (!current) return route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "결석 예정을 찾을 수 없습니다." } });
        if (Number(body?.version) !== current.version) return conflict("PLANNED_ABSENCE_VERSION_CONFLICT");
        if (current.status !== "ACTIVE") return conflict("PLANNED_ABSENCE_NOT_ACTIVE");
        const cancelled = { ...current, status: "CANCELLED" as const, cancelledAt: "2026-08-22T01:10:00Z", closedAt: "2026-08-22T01:10:00Z", version: current.version + 1 };
        plannedAbsences = plannedAbsences.map((item) => item.id === cancelled.id ? cancelled : item);
        return route.fulfill({ json: plannedAbsenceView(cancelled) });
      }
      return route.fulfill({ status: 405, json: {} });
    }
    if (path.endsWith("/attendance/today")) {
      const date = new URL(request.url()).searchParams.get("date") ?? "2026-08-22";
      attendanceDates.push(date);
      const requestCount = (attendanceRequestCounts.get(date) ?? 0) + 1;
      attendanceRequestCounts.set(date, requestCount);
      if (date === options.delayedAttendanceDate && requestCount > 1 && options.attendanceRefetchDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.attendanceRefetchDelayMs));
      }
      const alternateDate = date === "2026-08-15";
      const rowSessionId = alternateDate ? 48009 : futureSessions[date] ?? 46009;
      const rowStatus = alternateDate ? attendanceStatus : sessionStatusOf(rowSessionId);
      const planned = alternateDate ? undefined : activePlannedAbsence(46008, rowSessionId);
      attendanceCompletions.push(date);
      return route.fulfill({ json: {
        date,
        items: [{
          version: rowSessionId === 46009 || alternateDate ? attendanceVersion : futureSessionVersion.get(rowSessionId) ?? 0, inputSource: rowSessionId === 46009 || alternateDate ? attendanceInputSource : futureSessionStatus.has(rowSessionId) ? "OPERATOR" : null,
          attendanceId: rowStatus === "NOT_ARRIVED" ? null : 46010,
          enrollmentId: alternateDate ? 48008 : 46008,
          sessionId: rowSessionId,
          plannedAbsence: planned ? { id: planned.id, reason: planned.reason, createdByName: planned.createdByName, version: planned.version } : null,
          studentId: alternateDate ? 48 : 4,
          studentName: alternateDate ? "날짜 B 학생" : "샘플학생01",
          grade: "초5",
          courseId: 46001,
          courseName: "Python C1",
          instructorId: 2,
          instructorName: "Young",
          scheduledAt: "10:00:00",
          checkedAt: rowStatus === "NOT_ARRIVED" ? null : "2026-08-22T01:01:00Z",
          status: rowStatus,
          guardianRelationship: "MOTHER",
          guardianName: "김보호",
          guardianPhone: "010-****-5678",
          smsStatus: attendanceSmsStatus,
        }],
        summary: {
          totalCount: 1,
          checkedCount: rowStatus === "PRESENT" || rowStatus === "LATE" ? 1 : 0,
          lateCount: rowStatus === "LATE" ? 1 : 0,
          notArrivedCount: rowStatus === "NOT_ARRIVED" ? 1 : 0,
          absentCount: rowStatus === "ABSENT" ? 1 : 0,
          smsAttentionCount: attendanceSmsStatus === "FAILED" ? 1 : 0,
        },
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      } });
    }
    if (path.endsWith("/attendance/makeups") && request.method() === "GET") {
      return route.fulfill({ json: {
        items: [
          { id: 701, contactRequested: options.makeupContact, originalInstructorId: 2, attendanceId: 801, enrollmentId: 51, studentId: 4, studentName: "샘플학생01", grade: "초5", courseName: "Python C1", absentDate: "2026-08-20", absenceReason: "학교 행사", assignedAccountId: null, assignedAccountName: null, replacementCourseId: null, replacementCourseName: null, replacementClassSessionId: null, scheduledAt: null, status: "REQUESTED", skipReason: null, noticeStatus: "NOT_SENT", noticeRequestedAt: null, completedAt: null, version: 0 },
          { id: 702, attendanceId: 802, enrollmentId: 52, studentId: 5, studentName: "이서윤", grade: "초5", courseName: "Python C1", absentDate: "2026-08-21", absenceReason: "가족 일정", assignedAccountId: 2, assignedAccountName: "Young", replacementCourseId: 71, replacementCourseName: "Python C1", replacementClassSessionId: null, scheduledAt: "2026-08-27T06:00:00Z", status: "SCHEDULED", skipReason: null, noticeStatus: "REQUESTED", noticeRequestedAt: "2026-08-25T01:00:00Z", completedAt: null, version: 1 },
        ],
        summary: { requestedCount: 1, scheduledCount: 1, completedCount: 0 },
        page: 0,
        size: 100,
        totalElements: 2,
        totalPages: 1,
      } });
    }
    const attendanceMatch = path.match(/\/attendance\/enrollments\/(\d+)\/sessions\/(\d+)$/);
    if (attendanceMatch && request.method() === "PUT") {
      if (options.attendanceMutationDelayMs) await new Promise((resolve) => setTimeout(resolve, options.attendanceMutationDelayMs));
      if (options.attendanceMutationNetworkError) return route.abort("connectionfailed");
      if (options.attendanceMutationStatus) return route.fulfill({ status: options.attendanceMutationStatus, json: {} });
      const body = request.postDataJSON() as { status: string };
      attendanceMutations.push({ enrollmentId: attendanceMatch[1], sessionId: attendanceMatch[2], status: body.status });
      closePlannedAbsence(Number(attendanceMatch[1]), Number(attendanceMatch[2]), body.status);
      if (sessionDates.has(Number(attendanceMatch[2]))) {
        const sessionId = Number(attendanceMatch[2]);
        futureSessionStatus.set(sessionId, body.status);
        futureSessionVersion.set(sessionId, (futureSessionVersion.get(sessionId) ?? 0) + 1);
        return route.fulfill({ json: { id: 46031, enrollmentId: Number(attendanceMatch[1]), classSessionId: sessionId, status: body.status, checkedAt: "2026-08-22T01:01:00Z", modifiedByAccountId: 2, modifiedByName: "Young", version: futureSessionVersion.get(sessionId), inputSource: "OPERATOR" } });
      }
      attendanceVersion += 1; attendanceInputSource = "OPERATOR";
      attendanceStatus = body.status;
      attendanceSmsStatus = body.status === "PRESENT" ? "FAILED" : "NOT_SENT";
      return route.fulfill({ json: {
        id: 46010,
        enrollmentId: Number(attendanceMatch[1]),
        classSessionId: Number(attendanceMatch[2]),
        status: body.status,
        checkedAt: "2026-08-22T01:01:00Z",
        modifiedByAccountId: 2,
        modifiedByName: "Young",
        version: attendanceVersion, inputSource: attendanceInputSource,
      } });
    }
    const registrationsMatch = path.match(/\/contests\/(\d+)\/registrations$/);
    if (registrationsMatch && request.method() === "GET") {
      if (contestRegistrationsFailure && Number(registrationsMatch[1]) === 1401) { contestRegistrationsFailure = false; return route.fulfill({ status: 500, json: { code: "INTERNAL_ERROR", message: "접수 명단을 불러오지 못했습니다." } }); }
      return route.fulfill({ json: Number(registrationsMatch[1]) === 1401 ? [
        { id: 3101, contestId: 1401, studentId: 4, studentName: "샘플학생01", grade: "초5", registrationStatus: "SUBMITTED", resultRecordId: 4701, result: "AWARDED", award: "장려상", version: 1 },
        { id: 3102, contestId: 1401, studentId: 5, studentName: "이서윤", grade: null, registrationStatus: "PREPARING", resultRecordId: null, result: null, award: null, version: 0 },
        { id: 3103, contestId: 1401, studentId: 6, studentName: "박하늘", grade: "중1", registrationStatus: "CANCELLED", resultRecordId: null, result: null, award: null, version: 2 },
      ] : [] });
    }
    if (path.endsWith("/contests/review/sources") && request.method() === "GET") return route.fulfill({ json: contestSources });
    if (path.endsWith("/contests/review/sources") && request.method() === "POST") {
      if (contestSourceCreateStatus) {
        const status = contestSourceCreateStatus;
        contestSourceCreateStatus = undefined;
        return route.fulfill({ status, json: { message: "이미 등록된 공식 출처인지 확인해 주세요." } });
      }
      const body = request.postDataJSON() as { name: string; baseUrl: string; adapterKey: string; parserVersion: string; active: boolean };
      contestSourceMutations.push(body);
      const allowedHost = body.adapterKey === "nypc" ? "new.nypc.co.kr" : body.adapterKey === "koi" ? "koi.or.kr" : body.adapterKey === "kcf" ? "kcf.or.kr" : "unknown.invalid";
      const saved = { id: ++contestSourceSequence, ...body, allowedHost, collectionStatus: "NEVER", lastAttemptAt: null, lastSuccessAt: null, lastFailureCode: null, version: 0 } as typeof contestSources[number];
      contestSources = [saved, ...contestSources];
      return route.fulfill({ status: 201, json: saved });
    }
    const contestCollectMatch = path.match(/\/contests\/review\/sources\/(\d+)\/collect$/);
    if (contestCollectMatch && request.method() === "POST") {
      const current = contestSources.find((item) => item.id === Number(contestCollectMatch[1]))!;
      const saved = { ...current, collectionStatus: "SUCCESS", lastAttemptAt: "2026-08-26T02:00:00Z", lastSuccessAt: "2026-08-26T02:00:00Z", version: current.version + 1 } as typeof current;
      contestSources = contestSources.map((item) => item.id === saved.id ? saved : item);
      return route.fulfill({ json: { source: saved, candidate: null, candidateAvailable: false } });
    }
    if (path.endsWith("/contests/review/candidates") && request.method() === "GET") return route.fulfill({ json: contestCandidates });
    const contestDiffMatch = path.match(/\/contests\/review\/candidates\/(\d+)\/diff$/);
    if (contestDiffMatch && request.method() === "GET") {
      const candidate = contestCandidates.find((item) => item.id === Number(contestDiffMatch[1]))!;
      const contestId = new URL(request.url()).searchParams.get("contestId");
      const current = contests.find((item) => item.id === Number(contestId)) ?? null;
      const changedFields = current ? ["name", "summary", "officialUrl", "schedule"] : ["name", "organizer", "summary", "fit", "officialUrl", "schedule", "preparation"];
      return route.fulfill({ json: { candidate, contest: current, changedFields, fields: Object.fromEntries(changedFields.map((field) => [field, { current: current?.[field as keyof typeof current] ?? null, candidate: candidate[field as keyof typeof candidate], changed: true }])) } });
    }
    const candidateEditMatch = path.match(/\/contests\/review\/candidates\/(\d+)$/);
    if (candidateEditMatch && request.method() === "PUT") {
      const current = contestCandidates.find((item) => item.id === Number(candidateEditMatch[1]))!;
      const saved = { ...current, ...(request.postDataJSON() as Record<string, unknown>), version: current.version + 1 } as typeof current;
      contestCandidates = contestCandidates.map((item) => item.id === saved.id ? saved : item);
      return route.fulfill({ json: saved });
    }
    const candidateDecisionMatch = path.match(/\/contests\/review\/candidates\/(\d+)\/(publish|reject)$/);
    if (candidateDecisionMatch && request.method() === "POST") {
      const current = contestCandidates.find((item) => item.id === Number(candidateDecisionMatch[1]))!;
      const saved = { ...current, status: candidateDecisionMatch[2] === "publish" ? "PUBLISHED" : "REJECTED", reviewedByAccountId: 1, reviewedAt: "2026-08-26T03:00:00Z", version: current.version + 1 } as typeof current;
      contestCandidates = contestCandidates.map((item) => item.id === saved.id ? saved : item);
      if (candidateDecisionMatch[2] === "publish") {
        const body = request.postDataJSON() as { contestId: number | null };
        const existing = contests.find((item) => item.id === body.contestId);
        const published = { ...(existing ?? contests[0]), ...saved, id: existing?.id ?? ++contestSequence, status: "PUBLISHED", updatedByAccountId: 1, updatedAt: "2026-08-26T03:00:00Z" } as typeof contests[number];
        contests = [published, ...contests.filter((item) => item.id !== published.id)];
        return route.fulfill({ json: { candidate: saved, contest: published } });
      }
      return route.fulfill({ json: saved });
    }
    if (path.endsWith("/contests") && request.method() === "GET") {
      return route.fulfill({ json: accountLoginId === "sample-student" ? contests.filter((contest) => contest.status === "PUBLISHED") : contests });
    }
    if (path.endsWith("/contests") && request.method() === "POST") {
      if (contestCreateStatus) {
        const status = contestCreateStatus;
        contestCreateStatus = undefined;
        return route.fulfill({ status, json: { message: "대회 초안을 저장하지 못했습니다." } });
      }
      const body = request.postDataJSON() as Record<string, unknown>;
      const saved = { ...body, id: ++contestSequence, status: "DRAFT", version: 0, updatedByAccountId: 1, updatedAt: "2026-08-26T01:00:00Z" };
      contests = [saved as typeof contests[number], ...contests];
      return route.fulfill({ status: 201, json: saved });
    }
    const contestMatch = path.match(/\/contests\/(\d+)$/);
    if (contestMatch && request.method() === "DELETE") {
      if (contestDeleteStatus) {
        const status = contestDeleteStatus;
        contestDeleteStatus = undefined;
        return route.fulfill({ status, json: { message: "대회 정보가 다른 관리자에 의해 변경되었습니다." } });
      }
      const id = Number(contestMatch[1]);
      contests = contests.filter((contest) => contest.id !== id);
      contestCandidates = contestCandidates.map((candidate) => candidate.contestId === id ? { ...candidate, contestId: null } : candidate);
      return route.fulfill({ status: 204, body: "" });
    }
    if (contestMatch && request.method() === "PUT") {
      const id = Number(contestMatch[1]);
      const body = request.postDataJSON() as Record<string, unknown>;
      const current = contests.find((contest) => contest.id === id)!;
      const saved = { ...current, ...body, version: current.version + 1, updatedByAccountId: 1, updatedAt: "2026-08-26T01:00:00Z" } as typeof current;
      contests = contests.map((contest) => contest.id === id ? saved : contest);
      return route.fulfill({ json: saved });
    }
    const contestStatusMatch = path.match(/\/contests\/(\d+)\/(publish|end)$/);
    if (contestStatusMatch && request.method() === "POST") {
      const id = Number(contestStatusMatch[1]);
      const current = contests.find((contest) => contest.id === id)!;
      const saved = { ...current, status: contestStatusMatch[2] === "publish" ? "PUBLISHED" : "ENDED", version: current.version + 1, updatedAt: "2026-08-26T01:00:00Z" } as typeof current;
      contests = contests.map((contest) => contest.id === id ? saved : contest);
      return route.fulfill({ json: saved });
    }
    if (path.endsWith("/class-logs/missing")) return route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
    return route.fulfill({ status: 404, json: {} });
  });
  await installCurriculumBoardMock(page);
  await workspaceServer().install(page, () => accountLoginId === "sample-student"
    ? { role: "STUDENT", accountId: 3, studentId: 4 } : { role: "INSTRUCTOR", accountId: 2 });
  return {
    allowSchedule: () => { rejectSchedule = false; },
    getRefreshCalls: () => refreshCalls,
    getScheduleCalls: () => scheduleCalls,
    getScheduleUrls: () => scheduleUrls,
    getAttendanceMutations: () => attendanceMutations,
    getPlannedAbsenceMutations: () => plannedAbsenceMutations,
    getPlannedAbsences: () => plannedAbsences,
    getAttendanceDates: () => attendanceDates,
    getAttendanceRequestCount: (date: string) => attendanceRequestCounts.get(date) ?? 0,
    getAttendanceCompletionCount: (date: string) => attendanceCompletions.filter((item) => item === date).length,
    getStudentMutations: () => studentMutations,
    getCertificationMutations: () => certificationMutations,
    getExternalAccountMutations: () => externalAccountMutations,
    getInstructorMutations: () => instructorMutations,
    getInstructorLifecycleMutations: () => instructorLifecycleMutations,
    getInstructorProfileMutations: () => instructorProfileMutations,
    getInstructorClassMutations: () => instructorClassMutations,
    getFeedbackMutations: () => feedbackMutations,
    getLessonDeletions: () => lessonDeletions,
    getLessonMutations: () => lessonMutations,
    getLessonCollectionMutations: () => lessonCollectionMutations,
    getClassLessonAssignmentMutations: () => classLessonAssignmentMutations,
    getLessonCodeRuns: () => lessonCodeRuns,
    getLessonUploadRequests: () => lessonUploadRequests,
    getOperationMutations: () => operationMutations,
    getOperationPaths: () => operationPaths,
    getClassStudentNoteMutations: () => classStudentNoteMutations,
    getStudentListCalls: () => studentListCalls,
    getOperationStudentCandidateCalls: () => operationStudentCandidateCalls,
    getCurriculumMutations: () => curriculumMutations,
    getContestRecordMutations: () => contestRecordMutations,
    getCurriculumCourseQueries: () => curriculumCourseQueries,
    getScheduleMutations: () => scheduleMutations,
    setAssessmentRemainingSeconds: (remainingSeconds: number, serverNow = Date.now()) => {
      const expiresAt = new Date(serverNow + remainingSeconds * 1000).toISOString();
      assessmentAttempt = { ...assessmentAttempt, remainingSeconds, expiresAt };
      Object.assign(assessmentAssignment, { remainingSeconds, expiresAt });
    },
    getAssessmentMutations: () => assessmentMutations,
    getMessageMutations: () => messageMutations,
    getCounselingMutations: () => counselingMutations,
    getContestSourceMutations: () => contestSourceMutations,
    setAccountCapabilities: (capabilities: string[]) => { accountCapabilities = [...capabilities]; },
  };
}

export const test = base.extend<{ coreApiMock: void }>({
  coreApiMock: [async ({ page }, use) => {
    await installAuthMock(page);
    await use();
  }, { auto: true }],
});

export async function loginAs(page: import("@playwright/test").Page, accountLabel: string, options: { expectAuthenticatedPage?: boolean } = {}) {
  await page.getByRole("button", { name: accountLabel, exact: true }).click();
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  if (options.expectAuthenticatedPage !== false) {
    await expect(page.getByRole("heading", { name: "로그인", exact: true })).toBeHidden();
  }
}

export async function loginWithCredentials(page: import("@playwright/test").Page, loginId: string) {
  await page.getByLabel("아이디", { exact: true }).fill(loginId);
  await page.getByLabel("비밀번호", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByRole("heading", { name: "로그인", exact: true })).toBeHidden();
}

export async function expectDialogFitsViewport(
  page: import("@playwright/test").Page,
  dialog: import("@playwright/test").Locator,
) {
  await expect(dialog).toBeVisible();
  // Drawer entry starts outside the viewport; measure its settled layout.
  await dialog.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
  const viewport = page.viewportSize();
  const box = await dialog.boundingBox();
  expect(viewport).not.toBeNull();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
}
