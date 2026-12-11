import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { asArray, asId, asIsoDate, asIsoInstant, asIsoTime, asNullableIsoInstant, asNullableString, asRecord, asString, parsePageFields } from "../../../shared/api/wire-contract";

export type StudentProfileRecord = { id: string; date: string; course: string; author: string | null; body: string; status?: string };
export type StudentProfileRecords = { items: StudentProfileRecord[]; page: number; totalPages: number; totalElements: number };
export type StudentProfileRecordKind = "attendance" | "class-notes" | "makeups";
export async function getStudentProfileRecords(requester: AuthenticatedRequester, studentId: string, kind: StudentProfileRecordKind, page: number, signal?: AbortSignal): Promise<StudentProfileRecords> {
  const { data } = await requester.request(`/v1/students/${encodeURIComponent(studentId)}/${kind}?page=${page}&size=20`, { signal });
  const result = asRecord(data);
  const items = asArray(result.items, "items").map(value => {
    const r = asRecord(value);
    const course = asString(r.courseName, "courseName");
    if (kind === "attendance") return { id: String(asId(r.attendanceId, "attendanceId")), date: asIsoDate(r.sessionDate, "sessionDate"), course, author: asNullableString(r.instructorName, "instructorName"), body: asIsoTime(r.startsAt, "startsAt").slice(0, 5), status: asString(r.status, "status") };
    if (kind === "makeups") return { id: String(asId(r.makeupId, "makeupId")), date: asIsoDate(r.absentDate, "absentDate"), course, author: asNullableString(r.assignedInstructorName, "assignedInstructorName"), body: [asNullableString(r.absenceReason, "absenceReason"), formatScheduledAt(asNullableIsoInstant(r.scheduledAt, "scheduledAt")), asNullableString(r.replacementCourseName, "replacementCourseName"), asNullableString(r.skipReason, "skipReason")].filter(Boolean).join(" · "), status: asString(r.status, "status") };
    return { id: String(asId(r.noteId, "noteId")), date: asIsoInstant(r.recordedAt, "recordedAt"), course, author: asNullableString(r.authorName, "authorName"), body: asString(r.body, "body") };
  });
  return { items, ...parsePageFields(result, "response") };
}

function formatScheduledAt(value: string | null) {
  return value ? `보강 예정 ${new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}` : null;
}
