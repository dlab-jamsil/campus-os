import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { asId, asString, asRecord } from "../../../shared/api/wire-contract";
import type { CurriculumBatchInput, CurriculumDraft, CurriculumPlacementInput, CurriculumSaveInput } from "../models";
import { parseAudits, parseDraft, parsePlacement, parsePublished, parseTimetable } from "./curriculum-parser";
import { list, nodeId } from "./curriculum-content-parser";

const id = (value: string) => asId(Number(value), "request.id");
export const getCurriculumDraft = async (r: AuthenticatedRequester, signal?: AbortSignal) => parseDraft((await r.request("/v1/curriculum/draft", { signal })).data);
export const getPublishedCurriculum = async (r: AuthenticatedRequester, campusId: string, signal?: AbortSignal) => parsePublished((await r.request(`/v1/public/campuses/${id(campusId)}/curriculum`, { signal, credentials: "omit", cache: "no-store" })).data);
export const getCurriculumTimetable = async (r: AuthenticatedRequester, signal?: AbortSignal) => parseTimetable((await r.request("/v1/curriculum/timetable", { signal })).data);
export const getCurriculumHistory = async (r: AuthenticatedRequester, signal?: AbortSignal) => parseAudits((await r.request("/v1/curriculum/history", { signal })).data);
export const saveCurriculumDraft = async (r: AuthenticatedRequester, input: CurriculumSaveInput, signal?: AbortSignal) => parseDraft((await r.request("/v1/curriculum/draft", { method: "PUT", signal, body: { ...input, bindings: input.bindings.map(binding => ({ ...binding, courseIds: binding.courseIds.map(id), contestIds: binding.contestIds.map(id) })) } })).data);
export const publishCurriculum = async (r: AuthenticatedRequester, input: Pick<CurriculumDraft, "revision" | "publishedRevision">, signal?: AbortSignal) => parseDraft((await r.request("/v1/curriculum/publish", { method: "POST", body: input, signal })).data);
export const getCurriculumPlacement = async (r: AuthenticatedRequester, studentId: string, signal?: AbortSignal) => parsePlacement((await r.request(`/v1/curriculum/students/${id(studentId)}`, { signal })).data);
export const saveCurriculumPlacement = async (r: AuthenticatedRequester, studentId: string, input: CurriculumPlacementInput, signal?: AbortSignal) => parsePlacement((await r.request(`/v1/curriculum/students/${id(studentId)}`, { method: "PUT", body: input, signal })).data);
export const saveCurriculumBatch = async (r: AuthenticatedRequester, items: CurriculumBatchInput, signal?: AbortSignal) => list((await r.request("/v1/curriculum/students/batch", { method: "PUT", signal, body: { items: items.map(item => ({ studentId: id(item.studentId), placement: item.placement })) } })).data, "response", parsePlacement);

export async function getPublishedCourseMap(r: AuthenticatedRequester, signal: AbortSignal) {
  const response = await r.request("/v1/curriculum/course-map", { signal });
  return list(response.data, "response", (value, path) => {
    const item = asRecord(value, path);
    return {
      nodeId: nodeId(item.nodeId, path + ".nodeId"),
      title: asString(item.title, path + ".title"),
      courseIds: list(item.courseIds, path + ".courseIds", (key, at) => String(asId(key, at))),
    };
  });
}
