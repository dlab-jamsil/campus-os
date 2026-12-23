export type ObjectiveOwner =
  | { ownerType: "COLLECTION"; collectionId: string; courseId: null }
  | { ownerType: "COURSE"; courseId: string; collectionId: null };

export type ObjectiveRubricLevel = { level: number; label: string; descriptor: string };
export type ObjectiveItem = {
  objectiveKey: string;
  sequence: number;
  title: string;
  description: string;
  levels: 2 | 3 | 4 | 5;
  rubric: ObjectiveRubricLevel[];
  weight: number;
  lessonIds: string[];
};

export type ObjectiveSetInput = {
  version: number | null;
  items: {
    objectiveKey?: string;
    title: string;
    description?: string;
    rubric: { level: number; label: string; descriptor?: string }[];
    weight?: number;
    lessonIds?: string[];
  }[];
};

type Snapshot = ObjectiveOwner & { revision: number; items: ObjectiveItem[] };
export type ObjectiveSet = Snapshot & {
  id: string | null;
  version: number | null;
  updatedByName: string | null;
  updatedAt: string | null;
};

type Change = { changedByName: string; changedAt: string };
export type ObjectiveRevision = Snapshot & Change & { setId: string };
export type ObjectiveRevisionPage = {
  content: (Change & { revision: number; itemCount: number })[];
  page: number;
  size: number;
  totalElements: number;
};
export type CourseObjectiveSources = {
  courseId: string;
  course: ObjectiveSet;
  collections: { collectionId: string; title: string; published: boolean; sequence: number; set: ObjectiveSet }[];
};
