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

export type RubricDraft = { id: string; label: string; descriptor: string };
export type ObjectiveDraft = {
  id: string;
  objectiveKey?: string;
  title: string;
  description: string;
  /** 리포트 도달률 가중치. 이 탭에서는 바꾸지 않고 조회한 값을 그대로 보냅니다. */
  weight: number;
  rubric: RubricDraft[];
  lessonIds: string[];
};

export const objectiveLimits = { items: 50, title: 150, description: 1000, label: 40, descriptor: 500, minLevels: 2, maxLevels: 5 } as const;
// 백엔드 계약의 기본 권장 4단계. 1이 가장 낮습니다.
const defaultLabels = ["시작", "보통", "능숙", "탁월"];

let sequence = 0;
const localId = () => `objective-draft-${++sequence}`;

export const collectionOwner = (collectionId: string): ObjectiveOwner => ({ ownerType: "COLLECTION", collectionId, courseId: null });
export const rubricRow = (label = ""): RubricDraft => ({ id: localId(), label, descriptor: "" });
export const newObjective = (): ObjectiveDraft => ({
  id: localId(), title: "", description: "", weight: 1, rubric: defaultLabels.map(label => rubricRow(label)), lessonIds: [],
});

export const toDrafts = (items: ObjectiveItem[]): ObjectiveDraft[] => items.map(item => ({
  id: item.objectiveKey, objectiveKey: item.objectiveKey, title: item.title, description: item.description, weight: item.weight,
  rubric: item.rubric.map(row => ({ id: localId(), label: row.label, descriptor: row.descriptor })), lessonIds: [...item.lessonIds],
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

/** 서버 오류 경로를 화면의 입력칸 경로로 맞춥니다. 단계 번호 오류는 해당 단계 이름 칸에 표시합니다. */
export function fieldPath(path: string) {
  const rubric = path.match(/^(items\[\d+\]\.rubric\[\d+\])/);
  if (rubric) return `${rubric[1]}.label`;
  const field = path.match(/^(items\[\d+\]\.(?:title|description|rubric|lessonIds))/);
  if (field) return field[1];
  return path.match(/^items\[\d+\]/)?.[0] ?? path;
}
