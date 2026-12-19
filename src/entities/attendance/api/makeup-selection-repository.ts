import type { MakeupCandidates, MakeupCandidateHistory, MakeupDirectInput, MakeupRegistrationInput } from "../makeup-selection";
import type { AttendanceRequester } from "./attendance-repository";
import { asArray, asBoolean, asEnum, asId, asIsoDate, asIsoInstant, asIsoTime, asNonNegativeInteger, asNullableId, asNullableIsoInstant, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";

const root = "/v1/attendance/makeups";
const id = (value: string) => asId(Number(value), "id");
export const parseCandidates = (value: unknown): MakeupCandidates => {
  const v = asRecord(value);
  return {
    makeupId: String(asId(v.makeupId, "makeupId")), version: asNonNegativeInteger(v.version, "version"),
    timezone: asString(v.timezone, "timezone"), from: asIsoDate(v.from, "from"), through: asIsoDate(v.through, "through"),
    state: asEnum(v.state, ["PREPARING", "SHARED", "CLOSED"] as const, "state"),
    sharedAt: asNullableIsoInstant(v.sharedAt, "sharedAt"), message: asNullableString(v.message, "message"),
    items: asArray(v.items, "items").map((value) => {
      const c = asRecord(value);
      return { ...(c.slotKey == null ? {} : {
        slotKey: asString(c.slotKey, "slotKey"), kind: asEnum(c.kind, ["BEFORE", "AFTER", "CROSS"] as const, "kind"),
        ...(c.replacedDate == null ? {} : { replacedDate: asIsoDate(c.replacedDate, "replacedDate") }),
      }), sessionId: String(asId(c.sessionId, "sessionId")), classId: String(asId(c.classId, "classId")), className: asString(c.className, "className"),
        courseId: String(asId(c.courseId, "courseId")), instructorId: String(asId(c.instructorId, "instructorId")), instructorName: asString(c.instructorName, "instructorName"),
        date: asIsoDate(c.date, "date"), startsAt: asIsoTime(c.startsAt, "startsAt"), endsAt: asIsoTime(c.endsAt, "endsAt"), room: asNullableString(c.room, "room"),
        excluded: asBoolean(c.excluded, "excluded"), past: asBoolean(c.past, "past") };
    }),
  };
};
export const getCandidates = async (requester: AttendanceRequester, makeupId: string) => parseCandidates((await requester.request(`${root}/${id(makeupId)}/candidates?hourly=true`)).data);
export const getCandidateHistory = async (requester: AttendanceRequester, makeupId: string): Promise<MakeupCandidateHistory[]> => {
  const response = await requester.request(`${root}/${id(makeupId)}/candidate-history`);
  return asArray(response.data, "history").map((value) => {
    const v = asRecord(value);
    const sessionId = asNullableId(v.sessionId, "sessionId"), actorAccountId = asNullableId(v.actorAccountId, "actorAccountId");
    return { id: String(asId(v.id, "id")), sessionId: sessionId === null ? null : String(sessionId), excluded: asBoolean(v.excluded, "excluded"),
      reason: asString(v.reason, "reason"), actorAccountId: actorAccountId === null ? null : String(actorAccountId), occurredAt: asIsoInstant(v.occurredAt, "occurredAt") };
  });
};
const reasonText = (reason: string) => {
  if (!reason.trim() || reason.trim().length > 500) throw new Error("사유를 1~500자로 입력해 주세요.");
  return reason.trim();
};
export const excludeCandidate = async (requester: AttendanceRequester, makeupId: string, sessionId: string, excluded: boolean, reason: string, version: number) =>
  parseCandidates((await requester.request(`${root}/${id(makeupId)}/candidates/${id(sessionId)}/exclusion`, { method: "PUT", body: { excluded, reason: reasonText(reason), version } })).data);
export const shareCandidates = async (requester: AttendanceRequester, makeupId: string, sendNotice: boolean, version: number, slotKeys?: string[]) =>
  parseCandidates((await requester.request(`${root}/${id(makeupId)}/share`, { method: "PUT", body: { sendNotice, version, ...(slotKeys && { slotKeys }) } })).data);
const validateRegistration = (value: unknown) => {
  const v = asRecord(value);
  asId(v.id, "id"); asNonNegativeInteger(v.version, "version");
  asEnum(v.status, ["REQUESTED", "SCHEDULED", "COMPLETED", "SKIPPED"] as const, "status");
  asNullableId(v.replacementSessionId, "replacementSessionId"); asNullableIsoInstant(v.scheduledAt, "scheduledAt"); asNullableString(v.reason, "reason");
};
export const registerMakeup = async (requester: AttendanceRequester, makeupId: string, input: MakeupRegistrationInput, version: number) =>
  validateRegistration((await requester.request(`${root}/${id(makeupId)}/registration`, { method: "PUT", body: { ...input, replacementSessionId: id(input.replacementSessionId), reason: reasonText(input.reason), version } })).data);
export const directMakeup = async (requester: AttendanceRequester, input: MakeupDirectInput) =>
  validateRegistration((await requester.request(`${root}/direct`, { method: "POST", body: { ...input, studentId: id(input.studentId), enrollmentId: id(input.enrollmentId), absentSessionId: id(input.absentSessionId), replacementSessionId: id(input.replacementSessionId), reason: reasonText(input.reason) } })).data);
export const cancelMakeup = async (requester: AttendanceRequester, makeupId: string, reason: string, version: number) =>
  validateRegistration((await requester.request(`${root}/${id(makeupId)}/cancel`, { method: "PUT", body: { reason: reasonText(reason), version } })).data);
