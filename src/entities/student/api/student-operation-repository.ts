import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { asArray, asEnum, asId, asIsoDate, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";

export type OperationScope = "CAMPUS" | "ASSIGNED";
export type SemesterProgress = { startDate: string; endDate: string; currentWeek: number; totalWeeks: number };
export type OperationAttendance = { from: string; to: string; denominator: number; present: number; late: number; absent: number; notArrived: number };
export type StudentOperationSummary = { studentId: string; instructorIds: string[]; attendanceSummary: OperationAttendance; semesterAttendance?: OperationAttendance | null; unwrittenFeedbackCount: number; semesterProgress: SemesterProgress };
export type OperationSummaries = { scope: OperationScope; semesterId: string; asOf: string; items: StudentOperationSummary[] };
export type ReturnAlerts = { scope: OperationScope; asOf: string; items: { studentId: string; studentName: string; pauseId: string; returnDate: string; alertStartDate: string }[] };
export type OperationQuery<T> = { data: T | null; isLoading: boolean; error: Error | null; retry: () => void };
const id = (value: unknown, key: string) => String(asId(value, key));
const parseAttendance = (value: unknown): OperationAttendance => { const a = asRecord(value); return { from: asIsoDate(a.from, "from"), to: asIsoDate(a.to, "to"), denominator: asNonNegativeInteger(a.denominator, "denominator"), present: asNonNegativeInteger(a.present, "present"), late: asNonNegativeInteger(a.late, "late"), absent: asNonNegativeInteger(a.absent, "absent"), notArrived: asNonNegativeInteger(a.notArrived, "notArrived") }; };
const scope = (value: unknown) => asEnum(asRecord(value).kind, ["CAMPUS", "ASSIGNED"] as const, "scope.kind");

export async function getOperationSummaries(requester: AuthenticatedRequester, semesterId: string, filter: { studentId: string } | { studentIds: string[] }, signal?: AbortSignal): Promise<OperationSummaries> {
  const params = new URLSearchParams({ semesterId });
  if ("studentId" in filter) params.set("studentId", filter.studentId);
  else filter.studentIds.forEach(value => params.append("studentIds", value));
  const { data } = await requester.request(`/v1/students/operation-summaries?${params}`, { signal });
  const r = asRecord(data);
  return { scope: scope(r.scope), semesterId: id(r.semesterId, "semesterId"), asOf: asIsoDate(r.asOf, "asOf"), items: asArray(r.items, "items").map(value => {
    const item = asRecord(value), p = asRecord(item.semesterProgress);
    return { studentId: id(item.studentId, "studentId"), instructorIds: asArray(item.instructorIds, "instructorIds").map(value => id(value, "instructorId")), unwrittenFeedbackCount: asNonNegativeInteger(item.unwrittenFeedbackCount, "unwrittenFeedbackCount"),
      attendanceSummary: parseAttendance(item.attendanceSummary),
      semesterAttendance: item.semesterAttendance == null ? null : parseAttendance(item.semesterAttendance),
      semesterProgress: { startDate: asIsoDate(p.startDate, "startDate"), endDate: asIsoDate(p.endDate, "endDate"), currentWeek: asNonNegativeInteger(p.currentWeek, "currentWeek"), totalWeeks: asNonNegativeInteger(p.totalWeeks, "totalWeeks") } };
  }) };
}
export async function getReturnAlerts(requester: AuthenticatedRequester, signal?: AbortSignal): Promise<ReturnAlerts> {
  const { data } = await requester.request("/v1/operations/return-alerts", { signal });
  const r = asRecord(data);
  return { scope: scope(r.scope), asOf: asIsoDate(r.asOf, "asOf"), items: asArray(r.items, "items").map(value => {
    const item = asRecord(value);
    return { studentId: id(item.studentId, "studentId"), studentName: asString(item.studentName, "studentName"), pauseId: id(item.pauseId, "pauseId"), returnDate: asIsoDate(item.returnDate, "returnDate"), alertStartDate: asIsoDate(item.alertStartDate, "alertStartDate") };
  }) };
}
