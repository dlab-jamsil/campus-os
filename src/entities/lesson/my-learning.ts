/** BE #423 5번 `GET /v1/lessons/my-learning`. 학생 본인의 이어서 학습 위치와 교안별 진도입니다. */
export const myLearningStates = ["IN_PROGRESS", "NOT_STARTED", "DONE"] as const;
export type MyLearningState = (typeof myLearningStates)[number];

export type MyLearningContinue = {
  collectionId: string;
  collectionTitle: string;
  /** 챕터(lesson) ID */
  lessonId: string;
  chapterTitle: string;
  unitId: string;
  unitSequence: number;
  unitTitle: string;
  completedUnitCount: number;
  totalUnitCount: number;
};

export type MyLearningCollection = {
  collectionId: string;
  title: string;
  state: MyLearningState;
  completedUnitCount: number;
  totalUnitCount: number;
  completedChapterCount: number;
  totalChapterCount: number;
  lastLearnedAt: string | null;
};

export type MyLearning = {
  continue: MyLearningContinue | null;
  /** 학생에게 보이는 교안, 연결 순서. 미방문 챕터도 0으로 포함합니다. */
  collections: MyLearningCollection[];
};

export type LoadMyLearning = (signal?: AbortSignal) => Promise<MyLearning>;

export const unitRate = (completed: number, total: number) => total > 0 ? Math.round((completed / total) * 100) : 0;
