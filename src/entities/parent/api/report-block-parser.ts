import { asArray, asBoolean, asEnum, asId, asInteger, asIsoDate, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import { parseReportAttendance } from "./report-attendance-parser";
import { parentReportBlockTypes, parentReportMetrics, type ParentReportAttainment, type ParentReportBlock, type ParentReportGoalScore, type ParentReportBlockContent, type ParentReportBlockType } from "../report-block-models";

const nullable = <T>(v: unknown, p: string, parse: (v: unknown, p: string) => T): T | null => v === null ? null : parse(v, p);
const list = <T>(v: unknown, p: string, parse: (v: unknown, p: string) => T) => asArray(v, p).map((item, i) => parse(item, `${p}[${i}]`));
const rate = (v: unknown, p: string) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) throw new WireContractError(p, "rate 0..1");
  return v;
};
const record = (v: unknown, p: string) => { const o = asRecord(v, p); return { id: String(asId(o.id, p + ".id")), title: asString(o.title, p + ".title"), date: nullable(o.date, p + ".date", asIsoDate), detail: nullable(o.detail, p + ".detail", asString) }; };
const goalLink = (o: Record<string, unknown>, p: string) => ({ goalKey: nullable(o.goalKey, p + ".goalKey", asString), goalTitle: nullable(o.goalTitle, p + ".goalTitle", asString) });

/** Confirmed scores outside the scale would draw a wrong bar; the whole block is dropped instead. */
function checkGoalScores(value: { attainment: ParentReportAttainment; items: ParentReportGoalScore[] }, p: string) {
  value.items.forEach((goal, i) => {
    if (goal.value === null) return;
    const max = value.attainment.scale === "PERCENT" ? 100 : goal.levels, min = value.attainment.scale === "PERCENT" ? 0 : 1;
    if (goal.value < min || goal.value > max) throw new WireContractError(`${p}.items[${i}].value`, `${min}..${max}`);
  });
  return value;
}
const metricValue = (metric: unknown, v: unknown, p: string) => {
  const value = asNonNegativeInteger(v, p);
  if (metric !== "WORK_COUNT" && value > 100) throw new WireContractError(p, "0..100");
  return value;
};

export const parseReportAttainment = (v: unknown, p: string): ParentReportAttainment => {
  const o = asRecord(v, p);
  return { scale: asEnum(o.scale, ["RUBRIC", "PERCENT"] as const, p + ".scale"), passLevel: nullable(o.passLevel, p + ".passLevel", asNonNegativeInteger), passedGoals: nullable(o.passedGoals, p + ".passedGoals", asNonNegativeInteger), scoredGoals: asNonNegativeInteger(o.scoredGoals, p + ".scoredGoals"), totalGoals: asNonNegativeInteger(o.totalGoals, p + ".totalGoals"), rate: nullable(o.rate, p + ".rate", rate) };
};

function parseBlockValue(type: ParentReportBlockType, v: unknown, p: string): ParentReportBlock["value"] {
  const o = asRecord(v, p);
  switch (type) {
    case "TEXT": case "CLASS_INTRO": return { text: asString(o.text, p + ".text") };
    case "GOAL_LIST": return { goals: list(o.goals, p + ".goals", (g, gp) => { const r = asRecord(g, gp); return { goalKey: asString(r.goalKey, gp + ".goalKey"), title: asString(r.title, gp + ".title"), description: nullable(r.description, gp + ".description", asString) }; }), studentNote: o.studentNote === undefined ? null : nullable(o.studentNote, p + ".studentNote", asString) };
    case "GOAL_SCORES": return checkGoalScores({ attainment: parseReportAttainment(o.attainment, p + ".attainment"), items: list(o.items, p + ".items", (g, gp) => { const r = asRecord(g, gp); return { goalKey: asString(r.goalKey, gp + ".goalKey"), title: asString(r.title, gp + ".title"), levels: asNonNegativeInteger(r.levels, gp + ".levels"), value: nullable(r.value, gp + ".value", asInteger), levelLabel: nullable(r.levelLabel, gp + ".levelLabel", asString), comment: r.comment == null ? "" : asString(r.comment, gp + ".comment"), rate: nullable(r.rate, gp + ".rate", rate), passed: nullable(r.passed, gp + ".passed", asBoolean) }; }) }, p);
    case "METRICS": return { items: list(o.items, p + ".items", (m, mp) => { const r = asRecord(m, mp); return { metric: asEnum(r.metric, parentReportMetrics, mp + ".metric"), value: metricValue(r.metric, r.value, mp + ".value") }; }) };
    case "STRENGTHS": return { items: list(o.items, p + ".items", (s, sp) => { const r = asRecord(s, sp); return { ...goalLink(r, sp), text: asString(r.text, sp + ".text") }; }) };
    case "IMPROVEMENTS": return { items: list(o.items, p + ".items", (s, sp) => { const r = asRecord(s, sp); return { ...goalLink(r, sp), issue: asString(r.issue, sp + ".issue"), remedy: asString(r.remedy, sp + ".remedy") }; }) };
    case "ACHIEVEMENTS": return { workIds: list(o.workIds, p + ".workIds", (w, wp) => String(asId(w, wp))), certifications: list(o.certifications, p + ".certifications", record), contests: list(o.contests, p + ".contests", record), extra: list(o.extra, p + ".extra", (e, ep) => { const r = asRecord(e, ep); return { title: asString(r.title, ep + ".title"), description: nullable(r.description, ep + ".description", asString) }; }) };
    case "ATTENDANCE": {
      const summary = parseReportAttendance(o.summary);
      if (!summary) throw new WireContractError(p + ".summary", "attendance summary");
      return { summary };
    }
  }
}

/**
 * Parses one block. Unknown types and malformed blocks return null so a single
 * future or broken section never hides the rest of a shared report.
 */
export function parseReportBlock(v: unknown, p: string): ParentReportBlock | null {
  try {
    const o = asRecord(v, p);
    if (typeof o.type !== "string" || !(parentReportBlockTypes as readonly string[]).includes(o.type)) return null;
    const type = o.type as ParentReportBlockType;
    return { key: asString(o.key, p + ".key"), label: asString(o.label, p + ".label"), type, value: parseBlockValue(type, o.value, p + ".value") } as ParentReportBlock;
  } catch (error) {
    if (error instanceof WireContractError) return null;
    throw error;
  }
}

/** Returns block content only for schemaVersion 2. A missing key keeps the existing report format. */
export function parseReportBlockContent(o: Record<string, unknown>, p: string): ParentReportBlockContent | undefined {
  if (o.schemaVersion === undefined || o.schemaVersion === null) return undefined;
  // Later schema versions keep the block envelope; unknown block types are skipped below.
  const schemaVersion = asInteger(o.schemaVersion, p + ".schemaVersion");
  if (schemaVersion < 2) throw new WireContractError(p + ".schemaVersion", "2 or later");
  return {
    schemaVersion,
    templateName: asString(o.templateName, p + ".templateName"),
    templateRevision: asNonNegativeInteger(o.templateRevision, p + ".templateRevision"),
    blocks: asArray(o.blocks, p + ".blocks").flatMap((block, i) => parseReportBlock(block, `${p}.blocks[${i}]`) ?? []),
    attainment: o.attainment === undefined || o.attainment === null ? null : parseReportAttainment(o.attainment, p + ".attainment"),
  };
}
