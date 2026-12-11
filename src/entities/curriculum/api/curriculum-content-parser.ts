import { asArray, asEnum, asInteger, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import { curriculumLaneIds, curriculumNodeIds, type CurriculumContent, type CurriculumCourse, type CurriculumPoint, type CurriculumStage } from "../models";

export const nodeId = (v: unknown, p: string) => asEnum(v, curriculumNodeIds, p);
export const laneId = (v: unknown, p: string) => asEnum(v, curriculumLaneIds, p);
export const nullable = <T>(v: unknown, p: string, parse: (v: unknown, p: string) => T): T | null => v === null ? null : parse(v, p);
export const list = <T>(v: unknown, p: string, parse: (v: unknown, p: string) => T): T[] => asArray(v, p).map((item, i) => parse(item, `${p}[${i}]`));
export const strings = (v: unknown, p: string) => list(v, p, asString);
const points = (v: unknown, p: string): CurriculumPoint[] => list(v, p, (value, path) => {
  const pair = strings(value, path);
  if (pair.length !== 2) throw new WireContractError(path, "two strings");
  return [pair[0], pair[1]];
});
const stage = (v: unknown, p: string): CurriculumStage => {
  const s = asRecord(v, p);
  return { name: asString(s.name, p + ".name"), illus: nullable(s.illus, p + ".illus", asString), image: nullable(s.image, p + ".image", asString), topics: strings(s.topics, p + ".topics"), goals: points(s.goals, p + ".goals"), note: nullable(s.note, p + ".note", asString) };
};
const course = (v: unknown, p: string): CurriculumCourse => {
  const c = asRecord(v, p);
  return {
    id: nodeId(c.id, p + ".id"), title: asString(c.title, p + ".title"), subtitle: nullable(c.subtitle, p + ".subtitle", asString),
    lines: strings(c.lines, p + ".lines"), summary: asString(c.summary, p + ".summary"), details: nullable(c.details, p + ".details", strings),
    tools: nullable(c.tools, p + ".tools", (value, path) => list(value, path, (tool, key) => { const t = asRecord(tool, key); return { key: asString(t.key, key + ".key"), name: asString(t.name, key + ".name"), image: nullable(t.image, key + ".image", asString) }; })),
    stages: nullable(c.stages, p + ".stages", (value, path) => list(value, path, stage)), shared: nullable(c.shared, p + ".shared", asString),
    curriculum: nullable(c.curriculum, p + ".curriculum", asString), topics: nullable(c.topics, p + ".topics", strings),
    pointsTitle: nullable(c.pointsTitle, p + ".pointsTitle", asString), pointsStart: nullable(c.pointsStart, p + ".pointsStart", asInteger),
    points: nullable(c.points, p + ".points", points), note: nullable(c.note, p + ".note", asString), levelUp: strings(c.levelUp, p + ".levelUp"),
    classLabel: asString(c.classLabel, p + ".classLabel"), competitions: strings(c.competitions, p + ".competitions"),
  };
};
export function parseContent(v: unknown, p: string): CurriculumContent {
  const c = asRecord(v, p); const lanes = asRecord(c.lanes, p + ".lanes");
  const courses = list(c.courses, p + ".courses", course);
  if (courses.length !== curriculumNodeIds.length || new Set(courses.map(item => item.id)).size !== curriculumNodeIds.length) throw new WireContractError(p + ".courses", "11 unique fixed course IDs");
  return {
    courses,
    lanes: Object.fromEntries(curriculumLaneIds.map(key => { const l = asRecord(lanes[key], p + ".lanes." + key); return [key, { name: asString(l.name, p + ".name"), desc: asString(l.desc, p + ".desc") }]; })) as CurriculumContent["lanes"],
    shared: Object.fromEntries(Object.entries(asRecord(c.shared, p + ".shared")).map(([key, value]) => { const s = asRecord(value, p + ".shared." + key); return [key, { title: asString(s.title, p + ".title"), lead: asString(s.lead, p + ".lead"), points: points(s.points, p + ".points") }]; })),
    competitions: Object.fromEntries(Object.entries(asRecord(c.competitions, p + ".competitions")).map(([key, value]) => { const s = asRecord(value, p + ".competitions." + key); return [key, { name: asString(s.name, p + ".name"), when: asString(s.when, p + ".when"), note: asString(s.note, p + ".note") }]; })),
    footnote: asString(c.footnote, p + ".footnote"), contactNote: asString(c.contactNote, p + ".contactNote"),
  };
}
export const revision = asNonNegativeInteger;
