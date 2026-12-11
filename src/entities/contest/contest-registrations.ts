import { contestResultLabels } from "../student/api/student-contest-record-repository";
import type { ContestRequester } from "./contest-repository";

/** BE #407 접수 명단입니다. 접수 상태와 결과 기록 연결은 서로 다른 정보입니다. */
export type ContestRegistrationStatus = "PREPARING" | "SUBMITTED" | "CANCELLED";
export type ContestRegistration = {
  id: string;
  contestId: string;
  studentId: string;
  studentName: string;
  grade: string | null;
  registrationStatus: ContestRegistrationStatus;
  resultRecordId: string | null;
  result: string | null;
  award: string | null;
  version: number;
};

export const contestRegistrationStatusLabel: Record<ContestRegistrationStatus, string> = { PREPARING: "준비 중", SUBMITTED: "접수 완료", CANCELLED: "취소" };
export const contestResultText = (registration: Pick<ContestRegistration, "result" | "award">) => {
  if (!registration.result) return null;
  const label = contestResultLabels[registration.result as keyof typeof contestResultLabels] ?? registration.result;
  return registration.award ? `${label} · ${registration.award}` : label;
};

const invalid = () => new Error("대회 접수 명단 형식이 올바르지 않습니다.");
const optionalText = (value: unknown) => typeof value === "string" && value.trim() ? value : null;

export function parseContestRegistration(value: unknown): ContestRegistration {
  if (!value || typeof value !== "object") throw invalid();
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "number" || typeof item.contestId !== "number" || typeof item.studentId !== "number" || typeof item.studentName !== "string" || typeof item.version !== "number" || !["PREPARING", "SUBMITTED", "CANCELLED"].includes(item.registrationStatus as string)) throw invalid();
  return {
    id: String(item.id), contestId: String(item.contestId), studentId: String(item.studentId), studentName: item.studentName,
    grade: optionalText(item.grade), registrationStatus: item.registrationStatus as ContestRegistrationStatus,
    resultRecordId: typeof item.resultRecordId === "number" ? String(item.resultRecordId) : null,
    result: optionalText(item.result), award: optionalText(item.award), version: item.version,
  };
}

export const getContestRegistrations = async (requester: ContestRequester, contestId: string, signal?: AbortSignal) => {
  const response = await requester.request<unknown>(`/v1/contests/${encodeURIComponent(contestId)}/registrations`, { signal });
  if (!Array.isArray(response.data)) throw invalid();
  return response.data.map(parseContestRegistration);
};

export type SaveContestRegistration = {
  contestId: string; studentId: string; registrationStatus: ContestRegistrationStatus;
  resultRecordId: string | null; id?: string; version?: number;
};

export const saveContestRegistration = async (requester: ContestRequester, input: SaveContestRegistration) => {
  const path = `/v1/contests/${encodeURIComponent(input.contestId)}/registrations`;
  const body = { registrationStatus: input.registrationStatus, resultRecordId: input.resultRecordId === null ? null : Number(input.resultRecordId) };
  return parseContestRegistration((await requester.request(input.id ? `${path}/${encodeURIComponent(input.id)}` : path, {
    method: input.id ? "PUT" : "POST", body: input.id ? { ...body, version: input.version } : { ...body, studentId: Number(input.studentId) },
  })).data);
};

export const deleteContestRegistration = async (requester: ContestRequester, input: Pick<ContestRegistration, "contestId" | "id" | "version">) => {
  await requester.request(`/v1/contests/${encodeURIComponent(input.contestId)}/registrations/${encodeURIComponent(input.id)}?version=${input.version}`, { method: "DELETE" });
};
