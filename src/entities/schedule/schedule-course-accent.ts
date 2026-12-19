import type { CurriculumLaneId } from "../curriculum/models";
import type { RoadmapGroup } from "../models";

export const courseAccentTones = ["green", "blue", "violet", "amber", "rose"] as const;

export type CourseAccentTone = (typeof courseAccentTones)[number];
export type CourseAccent = { tone: CourseAccentTone; trackLabel: string; lane?: CurriculumLaneId };

const isCourseAccentTone = (value: string): value is CourseAccentTone => (
  courseAccentTones.includes(value as CourseAccentTone)
);

export const createCourseAccentMap = (roadmapGroups: RoadmapGroup[], lanes: Record<string, CurriculumLaneId> = {}): Record<string, CourseAccent> => {
  const accents: Record<string, CourseAccent> = {};
  const orderedGroups = [...roadmapGroups].sort((left, right) => left.order - right.order);

  for (const group of orderedGroups) {
    if (!isCourseAccentTone(group.tone)) continue;
    for (const item of group.items) {
      accents[item.courseId] ??= { tone: group.tone, trackLabel: group.label };
    }
  }

  const tones: Record<CurriculumLaneId, CourseAccentTone> = { common: "rose", python: "blue", aistudio: "violet", maker: "green", data: "blue" };
  for (const [id, lane] of Object.entries(lanes)) accents[id] = { lane, tone: tones[lane], trackLabel: "" };
  return accents;
};
