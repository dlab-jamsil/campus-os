import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import type { ClassLog, ClassLogNoteLink, CreateClassLog, MissingClassLogPage } from "../models";
import { getClassStudentNote } from "../../schedule/api/class-student-note-repository";
import { asArray, asEnum, asId, asIsoDate, asIsoInstant, asIsoTime, asNonNegativeInteger, asNullableId, asRecord, asString, parsePageFields, WireContractError } from "../../../shared/api/wire-contract";
import { isApiError } from "../../../shared/api/api-error";

const id = (value: unknown, path: string) => String(asId(value, path));
const uuid = (value: unknown, path: string) => {
  const result = asString(value, path);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result)) throw new WireContractError(path, "UUID");
  return result;
};
export const parseClassLog = (value: unknown): ClassLog => {
  const row = asRecord(value);
  const operationLogId = asNullableId(row.operationLogId, "response.operationLogId");
  return {
    id: id(row.id, "response.id"), sessionId: id(row.sessionId, "response.sessionId"),
    authorAccountId: id(row.authorAccountId, "response.authorAccountId"),
    clientSubmissionId: uuid(row.clientSubmissionId, "response.clientSubmissionId"),
    progress: asString(row.progress, "response.progress"), body: asString(row.body, "response.body"),
    version: asNonNegativeInteger(row.version, "response.version"),
    operationLogId: operationLogId === null ? null : String(operationLogId),
    studentNotes: asArray(row.studentNotes, "response.studentNotes").map((value, index) => {
      const note = asRecord(value, `response.studentNotes[${index}]`);
      return { enrollmentId: id(note.enrollmentId, "note.enrollmentId"), noteId: id(note.noteId, "note.noteId") };
    }),
    createdAt: asIsoInstant(row.createdAt, "response.createdAt"), updatedAt: asIsoInstant(row.updatedAt, "response.updatedAt"),
  };
};

export const parseMissingClassLogs = (value: unknown): MissingClassLogPage => {
  const row = asRecord(value);
  return { ...parsePageFields(row, "response"), items: asArray(row.items, "response.items").map((value, index) => {
    const path = `response.items[${index}]`; const item = asRecord(value, path);
    const instructorId = asNullableId(item.instructorId, `${path}.instructorId`);
    const timezone = asString(item.timezone, `${path}.timezone`);
    try { new Intl.DateTimeFormat("en", { timeZone: timezone }); } catch { throw new WireContractError(`${path}.timezone`, "IANA timezone"); }
    return {
      sessionId: id(item.sessionId, `${path}.sessionId`), classId: id(item.classId, `${path}.classId`),
      semesterId: id(item.semesterId, `${path}.semesterId`), className: asString(item.className, `${path}.className`),
      instructorId: instructorId === null ? null : String(instructorId),
      date: asIsoDate(item.date, `${path}.date`), startsAt: asIsoTime(item.startsAt, `${path}.startsAt`), endsAt: asIsoTime(item.endsAt, `${path}.endsAt`),
      timezone, endedAt: asIsoInstant(item.endedAt, `${path}.endedAt`), sessionType: asEnum(item.sessionType, ["REGULAR", "MAKEUP"] as const, `${path}.sessionType`),
      rosterCount: asNonNegativeInteger(item.rosterCount, `${path}.rosterCount`), presentCount: asNonNegativeInteger(item.presentCount, `${path}.presentCount`),
      lateCount: asNonNegativeInteger(item.lateCount, `${path}.lateCount`), absentCount: asNonNegativeInteger(item.absentCount, `${path}.absentCount`),
      unconfirmedCount: asNonNegativeInteger(item.unconfirmedCount, `${path}.unconfirmedCount`),
    };
  }) };
};
const sessionPath = (sessionId: string) => `/v1/class-logs/sessions/${encodeURIComponent(sessionId)}`;
export const getClassLog = async (requester: AuthenticatedRequester, sessionId: string): Promise<ClassLog | null> => {
  try { return parseClassLog((await requester.request(sessionPath(sessionId))).data); }
  catch (cause) { if (isApiError(cause) && cause.status === 404) return null; throw cause; }
};
export const getMissingClassLogs = async (requester: AuthenticatedRequester, input: { from: string; to: string; page: number }, signal?: AbortSignal) =>
  parseMissingClassLogs((await requester.request(`/v1/class-logs/missing?${new URLSearchParams({ ...input, page: String(input.page), size: "20" })}`, { signal })).data);
export const createClassLog = async (requester: AuthenticatedRequester, sessionId: string, input: CreateClassLog) =>
  parseClassLog((await requester.request(sessionPath(sessionId), { method: "POST", body: { ...input, studentNotes: input.studentNotes.map(note => ({ ...note, enrollmentId: asId(Number(note.enrollmentId), "enrollmentId") })) } })).data);
export const updateClassLog = async (requester: AuthenticatedRequester, sessionId: string, input: Pick<ClassLog, "version" | "progress" | "body">) =>
  parseClassLog((await requester.request(sessionPath(sessionId), { method: "PUT", body: input })).data);

export const getClassLogStudentNote = async (requester: AuthenticatedRequester, link: ClassLogNoteLink) => {
  const note = await getClassStudentNote(requester, link.noteId);
  if (note.id !== link.noteId || note.enrollmentId !== link.enrollmentId || note.classSessionId !== link.sessionId) {
    throw new WireContractError("response", "note linked to this session and enrollment");
  }
  return note;
};
