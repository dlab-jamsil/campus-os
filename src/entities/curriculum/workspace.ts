import type { LevelUpCondition, LevelUpInput, PlacementSummary, PlacementSummaryFilter } from "./level-up";
import type { ContestGuide } from "../contest/contest-guides";
import type { AssessmentAssignment } from "../testing/assessment-models";
import type { CurriculumAudit, CurriculumBatchInput, CurriculumDraft, CurriculumPlacement, CurriculumPlacementInput, CurriculumPublished, CurriculumSaveInput, CurriculumSchedule } from "./models";

type Query<T> = { data: T | null; isLoading: boolean; error: Error | null; retry: () => void };
type Command<I, O> = { execute: (input: I) => Promise<O>; isPending: boolean; error: Error | null };
export type CurriculumWorkspace = {
  scopeKey: string | null; canEdit: boolean; canPlace: boolean;
  draftQuery: Query<CurriculumDraft>; publishedQuery: Query<CurriculumPublished>;
  timetableQuery: Query<CurriculumSchedule[]>; historyQuery: Query<CurriculumAudit[]>;
  contestsQuery: Query<ContestGuide[]>; placementQuery: Query<CurriculumPlacement>;
  conditionsQuery: Query<LevelUpCondition[]>;
  loadPlacementSummary: (filter: PlacementSummaryFilter, signal?: AbortSignal) => Promise<PlacementSummary>;
  loadPlacement: (studentId: string, signal?: AbortSignal) => Promise<CurriculumPlacement>;
  /** 배치 표의 진단·테스트 열에 쓰는 학생별 기존 평가 배정 조회입니다. */
  loadAssessments?: (studentId: string, signal?: AbortSignal) => Promise<AssessmentAssignment[]>;
  commands: {
    saveCondition: Command<LevelUpInput & { version?: number }, LevelUpCondition>;
    deleteCondition: Command<Pick<LevelUpCondition, "nodeId" | "version">, void>;
    save: Command<CurriculumSaveInput, CurriculumDraft>;
    publish: Command<Pick<CurriculumDraft, "revision" | "publishedRevision">, CurriculumDraft>;
    place: Command<{ studentId: string; placement: CurriculumPlacementInput }, CurriculumPlacement>;
    batch: Command<CurriculumBatchInput, CurriculumPlacement[]>;
  };
};
