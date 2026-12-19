import type { AttendanceRow } from "../models";
import type { ScheduleSession } from "../schedule/api/schedule-mapper";

export type MakeupCandidate = {
  slotKey?: string; kind?: "BEFORE" | "AFTER" | "CROSS"; replacedDate?: string;
  sessionId: string; classId: string; className: string; courseId: string;
  instructorId: string; instructorName: string; date: string; startsAt: string;
  endsAt: string; room: string | null; excluded: boolean; past: boolean;
};
export type MakeupCandidates = {
  makeupId: string; version: number; timezone: string; from: string; through: string;
  items: MakeupCandidate[]; state: "PREPARING" | "SHARED" | "CLOSED";
  sharedAt: string | null; message: string | null;
};
export type MakeupCandidateHistory = {
  id: string; sessionId: string | null; excluded: boolean; reason: string;
  actorAccountId: string | null; occurredAt: string;
};
export type MakeupRegistrationInput = { slotKey?: string; replacementSessionId: string; reason: string; sendNotice: boolean };
export type MakeupDirectInput = MakeupRegistrationInput & { studentId: string; enrollmentId: string; absentSessionId: string };
export type MakeupSelectionActions = {
  candidates: (id: string) => Promise<MakeupCandidates>;
  history: (id: string) => Promise<MakeupCandidateHistory[]>;
  exclude: (id: string, sessionId: string, excluded: boolean, reason: string, version: number) => Promise<MakeupCandidates>;
  share: (id: string, sendNotice: boolean, version: number, slotKeys?: string[]) => Promise<MakeupCandidates>;
  register: (id: string, input: MakeupRegistrationInput, version: number) => Promise<void>;
  direct: (input: MakeupDirectInput) => Promise<void>;
  cancel: (id: string, reason: string, version: number) => Promise<void>;
  attendance: (date: string) => Promise<AttendanceRow[]>;
  sessions: (date: string) => Promise<ScheduleSession[]>;
};
