import { parseLevelUpProgress } from "./level-up-repository";
import { asBoolean, asEnum, asId, asIsoDate, asIsoInstant, asIsoTime, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import type { CurriculumAudit, CurriculumBinding, CurriculumDraft, CurriculumLayout, CurriculumPlacement, CurriculumPlacementState, CurriculumPublished, CurriculumSchedule } from "../models";
import { laneId, list, nodeId, nullable, parseContent, revision } from "./curriculum-content-parser";

const id = (v: unknown, p: string) => String(asId(v, p));
const parseLayout = (v: unknown, p: string): CurriculumLayout => {
  const l = asRecord(v, p);
  const nodes = list(l.nodes, p + ".nodes", (value, path) => {
    const n = asRecord(value, path); const pos = list(n.mpos, path + ".mpos", asNonNegativeInteger);
    if (pos.length !== 2 || pos[0] > 2) throw new WireContractError(path + ".mpos", "mobile column and row");
    return { id: nodeId(n.id, path + ".id"), lane: laneId(n.lane, path + ".lane"), col: asNonNegativeInteger(n.col, path + ".col"), row: asNonNegativeInteger(n.row, path + ".row"), mpos: [pos[0], pos[1]] as [number, number] };
  });
  if (nodes.length !== 11 || new Set(nodes.map(n => n.id)).size !== 11) throw new WireContractError(p + ".nodes", "11 unique fixed nodes");
  return { nodes, arrows: list(l.arrows, p + ".arrows", (value, path) => {
    const a = asRecord(value, path);
    return { from: nodeId(a.from, path + ".from"), to: nodeId(a.to, path + ".to"), fromSide: asEnum(a.fromSide, ["top", "right", "bottom", "left"] as const, path + ".fromSide"), toSide: asEnum(a.toSide, ["top", "right", "bottom", "left"] as const, path + ".toSide"), dashed: asBoolean(a.dashed, path + ".dashed"), label: nullable(a.label, path + ".label", asString) };
  }), mobileLanes: list(l.mobileLanes, p + ".mobileLanes", (value, path) => { const n = asRecord(value, path); return { lane: laneId(n.lane, path + ".lane"), col: asNonNegativeInteger(n.col, path + ".col"), row: asNonNegativeInteger(n.row, path + ".row") }; }) };
};
const board = (v: Record<string, unknown>) => ({ revision: revision(v.revision, "response.revision"), content: parseContent(v.content, "response.content"), layout: parseLayout(v.layout, "response.layout") });
export const parseDraft = (v: unknown): CurriculumDraft => {
  const d = asRecord(v);
  const bindings: CurriculumBinding[] = list(d.bindings, "response.bindings", (value, path) => { const b = asRecord(value, path); return { nodeId: nodeId(b.nodeId, path + ".nodeId"), courseIds: list(b.courseIds, path + ".courseIds", id), contestIds: list(b.contestIds, path + ".contestIds", id) }; });
  return { ...board(d), publishedRevision: nullable(d.publishedRevision, "response.publishedRevision", revision), bindings };
};
export const parsePublished = (v: unknown): CurriculumPublished => {
  const d = asRecord(v);
  return { ...board(d), linkedContests: list(d.linkedContests, "response.linkedContests", (value, path) => { const c = asRecord(value, path); return { nodeId: nodeId(c.nodeId, path + ".nodeId"), contestId: id(c.contestId, path + ".contestId"), name: asString(c.name, path + ".name"), summary: asString(c.summary, path + ".summary"), officialUrl: asString(c.officialUrl, path + ".officialUrl") }; }) };
};
const placementState = (v: unknown, p: string, historical = false): CurriculumPlacementState => {
  const s = asRecord(v, p);
  return { currentNodeId: nullable(s.currentNodeId, p + ".currentNodeId", nodeId), currentStageIndex: nullable(s.currentStageIndex, p + ".currentStageIndex", asNonNegativeInteger), nextNodeId: nullable(s.nextNodeId, p + ".nextNodeId", nodeId), completedNodeIds: historical && s.completedNodeIds === null ? [] : list(s.completedNodeIds, p + ".completedNodeIds", nodeId) };
};
export const parsePlacement = (v: unknown, p = "response"): CurriculumPlacement => {
  const s = asRecord(v, p);
  return { ...placementState(s, p), ...(s.enrolledNodeIds === undefined ? {} : { enrolledNodeIds: list(s.enrolledNodeIds, p + ".enrolledNodeIds", nodeId) }), levelUp: parseLevelUpProgress(s.levelUp), studentId: id(s.studentId, p + ".studentId"), revision: revision(s.revision, p + ".revision"), legacyCurrentStageId: nullable(s.legacyCurrentStageId, p + ".legacyCurrentStageId", id), history: list(s.history, p + ".history", (value, path) => { const h = asRecord(value, path); return { revision: revision(h.revision, path + ".revision"), previous: placementState(h.previous, path + ".previous", true), current: placementState(h.current, path + ".current", true), changedAt: asIsoInstant(h.changedAt, path + ".changedAt") }; }) };
};
export const parseAudits = (v: unknown): CurriculumAudit[] => list(v, "response", (value, path) => { const a = asRecord(value, path); return { id: id(a.id, path + ".id"), action: asEnum(a.action, ["SAVED", "PUBLISHED"], path + ".action"), revision: revision(a.revision, path + ".revision"), previousPublishedRevision: nullable(a.previousPublishedRevision, path + ".previousPublishedRevision", revision), actorAccountId: id(a.actorAccountId, path + ".actorAccountId"), changedAt: asIsoInstant(a.changedAt, path + ".changedAt") }; });
export const parseTimetable = (v: unknown): CurriculumSchedule[] => list(v, "response", (value, path) => {
  const s = asRecord(value, path);
  return { nodeId: nodeId(s.nodeId, path + ".nodeId"), courseId: id(s.courseId, path + ".courseId"), courseName: asString(s.courseName, path + ".courseName"), semesterId: id(s.semesterId, path + ".semesterId"), startsOn: asIsoDate(s.startsOn, path + ".startsOn"), endsOn: nullable(s.endsOn, path + ".endsOn", asIsoDate), dayOfWeek: asEnum(s.dayOfWeek, ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"], path + ".dayOfWeek"), startTime: asIsoTime(s.startTime, path + ".startTime"), durationMinutes: asId(s.durationMinutes, path + ".durationMinutes"), timezone: asString(s.timezone, path + ".timezone") };
});
