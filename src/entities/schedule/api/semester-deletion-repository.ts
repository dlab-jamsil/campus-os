import { asBoolean, asId, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import type { AuthenticatedRequester } from "./schedule-repository";

export type SemesterDeletionPreview = {
  semesterId: string; name: string; version: number; defaultSemester: boolean;
  classCount: number; sessionCount: number; enrollmentCount: number; studentCount: number;
  attendanceCount: number; feedbackCount: number;
};
export type DeleteSemesterInput = { id: string; version: number; confirmationName: string };

const semesterId = (id: string) => asId(Number(id), "semesterId");
export const getSemesterDeletionPreview = async (requester: AuthenticatedRequester, id: string): Promise<SemesterDeletionPreview> => {
  const response = await requester.request(`/v1/academic/semesters/${semesterId(id)}/deletion-preview`);
  const record = asRecord(response.data);
  return {
    semesterId: String(asId(record.semesterId, "response.semesterId")), name: asString(record.name, "response.name"),
    version: asNonNegativeInteger(record.version, "response.version"), defaultSemester: asBoolean(record.defaultSemester, "response.defaultSemester"),
    classCount: asNonNegativeInteger(record.classCount, "response.classCount"), sessionCount: asNonNegativeInteger(record.sessionCount, "response.sessionCount"),
    enrollmentCount: asNonNegativeInteger(record.enrollmentCount, "response.enrollmentCount"), studentCount: asNonNegativeInteger(record.studentCount, "response.studentCount"),
    attendanceCount: asNonNegativeInteger(record.attendanceCount, "response.attendanceCount"), feedbackCount: asNonNegativeInteger(record.feedbackCount, "response.feedbackCount"),
  };
};
export const deleteAcademicSemester = async (requester: AuthenticatedRequester, input: DeleteSemesterInput) => {
  await requester.request(`/v1/academic/semesters/${semesterId(input.id)}`, {
    method: "DELETE", body: { version: input.version, confirmationName: input.confirmationName.trim() },
  });
};
