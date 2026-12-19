import type { TeacherPermissions } from "../models";

export const teachers = ["Young", "Hyun", "James", "Ian", "Jun", "Demian", "Julie"];

export const defaultTeacherPermissions: TeacherPermissions = {
  scheduleEdit: false,
  attendanceManage: true,
  studentRecords: true,
  feedbackWrite: true,
  studentAccountCreate: false,
  materialsEdit: false,
};

export const initialTeacherPermissions: Record<string, TeacherPermissions> = Object.fromEntries(
  teachers.map((teacher) => [teacher, { ...defaultTeacherPermissions }]),
);
