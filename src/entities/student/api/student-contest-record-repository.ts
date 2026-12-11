import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { asArray, asEnum, asId, asIsoDate, asNonNegativeInteger, asNullableId, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";

export const contestResults = ["REGISTERED", "PARTICIPATED", "PRELIMINARY_PASSED", "FINALIST", "AWARDED"] as const;
export type ContestResult = typeof contestResults[number];
export const contestResultLabels: Record<ContestResult, string> = {
  REGISTERED: "접수", PARTICIPATED: "참가", PRELIMINARY_PASSED: "예선 통과", FINALIST: "본선 진출", AWARDED: "수상",
};

export type StudentContestRecord = {
  id: string; studentId: string; contestId: string | null; contestName: string; participatedOn: string;
  division: string | null; result: ContestResult; resultLabel: string; award: string | null; memo: string | null; version: number;
};

export type StudentContestRecordInput = {
  contestId: string | null; contestName: string | null; participatedOn: string; division: string | null;
  result: ContestResult; award: string | null; memo: string | null;
};

export type ContestRecordRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };

const parseRecord = (value: unknown, path: string): StudentContestRecord => {
  const item = asRecord(value, path);
  const result = asEnum(item.result, contestResults, `${path}.result`);
  const contestId = asNullableId(item.contestId ?? null, `${path}.contestId`);
  return {
    id: String(asId(item.id, `${path}.id`)),
    studentId: String(asId(item.studentId, `${path}.studentId`)),
    contestId: contestId === null ? null : String(contestId),
    contestName: asString(item.contestName, `${path}.contestName`),
    participatedOn: asIsoDate(item.participatedOn, `${path}.participatedOn`),
    division: asNullableString(item.division ?? null, `${path}.division`),
    result, resultLabel: contestResultLabels[result],
    award: asNullableString(item.award ?? null, `${path}.award`),
    memo: asNullableString(item.memo ?? null, `${path}.memo`),
    version: asNonNegativeInteger(item.version, `${path}.version`),
  };
};

const base = (studentId: string) => `/v1/students/${encodeURIComponent(studentId)}/contest-records`;
const body = (input: StudentContestRecordInput) => ({
  contestId: input.contestId ? Number(input.contestId) : null,
  contestName: input.contestId ? null : input.contestName,
  participatedOn: input.participatedOn, division: input.division, result: input.result,
  award: input.result === "AWARDED" ? input.award : input.award || null, memo: input.memo,
});

export const getStudentContestRecords = async (requester: ContestRecordRequester, studentId: string, signal?: AbortSignal) => {
  const response = await requester.request(base(studentId), { signal });
  return asArray(response.data, "response").map((item, index) => parseRecord(item, `response[${index}]`));
};

export const createStudentContestRecord = async (requester: ContestRecordRequester, studentId: string, input: StudentContestRecordInput) =>
  parseRecord((await requester.request(base(studentId), { method: "POST", body: body(input) })).data, "response");

export const updateStudentContestRecord = async (requester: ContestRecordRequester, studentId: string, recordId: string, version: number, input: StudentContestRecordInput) =>
  parseRecord((await requester.request(`${base(studentId)}/${encodeURIComponent(recordId)}`, { method: "PUT", body: { ...body(input), version } })).data, "response");

export const deleteStudentContestRecord = async (requester: ContestRecordRequester, studentId: string, recordId: string, version: number) => {
  await requester.request(`${base(studentId)}/${encodeURIComponent(recordId)}?version=${asNonNegativeInteger(version, "version")}`, { method: "DELETE" });
};
