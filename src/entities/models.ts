import type { AttendanceInputSource } from "./attendance/input-source";
import type { ContactTask } from "./contact-task/contact-task";
import type { LessonAnswer, LessonAnswerRule, LessonQuestionBlock } from "./lesson/learning";
export type PageId =
  | "portfolio"
  | "dashboard"
  | "schedule"
  | "attendance"
  | "operations"
  | "students"
  | "payments"
  | "counseling"
  | "feedback"
  | "lessons"
  | "curriculum"
  | "progress"
  | "certifications"
  | "testing"
  | "typing"
  | "contests"
  | "messages"
  | "instructors"
  | "accounts"
  | "settings";

export type UserRole = "admin" | "teacher" | "staff" | "student";

export type FormField =
  | string
  | {
      label: string;
      type?: "text" | "select" | "date" | "time" | "textarea" | "checkbox" | "student-search";
      options?: string[];
      placeholder?: string;
      defaultValue?: string;
      readOnly?: boolean;
      helper?: string;
    };

export type DrawerState = {
  title: string;
  description: string;
  fields: FormField[];
  mentionable?: boolean;
  initialStudent?: string;
};

export type Row = { title: string; meta: string; tag: string; note: string };

export type ScheduleBoardCell = {
  title: string;
  students: string;
  roster?: { name: string; grade: string }[];
  note?: string;
  tone?: string;
  status?: "정상" | "보강" | "휴강" | "시간 변경" | "미배정";
};

export type WeekdayScheduleGroup = {
  day: string;
  tone: string;
  slots: { time: string; cells: Record<string, ScheduleBoardCell> }[];
};

export type OperationLog = Row & {
  date: string;
  time: string;
  author: string;
  assignees: string[];
  confirmedBy?: string[];
};

export type AttendanceRow = {
  checkedOutAt?: string;
  canCheckout?: boolean;
  attendanceNotice?: import("./attendance/api/today-attendance-dto").TodayAttendanceItemDto["attendanceNotice"];
  departureNotice?: import("./attendance/api/today-attendance-dto").TodayAttendanceItemDto["departureNotice"];
  version: number;
  inputSource: AttendanceInputSource;
  id: string;
  enrollmentId?: string;
  sessionId?: string;
  studentId?: string;
  courseId?: string;
  instructorId?: string;
  student: string;
  grade: string;
  course: string;
  teacher: string;
  scheduledAt: string;
  checkedAt: string;
  status: "출석" | "지각" | "미도착" | "결석";
  guardian: string;
  // 운영 홈 연락 행에 붙이는 관계 호칭(어머니·아버지·보호자). 홈에는 보호자 실명을 싣지 않는다(#487). 연결된 보호자가 없으면 비운다.
  guardianRole?: string;
  guardianPhone?: string;
  smsStatus: "발송 완료" | "발송 실패" | "대기" | "발송 안 함";
  // BE #430 이전 응답이나 출석·결석 행은 null이다.
  contactTask?: ContactTask | null;
  // BE #504 이 회차의 ACTIVE 결석 예정. 없으면 null이다.
  plannedAbsence?: import("./attendance/planned-absence").AttendancePlannedAbsence | null;
};

export type MakeupRow = {
  contactRequested?: boolean;
  originalInstructorId?: string;
  id: string;
  attendanceId?: string;
  enrollmentId?: string;
  studentId?: string;
  assignedAccountId?: string;
  courseId?: string;
  student: string;
  grade: string;
  course: string;
  absentDate: string;
  reason: string;
  teacher: string;
  scheduledDate: string;
  scheduledTime: string;
  status: "일정 필요" | "예정" | "완료" | "보강 안 함";
  notice: "안내 완료" | "안내 필요" | "안내 대기" | "발송 실패" | "해당 없음";
  version?: number;
};

export type ClassStudentMemo = {
  id: string;
  classKey: string;
  term: string;
  student: string;
  grade: string;
  course: string;
  teacher: string;
  date: string;
  body: string;
  enrollmentId?: string;
  sessionId?: string | null;
  version?: number;
};

export type ClassStudentMemoInput = ClassStudentMemo & { enrollmentId: string };

export type TeacherPermissions = {
  scheduleEdit: boolean;
  attendanceManage: boolean;
  studentRecords: boolean;
  feedbackWrite: boolean;
  studentAccountCreate: boolean;
  materialsEdit: boolean;
};

export type CourseDefinition = {
  id: string;
  name: string;
  category: string;
  code: string;
  target: string;
  description: string;
  durationMinutes: number;
  status: "운영 중" | "준비 중" | "보관됨";
  version: number;
};

export type CourseOption = Pick<CourseDefinition, "id" | "name">;

export type RoadmapGroup = {
  id: string;
  label: string;
  description: string;
  tone: string;
  order: number;
  version: number;
  nextGroupIds: string[];
  items: { id: string; courseId: string; courseName: string; detail: string; sequence: number; version: number; status?: "COMPLETED" | "CURRENT" | "UPCOMING" }[];
};

export type LearningProgram = {
  id: string;
  name: string;
  description: string;
  order: number;
  version: number;
  tracks: RoadmapGroup[];
};

export type Student = {
  name: string;
  grade: string;
  teacher: string;
  guardians: string[];
  guardianDetails?: { relation: string; name: string; phone: string; note: string }[];
  stage: string;
  certificate: string;
  certifications: { name: string; status: string }[];
  status: string;
  memo: string;
  feedbackStatus: string;
  feedbackDate: string;
  feedback: string;
};

export type LessonCodeLanguage = "python" | "javascript" | "typescript" | "html" | "css" | "text";

export type LessonContentBlock = { foldEnd?: string; speakerSide?: "left" | "right"; projectKey?: string; align?: "left" | "center" | "right" } & (
  | LessonQuestionBlock
  | { id: string; type: "media"; uploadId: string; alt: string; widthPercent?: number; crop?: import("./lesson/media-size").LessonImageCrop }
  | { id: string; type: "heading"; level: 2 | 3; text: string }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "list"; style: "unordered" | "ordered"; items: string[] }
  | { id: string; type: "code"; language: LessonCodeLanguage; code: string; presentation?: "idle"; purpose?: "example" | "practice"; tabTitle?: string }
  | { id: string; type: "output"; text: string }
  | { id: string; type: "practice"; title: string; body: string; tabTitle?: string }
  | { id: string; type: "callout"; tone: "info" | "tip" | "warning"; title: string; body: string }
  | { id: string; type: "divider" }
  | { id: string; type: "table"; rows: string[][]; header: boolean });

export type LegacyLessonSection = {
  id: string;
  title: string;
  body: string;
  bullets?: string[];
  code?: string;
  output?: string;
  practice?: string;
};

export type LessonResource = {
  id: string;
  uploadId?: string;
  sequence?: number;
  title: string;
  kind: "link" | "file";
  href?: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  visibility: "학생 공개" | "강사 전용";
};

export type LessonAttachmentUpload = {
  uploadId: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
};

export type LessonCodeRunInput = {
  lessonId: string;
  unitId: string;
  blockId: string;
  language: "python" | "javascript" | "typescript";
  code: string;
  input: string;
};

export type LessonCodeRuntime = {
  interactive?: boolean;
  version: string;
  language: Exclude<LessonCodeLanguage, "text">;
  mode: "execution" | "preview";
  available: boolean;
  failureCode: string | null;
  limits: Record<string, number>;
};

export type LessonCodeRuntimeQuery = {
  data: LessonCodeRuntime[];
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
};

export type LessonCodeRunResult = {
  ok: boolean;
  message: string;
  output: string;
  state: Record<string, string>;
};

export type LessonGradingRule = {
  comparison?: "EXACT" | "OUTPUT_CONTAINS" | "CODE_LINES";
  blockId: string;
  tests: { input: string; expectedOutput: string }[];
};

export type LessonUnitProgress = {
  graded?: boolean; score?: number | null;
  lastSubmission?: {message:string;submittedAt:string} | null;
  unitId: string;
  sequence: number;
  attemptCount: number;
  finalResult: "CORRECT" | "INCORRECT" | "EXECUTION_ERROR" | "READ" | null;
  completedAt: string | null;
  canProceed: boolean;
  completionType: "READING" | "SUBMISSION" | "QUESTIONS";
  answers?: LessonAnswer[];
  visitedAt?: string | null;
  submissionBlockIds: string[];
  correctSubmissionBlockIds?: string[];
  guideAvailable?: boolean;
  latestCorrectSubmissionBlockIds?: string[];
  readyQuestionBlockIds?: string[];
};

export type LessonProgress = { lessonId: string; units: LessonUnitProgress[] };

export type LessonCodeSubmissionInput = {
  lessonId: string;
  unitId: string;
  submissionId: string;
  blockId: string;
  language: "python";
  code: string;
};

export type LessonCodeSubmissionResult = {
  submissionId: string;
  unitId: string;
  attemptCount: number;
  executionSuccess: boolean;
  correct: boolean;
  message: string;
  output: string;
  submittedAt: string;
  completedAt: string | null;
  nextUnitAvailable: boolean;
};

export type LessonTutoringSession = {
  id: string;
  lessonId: string;
  unitId: string;
  studentId: string;
  instructorAccountId: string | null;
  blockId: string;
  status: "ACTIVE" | "ENDED" | "EXPIRED";
  revision: number;
  expiresAt: string;
  endedAt: string | null;
  createdAt: string;
};

export type LessonTutoringTicket = { ticket: string; expiresAt: string };

export type LessonTutoringEvent = {
  sessionId: string;
  revision: number;
  eventId: string;
  baseRevision: number;
  actorAccountId: string;
  actorRole: "INSTRUCTOR" | "STUDENT";
  type: "UPDATE" | "AWARENESS";
  payload: string;
  createdAt: string;
};

export type LessonTutoringStudent = {
  id: string;
  name: string;
  grade: string;
};

export type LessonTutoringAccess = {
  actor: { accountId: string; displayName: string; role: "teacher" | "student" };
  loadStudents: (lessonId: string, signal: AbortSignal) => Promise<LessonTutoringStudent[]>;
  openWorkspace: (input: { studentId?: string; lessonId: string; unitId: string; blockId: string; initialState: string }) => Promise<LessonTutoringSession>;
  events: (sessionId: string, afterRevision: number) => Promise<LessonTutoringEvent[]>;
  issueTicket: (sessionId: string) => Promise<LessonTutoringTicket>;
};

export type LessonUnit = {
  studyOptions?: import("./lesson/page-settings").LessonStudyOptions;
  settings?: import("./lesson/page-settings").LessonPageSettings;
  id?: string;
  sequence: number;
  title: string;
  legacyContent?: string;
  contentSchemaVersion?: 1;
  blocks: LessonContentBlock[];
  resources: LessonResource[];
  gradingRules?: LessonGradingRule[];
  answerRules?: LessonAnswerRule[];
};

export type Lesson = {
  id: string;
  importId?: string;
  courseId?: string;
  version?: number;
  unitId?: string;
  unitTitle?: string;
  legacyContent?: string;
  stageIds?: string[];
  classIds?: string[];
  collectionId?: string;
  title: string;
  course: string;
  level: string;
  visibility: string;
  summary: string;
  tags: string[];
  kind?: "document" | "external";
  href?: string;
  // API-backed document lessons keep every backend unit at this explicit boundary.
  // The root fields remain as a legacy single-unit input for older payloads and new chapters.
  units?: LessonUnit[];
  contentSchemaVersion?: 1;
  blocks?: LessonContentBlock[];
  resources?: LessonResource[];
  sections: LegacyLessonSection[];
};

export type LessonCollection = {
  published?: boolean; allStudents?: boolean;
  id: string;
  courseId?: string;
  version?: number;
  displayOrder?: number;
  title: string;
  course: string;
  summary: string;
  lessonIds: string[];
};

export type LessonClassOption = {
  id: string;
  courseId: string;
  semesterId: string;
  semesterName: string;
  name: string;
  dayOfWeek: "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";
  startTime: string;
  room: string;
};

export type LessonCollectionClassAssignment = {
  collectionId: string;
  courseId?: string;
  version: number;
  classIds: string[];
  partialClassIds: string[];
};

export type PlacementTestQuestion = {
  type: string;
  points: number;
  question: string;
  code: string;
  choices?: string[];
  answer: string;
};

export type PlacementTest = {
  id: string;
  title: string;
  stage: string;
  duration: string;
  description: string;
  questions: PlacementTestQuestion[];
};

export type PageProps = {
  onNotify: (message: string) => void;
  query?: string;
};
