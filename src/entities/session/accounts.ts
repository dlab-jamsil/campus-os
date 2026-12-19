import type { TeacherPermissions } from "../models";
import type { AuthenticatedAccount } from "./api/auth-mapper";

export type DemoAccount = {
  label: string;
  loginId: string;
  password: string;
};

export const demoLoginEnabled = import.meta.env.DEV
  && import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS !== "false";

export const demoAccounts: DemoAccount[] = demoLoginEnabled ? [
  { label: "관리자", loginId: "admin", password: "demo" },
  { label: "Young 강사", loginId: "young", password: "demo" },
  { label: "샘플학생01", loginId: "sample-student", password: "demo" },
] : [];

export const getAccountPermissions = (account: AuthenticatedAccount): TeacherPermissions => {
  const capabilities = new Set(account.capabilities);
  return {
    attendanceManage: account.role === "admin" || capabilities.has("attendance-manage"),
    studentRecords: account.role === "admin" || capabilities.has("student-records"),
    feedbackWrite: account.role === "admin" || capabilities.has("feedback-write"),
    scheduleEdit: account.role === "admin" || capabilities.has("schedule-edit"),
    studentAccountCreate: account.role === "teacher" && capabilities.has("student-account-create"),
    materialsEdit: account.role === "admin" || capabilities.has("materials-edit"),
  };
};

export const emptyAccountPermissions: TeacherPermissions = {
  studentAccountCreate: false, attendanceManage: false, studentRecords: false, feedbackWrite: false, scheduleEdit: false, materialsEdit: false,
};

export const canRequestSchedule = (account: AuthenticatedAccount) => account.role === "admin"
  || account.role === "teacher"
  || (account.role === "staff" && account.capabilities.includes("schedule-edit"));

export const canRequestStudentDirectory = (account: AuthenticatedAccount) => account.role === "admin"
  || ((account.role === "staff" || account.role === "teacher") && account.capabilities.includes("student-records"));

export const canRequestOperationLogs = (account: AuthenticatedAccount) => account.role === "admin"
  || account.role === "staff"
  || (account.role === "teacher" && account.capabilities.includes("student-records"));

export const canRequestFeedback = (account: AuthenticatedAccount) => account.role === "admin"
  || (account.role === "teacher" && account.capabilities.includes("feedback-write"));
