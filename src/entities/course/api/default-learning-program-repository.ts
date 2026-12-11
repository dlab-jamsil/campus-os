import type { CourseRequester } from "./course-roadmap-repository";

export type DefaultLearningProgram = { programId: string | null; version: number };
const parseDefault = (data: unknown): DefaultLearningProgram => {
  if (!data || typeof data !== "object") throw new Error("기본 로드맵 정보가 올바르지 않습니다.");
  const value = data as Record<string, unknown>;
  if ((value.programId !== null && (typeof value.programId !== "number" || !Number.isSafeInteger(value.programId) || value.programId <= 0))
    || typeof value.version !== "number" || !Number.isSafeInteger(value.version) || value.version < 0) throw new Error("기본 로드맵 정보가 올바르지 않습니다.");
  return { programId: value.programId === null ? null : String(value.programId), version: value.version };
};
export const getDefaultLearningProgram = async (requester: CourseRequester, signal?: AbortSignal) => parseDefault((await requester.request("/v1/learning-paths/programs/default", { signal })).data);
export const setDefaultLearningProgram = async (requester: CourseRequester, input: DefaultLearningProgram) => {
  const programId = input.programId === null ? null : Number(input.programId);
  if (programId !== null && (!Number.isSafeInteger(programId) || programId <= 0)) throw new Error("로드맵을 선택해 주세요.");
  return parseDefault((await requester.request("/v1/learning-paths/programs/default", { method: "PUT", body: { programId, version: input.version } })).data);
};
