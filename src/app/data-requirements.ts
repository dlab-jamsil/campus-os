import type { PageId, TeacherPermissions, UserRole } from "../entities/models";

export type DataDomain =
  | "portfolio"
  | "accounts"
  | "attendance"
  | "certifications"
  | "contests"
  | "counseling"
  | "curriculum"
  | "dashboard"
  | "directory"
  | "externalAccounts"
  | "feedback"
  | "lessons"
  | "messages"
  | "operations"
  | "schedule"
  | "settings"
  | "teachers"
  | "testing";

export type DataRequirements = Record<DataDomain, boolean>;

const emptyRequirements = (): DataRequirements => ({
  portfolio: false,
  accounts: false,
  attendance: false,
  certifications: false,
  contests: false,
  counseling: false,
  curriculum: false,
  dashboard: false,
  directory: false,
  externalAccounts: false,
  feedback: false,
  lessons: false,
  messages: false,
  operations: false,
  schedule: false,
  settings: false,
  teachers: false,
  testing: false,
});

/** Declares the data dependencies of each route instead of activating every domain after login. */
export function getDataRequirements(
  page: PageId,
  role: UserRole,
  permissions: TeacherPermissions,
  learningDetail = false,
): DataRequirements {
  const required = emptyRequirements();
  required.dashboard = page === "dashboard" || (role === "student" && page === "progress");

  if (page === "dashboard") {
    if (role === "student") Object.assign(required, { curriculum: true, lessons: true });
    if (role === "admin" || role === "staff" || permissions.studentRecords) required.operations = true;
    // 운영 홈은 학기 노선 띠와 연락할 학생·보강 일정을 함께 보여준다.
    if (role === "admin" || role === "staff") Object.assign(required, { schedule: true, attendance: true });
    // 관리자 운영 홈은 캠퍼스 전체 작품 확인 대기열을 함께 보여준다.
    if (role === "admin") required.portfolio = true;
    if (role === "teacher") {
      required.schedule = true;
      required.attendance = permissions.attendanceManage;
      required.feedback = permissions.feedbackWrite;
      required.portfolio = permissions.studentRecords;
    }
  }

  if (role === "student" && (page === "portfolio" || page === "dashboard")) Object.assign(required, { portfolio: true, curriculum: true, dashboard: true });

  if ((page === "curriculum" || page === "progress" || page === "attendance") && (role === "admin" || role === "teacher" || permissions.scheduleEdit)) required.schedule = true;
  if (page === "schedule") Object.assign(required, { schedule: true, curriculum: true, teachers: true });
  if (page === "attendance") Object.assign(required, { attendance: true, curriculum: true, teachers: true });
  if (page === "operations") required.operations = true;
  if (page === "feedback") required.feedback = true;
  if (page === "students") Object.assign(required, {
    directory: true,
    teachers: true,
    certifications: true,
    curriculum: true,
    externalAccounts: true,
    feedback: true,
    schedule: true,
  });
  if (page === "counseling") Object.assign(required, { counseling: true, curriculum: true, schedule: true });
  if (page === "lessons" && !learningDetail) Object.assign(required, { lessons: true, curriculum: true, schedule: role !== "student" });
  if (page === "curriculum" || page === "progress") required.curriculum = true;
  if (page === "curriculum" && (role === "admin" || (role === "teacher" && permissions.studentRecords))) required.directory = true;
  if (page === "certifications") Object.assign(required, { certifications: true, curriculum: role === "admin" || role === "staff" });
  if (page === "testing") Object.assign(required, {
    testing: true,
    curriculum: role !== "student",
    directory: role !== "student",
  });
  if (page === "contests") required.contests = true;
  if (page === "messages") Object.assign(required, { messages: true, schedule: true, directory: true });
  if (page === "instructors") Object.assign(required, { teachers: true, curriculum: true });
  if (page === "accounts") required.accounts = true;
  if (page === "settings") required.settings = true;

  return required;
}
