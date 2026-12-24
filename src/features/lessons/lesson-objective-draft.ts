import type {
  ObjectiveItem, ObjectiveOwner, ObjectiveRevision, ObjectiveRevisionPage, ObjectiveSet, ObjectiveSetInput,
} from "../../entities/objective/model/objective";

/** `useLmsData().objectives`에서 교안 평가지표 탭이 쓰는 부분입니다. 서버가 같은 권한을 다시 검증합니다. */
export type LessonObjectiveAccess = {
  scopeKey?: string;
  load: (owner: ObjectiveOwner, signal?: AbortSignal) => Promise<ObjectiveSet>;
  save: (owner: ObjectiveOwner, input: ObjectiveSetInput) => Promise<ObjectiveSet>;
  revisions: (owner: ObjectiveOwner, page?: number, size?: number, signal?: AbortSignal) => Promise<ObjectiveRevisionPage>;
  revision: (owner: ObjectiveOwner, revision: number, signal?: AbortSignal) => Promise<ObjectiveRevision>;
  canEdit: (owner: ObjectiveOwner) => boolean;
  error: (cause: unknown) => { message: string; paths: string[]; conflict: boolean; status?: number };
};

/** `edited`가 false인 단계는 기본 문구라 단계 수를 바꾸면 새 척도의 이름으로 다시 채웁니다. */
export type RubricDraft = { id: string; label: string; descriptor: string; edited: boolean };
export type ObjectiveDraft = {
  id: string;
  objectiveKey?: string;
  title: string;
  description: string;
  /** 리포트 도달률 가중치. 이 탭에서는 바꾸지 않고 조회한 값을 그대로 보냅니다. */
  weight: number;
  rubric: RubricDraft[];
  /** 단계 수를 줄여 빠진 단계. 같은 편집 중에 다시 늘리면 앞에서부터 되살립니다. 저장하지 않습니다. */
  hiddenRubric?: RubricDraft[];
  lessonIds: string[];
};

export const objectiveLimits = { lessons: 100, items: 50, title: 150, description: 1000, label: 40, descriptor: 500, minLevels: 2, maxLevels: 5 } as const;
// 척도별 기본 단계 이름. 백엔드 계약의 기본 권장은 4단계이며 1이 가장 낮습니다.
const scaleLabels: Record<number, string[]> = {
  2: ["도달 전", "도달"], 3: ["시작", "보통", "능숙"], 4: ["시작", "보통", "능숙", "탁월"], 5: ["시작", "기초", "보통", "능숙", "탁월"],
};
const defaultLevels = 4;

let sequence = 0;
const localId = () => `objective-draft-${++sequence}`;

export const collectionOwner = (collectionId: string): ObjectiveOwner => ({ ownerType: "COLLECTION", collectionId, courseId: null });
export const rubricRow = (label = ""): RubricDraft => ({ id: localId(), label, descriptor: "", edited: false });
export const newObjective = (): ObjectiveDraft => ({
  id: localId(), title: "", description: "", weight: 1, rubric: scaleLabels[defaultLevels].map(label => rubricRow(label)), lessonIds: [],
});

/**
 * 단계 수를 바꿉니다. 빠지는 단계는 hiddenRubric에 보관하고, 늘릴 때 보관한 단계를 먼저 되살립니다.
 * 편집하지 않은 기본 문구는 새 척도의 이름으로 바꾸고 사용자가 입력한 단계는 그대로 둡니다.
 * `lost`는 이번에 빠지는 단계 중 사용자가 입력한 단계 번호입니다.
 */
export function resizeRubric(draft: ObjectiveDraft, levels: number) {
  const pool = [...draft.rubric, ...(draft.hiddenRubric ?? [])];
  const kept = pool.slice(0, levels);
  const rubric = [...kept, ...Array.from({ length: levels - kept.length }, () => rubricRow())]
    .map((row, i) => row.edited ? row : { ...row, label: scaleLabels[levels]?.[i] ?? "" });
  const lost = draft.rubric.slice(levels).flatMap((row, i) => row.edited ? [levels + i + 1] : []);
  return { next: { ...draft, rubric, hiddenRubric: pool.slice(levels) }, lost };
}

export const toDrafts = (items: ObjectiveItem[]): ObjectiveDraft[] => items.map(item => ({
  id: item.objectiveKey, objectiveKey: item.objectiveKey, title: item.title, description: item.description, weight: item.weight,
  rubric: item.rubric.map(row => ({ id: localId(), label: row.label, descriptor: row.descriptor, edited: true })), lessonIds: [...item.lessonIds],
}));

export const toInput = (version: number | null, drafts: ObjectiveDraft[]): ObjectiveSetInput => ({
  version,
  items: drafts.map(draft => ({
    objectiveKey: draft.objectiveKey, title: draft.title.trim(), description: draft.description.trim(), weight: draft.weight,
    rubric: draft.rubric.map((row, index) => ({ level: index + 1, label: row.label.trim(), descriptor: row.descriptor.trim() })),
    lessonIds: draft.lessonIds,
  })),
});

/** 화면용 id를 빼고 저장될 값만 비교합니다. */
export const sameDrafts = (left: ObjectiveDraft[], right: ObjectiveDraft[]) =>
  JSON.stringify(toInput(null, left).items) === JSON.stringify(toInput(null, right).items);

/** 저장 전에 알 수 있는 오류입니다. 키는 서버 오류 경로와 같은 `items[0].title` 형식입니다. */
export function validateDrafts(drafts: ObjectiveDraft[]) {
  const errors = new Map<string, string>();
  drafts.forEach((draft, index) => {
    if (!draft.title.trim()) errors.set(`items[${index}].title`, "평가지표 제목을 입력해 주세요.");
    draft.rubric.forEach((row, level) => {
      if (!row.label.trim()) errors.set(`items[${index}].rubric[${level}].label`, `${level + 1}단계 이름을 입력해 주세요.`);
    });
  });
  return errors;
}

/** 서버 오류 경로를 화면의 입력칸 경로로 맞춥니다. 기준 오류는 기준 칸, 단계 번호 등 나머지 단계 오류는 이름 칸에 표시합니다. */
export function fieldPath(path: string) {
  const rubric = path.match(/^(items\[\d+\]\.rubric\[\d+\])(?:\.(\w+))?/);
  if (rubric) return `${rubric[1]}.${rubric[2] === "descriptor" ? "descriptor" : "label"}`;
  const field = path.match(/^(items\[\d+\]\.(?:title|description|rubric|lessonIds))/);
  if (field) return field[1];
  return path.match(/^items\[\d+\]/)?.[0] ?? path;
}
