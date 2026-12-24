import { parseReportSections } from "../../portal-report/api";
import { parseReportAttendance } from "./report-attendance-parser";
import { parseReportBlockContent } from "./report-block-parser";
import { asArray, asBoolean, asEnum, asId, asIsoDate, asIsoInstant, asIsoTime, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import { curriculumNodeIds } from "../../curriculum/models";
import type { ParentAttendance, ParentChallenge, ParentCurriculum, ParentMakeup, ParentPage, ParentReport, ParentReportPlan, ParentScheduleEntry, ParentSession, ParentSummary, ParentWork } from "../models";

export const id = (v: unknown, p: string) => String(asId(v, p));
export const nullable = <T>(v: unknown, p: string, parse: (v: unknown, p: string) => T): T | null => v === null ? null : parse(v, p);
export const list = <T>(v: unknown, p: string, parse: (v: unknown, p: string) => T) => asArray(v, p).map((item, i) => parse(item, `${p}[${i}]`));
export const parseParentPage = <T>(v: unknown, parse: (v: unknown, p: string) => T): ParentPage<T> => {
  const o = asRecord(v); const size = asId(o.size, "response.size");
  if (size > 100) throw new WireContractError("response.size", "1..100");
  return { items: list(o.items, "response.items", parse), total: asNonNegativeInteger(o.total, "response.total"), page: asNonNegativeInteger(o.page, "response.page"), size };
};
const reportContext = (o: Record<string, unknown>, p: string) => ({ semesterId: id(o.semesterId, p + ".semesterId"), semesterName: asString(o.semesterName, p + ".semesterName"), courseId: id(o.courseId, p + ".courseId"), courseName: asString(o.courseName, p + ".courseName"), phase: asEnum(o.phase, ["BEGINNING", "MIDDLE", "ENDING"] as const, p + ".phase") });
export const parseParentReport = (v: unknown, p = "response"): ParentReport => {
  const o = asRecord(v, p);
  const blockContent = parseReportBlockContent(o, p);
  // schemaVersion 2 reports carry blocks instead of the three sections.
  if (o.kind === "REPORT" && o.sections === null && !blockContent) throw new WireContractError(p + ".sections", "report sections");
  return { ...(blockContent ? { blockContent } : {}), ...reportContext(o, p), id: id(o.id, p + ".id"), authorName: asString(o.authorName, p + ".authorName"), body: asString(o.body, p + ".body"), sharedAt: asIsoInstant(o.sharedAt, p + ".sharedAt"), kind: asEnum(o.kind, ["REPORT", "LEGACY_FEEDBACK"] as const, p + ".kind"), sections: nullable(o.sections, p + ".sections", parseReportSections), attendanceSummary: parseReportAttendance(o.attendanceSummary), approvedWorks: list(o.approvedWorks, p + ".approvedWorks", parseParentWork), publisherName: nullable(o.publisherName, p + ".publisherName", asString) };
};
export const parseParentReportPlan = (v: unknown, p = "response"): ParentReportPlan => { const o = asRecord(v, p); return { ...reportContext(o, p), dueDate: nullable(o.dueDate, p + ".dueDate", asIsoDate) }; };
export const parseParentSummary = (v: unknown): ParentSummary => {
  const o = asRecord(v), a = asRecord(o.attendance, "response.attendance");
  const timezone = asString(o.timezone, "response.timezone");
  try { new Intl.DateTimeFormat("ko-KR", { timeZone: timezone }).format(); } catch { throw new WireContractError("response.timezone", "IANA timezone"); }
  return { studentName: asString(o.studentName, "response.studentName"), campusName: asString(o.campusName, "response.campusName"), timezone,
    latestReport: nullable(o.latestReport, "response.latestReport", parseParentReport), nextReport: nullable(o.nextReport, "response.nextReport", parseParentReportPlan),
    attendance: { total: asNonNegativeInteger(a.total, "attendance.total"), present: asNonNegativeInteger(a.present, "attendance.present"), late: asNonNegativeInteger(a.late, "attendance.late"), absent: asNonNegativeInteger(a.absent, "attendance.absent"), unconfirmed: asNonNegativeInteger(a.unconfirmed, "attendance.unconfirmed") },
    scheduledMakeups: asNonNegativeInteger(o.scheduledMakeups, "response.scheduledMakeups"), requestedMakeups: asNonNegativeInteger(o.requestedMakeups, "response.requestedMakeups"),
    nextClass: nullable(o.nextClass, "response.nextClass", (v, p) => { const c = asRecord(v, p); return { courseName: asString(c.courseName, p + ".courseName"), date: asIsoDate(c.date, p + ".date"), startsAt: asIsoTime(c.startsAt, p + ".startsAt"), endsAt: asIsoTime(c.endsAt, p + ".endsAt"), room: nullable(c.room, p + ".room", asString), instructorName: nullable(c.instructorName, p + ".instructorName", asString) }; }),
  };
};
export const parseParentCurriculum = (v: unknown): ParentCurriculum => {
  const o = asRecord(v), p = asRecord(o.position, "response.position");
  const node = (v: unknown, p: string) => asEnum(v, curriculumNodeIds, p);
  return { campusId: id(o.campusId, "response.campusId"), position: { ...(p.enrolledNodeIds === undefined ? {} : { enrolledNodeIds: list(p.enrolledNodeIds, "position.enrolledNodeIds", node) }), revision: asNonNegativeInteger(p.revision, "position.revision"), currentNodeId: nullable(p.currentNodeId, "position.currentNodeId", node), currentStageIndex: nullable(p.currentStageIndex, "position.currentStageIndex", asNonNegativeInteger), nextNodeId: nullable(p.nextNodeId, "position.nextNodeId", node), completedNodeIds: list(p.completedNodeIds, "position.completedNodeIds", node) } };
};
export const parseParentAttendance = (v: unknown, p = "response"): ParentAttendance => { const o = asRecord(v, p); return { id: id(o.id, p + ".id"), courseName: asString(o.courseName, p + ".courseName"), sessionNumber: asId(o.sessionNumber, p + ".sessionNumber"), date: asIsoDate(o.date, p + ".date"), startsAt: asIsoTime(o.startsAt, p + ".startsAt"), status: asEnum(o.status, ["PRESENT", "LATE", "ABSENT", "NOT_ARRIVED"] as const, p + ".status") }; };
export const parseParentMakeup = (v: unknown, p = "response"): ParentMakeup => { const o = asRecord(v, p); return { id: id(o.id, p + ".id"), courseName: asString(o.courseName, p + ".courseName"), absentSessionNumber: asId(o.absentSessionNumber, p + ".absentSessionNumber"), absentDate: asIsoDate(o.absentDate, p + ".absentDate"), status: asEnum(o.status, ["REQUESTED", "SCHEDULED", "COMPLETED", "SKIPPED"] as const, p + ".status"), scheduledAt: nullable(o.scheduledAt, p + ".scheduledAt", asIsoInstant), completedAt: nullable(o.completedAt, p + ".completedAt", asIsoInstant), replacementCourseName: nullable(o.replacementCourseName, p + ".replacementCourseName", asString) }; };
export const parseParentSchedule = (v: unknown, p = "response"): ParentScheduleEntry => { const o = asRecord(v, p); return { key: asString(o.key, p + ".key"), kind: asEnum(o.kind, ["REGULAR", "MAKEUP", "TEST"] as const, p + ".kind"), timeMeaning: asEnum(o.timeMeaning, ["START", "AVAILABLE_FROM", "DUE_AT"] as const, p + ".timeMeaning"), title: asString(o.title, p + ".title"), startsAt: asIsoInstant(o.startsAt, p + ".startsAt"), endsAt: nullable(o.endsAt, p + ".endsAt", asIsoInstant), room: nullable(o.room, p + ".room", asString), status: asString(o.status, p + ".status"), absentDate: nullable(o.absentDate, p + ".absentDate", asIsoDate) }; };
export const parseParentWork = (v: unknown, p = "response"): ParentWork => {
  const o = asRecord(v, p); return { id: id(o.id, p + ".id"), courseId: id(o.courseId, p + ".courseId"), courseName: asString(o.courseName, p + ".courseName"), title: asString(o.title, p + ".title"), description: asString(o.description, p + ".description"), tool: asEnum(o.tool, ["SCRATCH", "ENTRY", "TURTLE", "PYGAME", "STREAMLIT", "TKINTER", "PYQT", "OTHER"] as const, p + ".tool"), sourceUrl: nullable(o.sourceUrl, p + ".sourceUrl", asString), mediaType: asEnum(o.mediaType, ["NONE", "IMAGE", "VIDEO"] as const, p + ".mediaType"), mediaUrl: nullable(o.mediaUrl, p + ".mediaUrl", asString), mediaAltText: nullable(o.mediaAltText, p + ".mediaAltText", asString), featured: asBoolean(o.featured, p + ".featured"), publicComment: nullable(o.publicComment, p + ".publicComment", asString), publishedAt: asIsoInstant(o.publishedAt, p + ".publishedAt") };
};
export const parseParentChallenge = (v: unknown): ParentChallenge => { const o = asRecord(v); return { challengeToken: asString(o.challengeToken, "response.challengeToken"), expiresAt: asIsoInstant(o.expiresAt, "response.expiresAt") }; };
export const parseParentSession = (v: unknown): ParentSession => { const o = asRecord(v); return { sessionToken: asString(o.sessionToken, "response.sessionToken"), expiresAt: asIsoInstant(o.expiresAt, "response.expiresAt") }; };
