import type { ClassMessageCommands } from "../messages/teacher-class-message-models";
import type { AttendanceRow } from "../models";
import type { ClassStudentNote } from "../schedule/api/class-student-note-repository";
import type { ProgressPlan } from "./progress-plan";

export type ClassLogNoteLink = { sessionId: string; enrollmentId: string; noteId: string };

export type ClassLog = {
  id: string;
  sessionId: string;
  authorAccountId: string;
  clientSubmissionId: string;
  progress: string;
  body: string;
  version: number;
  operationLogId: string | null;
  studentNotes: Array<{ enrollmentId: string; noteId: string }>;
  createdAt: string;
  updatedAt: string;
};

export type CreateClassLog = {
  clientSubmissionId: string;
  progress: string;
  body: string;
  studentNotes: Array<{ enrollmentId: string; body: string }>;
  deskHandoff: string | null;
};

export type MissingClassLog = {
  sessionId: string;
  classId: string;
  className: string;
  semesterId: string;
  instructorId: string | null;
  date: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  endedAt: string;
  sessionType: "REGULAR" | "MAKEUP";
  rosterCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  unconfirmedCount: number;
};
export type MissingClassLogPage = { items: MissingClassLog[]; page: number; size: number; totalElements: number; totalPages: number };
export type TeacherSession = {
  id: string;
  classId: string;
  date: string;
  startsAt: string;
  endsAt: string;
  time: string;
  course: string;
  room: string;
  roster: Array<{ id: string; name: string; grade: string }>;
};
export type SessionContext = Pick<TeacherSession, "id" | "classId" | "date">;
export type ExcludedStudent = { studentId: string; name: string; grade: string; reason: string };
export type SessionAttendance = { dayRoster: Pick<AttendanceRow, "studentId" | "student" | "grade">[]; rows: AttendanceRow[]; excluded: ExcludedStudent[]; exclusionError: boolean };
export type AttendanceSelection = { enrollmentId: string; status: Exclude<AttendanceRow["status"], "미도착"> };
export type AttendanceSaveResult = { attendance: SessionAttendance; savedCount: number; changedElsewhere: boolean };

/** Typed handoff for the separate #493 works review feature; the page owns placement. */
export type TeacherWorksContext = { accountId: string; sessionIds: string[] };

type Command<Input, Output> = { execute: (input: Input) => Promise<Output>; isPending: boolean; error: Error | null };
export type TeacherHomeWorkflow = {
  messages: ClassMessageCommands;
  query: { data: MissingClassLogPage; isLoading: boolean; error: Error | null; retry: () => void; setRange: (from: string) => void; setPage: (page: number) => void };
  commands: {
    loadAttendance: Command<SessionContext, SessionAttendance>;
    saveAttendance: Command<{ context: SessionContext; selections: AttendanceSelection[] }, AttendanceSaveResult>;
    loadLog: Command<string, ClassLog | null>;
    loadNote: Command<ClassLogNoteLink, ClassStudentNote>;
    loadProgressPlan: Command<{ classId: string; previousSessions: Array<{ id: string; date: string }> }, ProgressPlan>;
    saveLog: Command<{ sessionId: string; create: CreateClassLog } | { sessionId: string; update: Pick<ClassLog, "version" | "progress" | "body"> }, ClassLog>;
  };
  available: { attendance: boolean; records: boolean };
  scopeKey: string | null;
  refreshAfterSave: () => void;
};
