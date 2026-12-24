import { asArray, asBoolean, asEnum, asId, asInteger, asIsoDate, asNonNegativeInteger, asNullableIsoInstant, asRecord, asString } from "../../shared/api/wire-contract";
import { parseReportAttendance } from "../parent/api/report-attendance-parser";
import { parseReportTemplateSchema } from "../report-template/api/report-template-dto";
import { reportMetrics } from "../report-template/models";
import type { EditorBlock, ReportAttainmentDraft, ReportAuto, ReportCandidate, ReportDocument, ReportGoal, ReportMetricsSnapshot, ReportRatio } from "./block-models";

const text = (v: unknown, p: string) => v === null || v === undefined ? "" : asString(v, p);
const nullableText = (v: unknown, p: string) => v === null || v === undefined ? null : asString(v, p);
const nullableInt = (v: unknown, p: string) => v === null || v === undefined ? null : asInteger(v, p);
const list = <T>(v: unknown, p: string, parse: (v: unknown, p: string) => T) => v === null || v === undefined ? [] : asArray(v, p).map((item, i) => parse(item, `${p}[${i}]`));
const ids = (v: unknown, p: string) => list(v, p, (id, ip) => String(asId(id, ip)));

const ratio = (v: unknown, p: string): ReportRatio | null => {
  if (v === null || v === undefined) return null;
  const o = asRecord(v, p);
  return { numerator: asNonNegativeInteger(o.numerator, p + ".numerator"), denominator: asNonNegativeInteger(o.denominator, p + ".denominator") };
};
const candidate = (v: unknown, p: string): ReportCandidate => {
  const o = asRecord(v, p);
  return { id: String(asId(o.id, p + ".id")), title: asString(o.title, p + ".title"), date: o.date == null ? null : asIsoDate(o.date, p + ".date"), detail: nullableText(o.detail, p + ".detail") };
};
const auto = (v: unknown, p: string): ReportAuto | null => {
  if (v === null || v === undefined) return null;
  const o = asRecord(v, p);
  return { value: asInteger(o.value, p + ".value"), basis: list(o.basis, p + ".basis", asString) };
};
const attainment = (v: unknown, p: string): ReportAttainmentDraft | null => {
  if (v === null || v === undefined) return null;
  const o = asRecord(v, p);
  return {
    scale: asEnum(o.scale, ["RUBRIC", "PERCENT"] as const, p + ".scale"), passLevel: nullableInt(o.passLevel, p + ".passLevel"), passedGoals: nullableInt(o.passedGoals, p + ".passedGoals"),
    scoredGoals: asNonNegativeInteger(o.scoredGoals, p + ".scoredGoals"), totalGoals: asNonNegativeInteger(o.totalGoals, p + ".totalGoals"),
    rate: o.rate === null || o.rate === undefined ? null : Number(o.rate),
  };
};

function parseMetrics(v: unknown, p: string): ReportMetricsSnapshot | null {
  if (v === null || v === undefined) return null;
  const o = asRecord(v, p);
  const works = list(o.works, p + ".works", candidate);
  const assessment = o.assessment == null ? null : asRecord(o.assessment, p + ".assessment");
  return {
    from: asIsoDate(o.from, p + ".from"), through: asIsoDate(o.through, p + ".through"), computedAt: asNullableIsoInstant(o.computedAt ?? null, p + ".computedAt"),
    attendance: o.attendance == null ? null : parseReportAttendance(o.attendance),
    lessonProgress: ratio(o.lessonProgress, p + ".lessonProgress"), lessonAccuracy: ratio(o.lessonAccuracy, p + ".lessonAccuracy"),
    assessment: assessment && { attempts: asNonNegativeInteger(assessment.attempts, p + ".assessment.attempts"), averagePercent: nullableInt(assessment.averagePercent, p + ".assessment.averagePercent") },
    works, workCount: o.workCount == null ? works.length : asNonNegativeInteger(o.workCount, p + ".workCount"),
    certifications: list(o.certifications, p + ".certifications", candidate), contests: list(o.contests, p + ".contests", candidate),
  };
}

function parseGoal(v: unknown, p: string): ReportGoal {
  const o = asRecord(v, p);
  return {
    goalKey: asString(o.goalKey, p + ".goalKey"), title: asString(o.title, p + ".title"), description: text(o.description, p + ".description"),
    levels: asNonNegativeInteger(o.levels, p + ".levels"), weight: typeof o.weight === "number" ? o.weight : 1,
    rubric: list(o.rubric, p + ".rubric", (r, rp) => { const row = asRecord(r, rp); return { level: asInteger(row.level, rp + ".level"), label: text(row.label, rp + ".label"), descriptor: text(row.descriptor, rp + ".descriptor") }; }),
  };
}

const goalLink = (v: unknown, p: string) => v === null || v === undefined ? null : asString(v, p);

function parseBlock(v: unknown, p: string): EditorBlock {
  const o = asRecord(v, p), key = asString(o.key, p + ".key"), hidden = o.hidden === undefined ? false : asBoolean(o.hidden, p + ".hidden");
  const value = asRecord(o.value ?? {}, p + ".value"), vp = p + ".value";
  switch (o.type) {
    case "TEXT": case "INTERNAL_NOTE": return { key, hidden, type: o.type, value: { text: text(value.text, vp + ".text") } };
    case "CLASS_INTRO": return { key, hidden, type: "CLASS_INTRO", value: { text: text(value.text, vp + ".text"), source: value.source == null ? null : asEnum(value.source, ["CLASS_PLAN", "CUSTOM"] as const, vp + ".source") } };
    case "GOAL_LIST": return { key, hidden, type: "GOAL_LIST", value: { studentNote: text(value.studentNote, vp + ".studentNote"), goals: list(value.goals, vp + ".goals", (g, gp) => { const r = asRecord(g, gp); return { goalKey: asString(r.goalKey, gp + ".goalKey"), title: asString(r.title, gp + ".title"), description: text(r.description, gp + ".description") }; }) } };
    case "GOAL_SCORES": return { key, hidden, type: "GOAL_SCORES", value: { attainment: attainment(value.attainment, vp + ".attainment"), items: list(value.items, vp + ".items", (g, gp) => { const r = asRecord(g, gp); return { goalKey: asString(r.goalKey, gp + ".goalKey"), value: nullableInt(r.value, gp + ".value"), reason: text(r.reason, gp + ".reason"), comment: text(r.comment, gp + ".comment"), auto: auto(r.auto, gp + ".auto") }; }) } };
    case "METRICS": return { key, hidden, type: "METRICS", value: { items: list(value.items, vp + ".items", (m, mp) => { const r = asRecord(m, mp); return { metric: asEnum(r.metric, reportMetrics, mp + ".metric"), value: nullableInt(r.value, mp + ".value"), reason: text(r.reason, mp + ".reason"), auto: auto(r.auto, mp + ".auto") }; }) } };
    case "STRENGTHS": return { key, hidden, type: "STRENGTHS", value: { items: list(value.items, vp + ".items", (s, sp) => { const r = asRecord(s, sp); return { goalKey: goalLink(r.goalKey, sp + ".goalKey"), text: text(r.text, sp + ".text") }; }) } };
    case "IMPROVEMENTS": return { key, hidden, type: "IMPROVEMENTS", value: { items: list(value.items, vp + ".items", (s, sp) => { const r = asRecord(s, sp); return { goalKey: goalLink(r.goalKey, sp + ".goalKey"), issue: text(r.issue, sp + ".issue"), remedy: text(r.remedy, sp + ".remedy") }; }) } };
    case "ACHIEVEMENTS": return { key, hidden, type: "ACHIEVEMENTS", value: { works: ids(value.works, vp + ".works"), certifications: ids(value.certifications, vp + ".certifications"), contests: ids(value.contests, vp + ".contests"), extra: list(value.extra, vp + ".extra", (e, ep) => { const r = asRecord(e, ep); return { title: text(r.title, ep + ".title"), description: text(r.description, ep + ".description") }; }) } };
    case "ATTENDANCE": return { key, hidden, type: "ATTENDANCE", value: {} };
    default: return { key, hidden, type: "UNKNOWN", value: { raw: { ...o } } };
  }
}

export function parseReportDocument(v: unknown, p = "document"): ReportDocument {
  const o = asRecord(v, p);
  const period = o.period == null ? null : asRecord(o.period, p + ".period");
  return {
    templateId: String(asId(o.templateId, p + ".templateId")), templateVersionId: String(asId(o.templateVersionId, p + ".templateVersionId")),
    templateName: asString(o.templateName, p + ".templateName"), templateRevision: asNonNegativeInteger(o.templateRevision, p + ".templateRevision"),
    templateSchema: parseReportTemplateSchema(o.templateSchema, p + ".templateSchema"),
    goalPlanRevision: nullableInt(o.goalPlanRevision, p + ".goalPlanRevision"), goalPlanIntro: text(o.goalPlanIntro, p + ".goalPlanIntro"),
    goals: list(o.goals, p + ".goals", parseGoal),
    period: period && { from: asIsoDate(period.from, p + ".period.from"), through: asIsoDate(period.through, p + ".period.through") },
    metrics: parseMetrics(o.metrics, p + ".metrics"),
    blocks: asArray(o.blocks, p + ".blocks").map((block, i) => parseBlock(block, `${p}.blocks[${i}]`)),
  };
}
