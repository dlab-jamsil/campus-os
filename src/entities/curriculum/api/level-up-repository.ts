import { asBoolean, asIsoInstant, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import type { LevelUpCondition, LevelUpInput, LevelUpProgress, PlacementSummary, PlacementSummaryFilter } from "../level-up";
import { list, nodeId, nullable } from "./curriculum-content-parser";

export function parseLevelUpCondition(value: unknown, path = "condition"): LevelUpCondition {
  const c = asRecord(value, path);
  return { nodeId: nodeId(c.nodeId, path + ".nodeId"), nextNodeId: nullable(c.nextNodeId, path + ".nextNodeId", nodeId), description: asString(c.description, path + ".description"), minCompletedLessonCount: nullable(c.minCompletedLessonCount, path + ".minCompletedLessonCount", asNonNegativeInteger), minDiagnosticScorePercent: nullable(c.minDiagnosticScorePercent, path + ".minDiagnosticScorePercent", asNonNegativeInteger), version: asNonNegativeInteger(c.version, path + ".version"), updatedAt: asIsoInstant(c.updatedAt, path + ".updatedAt") };
}
export function parseLevelUpProgress(value: unknown): LevelUpProgress | null {
  if (value == null) return null;
  const p = asRecord(value, "levelUp");
  return { condition: parseLevelUpCondition(p.condition), completedLessonCount: nullable(p.completedLessonCount, "completedLessonCount", asNonNegativeInteger), completedLessonMet: nullable(p.completedLessonMet, "completedLessonMet", asBoolean), bestDiagnosticScorePercent: nullable(p.bestDiagnosticScorePercent, "bestDiagnosticScorePercent", asNonNegativeInteger), diagnosticScoreMet: nullable(p.diagnosticScoreMet, "diagnosticScoreMet", asBoolean), quantitativeMet: nullable(p.quantitativeMet, "quantitativeMet", asBoolean) };
}
const base = "/v1/curriculum/level-up-conditions";
export const getLevelUpConditions = async (r: AuthenticatedRequester, signal?: AbortSignal) => list((await r.request(base, { signal })).data, "conditions", parseLevelUpCondition);
export async function saveLevelUpCondition(r: AuthenticatedRequester, input: LevelUpInput & { version?: number }, signal?: AbortSignal) {
  const { nodeId: node, version, ...fields } = input;
  return parseLevelUpCondition((await r.request(version == null ? base : `${base}/${node}`, { method: version == null ? "POST" : "PUT", body: version == null ? { ...fields, nodeId: node } : { ...fields, version }, signal })).data);
}
export async function deleteLevelUpCondition(r: AuthenticatedRequester, input: Pick<LevelUpCondition, "nodeId" | "version">, signal?: AbortSignal) {
  await r.request(`${base}/${input.nodeId}?version=${input.version}`, { method: "DELETE", signal });
}
export async function getPlacementSummary(r: AuthenticatedRequester, filter: PlacementSummaryFilter, signal?: AbortSignal): Promise<PlacementSummary> {
  const params = new URLSearchParams();
  Object.entries(filter).forEach(([key, value]) => { if (value?.trim()) params.set(key, value.trim()); });
  const s = asRecord((await r.request(`/v1/curriculum/placement-summary?${params}`, { signal })).data);
  const members = list(s.members, "members", (value, path) => {
    const m = asRecord(value, path);
    return { id: String(asNonNegativeInteger(m.studentId, path + ".studentId")), name: asString(m.name, path + ".name"), grade: m.grade == null ? "" : asString(m.grade, path + ".grade") };
  });
  return { members, studentCount: asNonNegativeInteger(s.studentCount, "studentCount"), unplacedCount: asNonNegativeInteger(s.unplacedCount, "unplacedCount"), nodes: list(s.nodes, "nodes", (value, path) => { const n = asRecord(value, path); return { nodeId: nodeId(n.nodeId, path + ".nodeId"), studentCount: asNonNegativeInteger(n.studentCount, path + ".studentCount") }; }) };
}
