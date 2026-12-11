import type { CurriculumPublished } from "../curriculum/models";
import type { ParentCurriculum, ParentPage } from "./models";
export type ParentResource<T> = { data: T | null; isLoading: boolean; error: Error | null; retry: () => void };
export type ParentPageResource<T> = ParentResource<ParentPage<T>> & { page: number; setPage: (page: number) => void };
export type ParentBoard = ParentCurriculum & { board: CurriculumPublished | null };
export type ParentLinkGuardian = { relationId: string; label: string; phoneLast4: string; primary: boolean };
export type ParentLinksWorkspace = {
  query: ParentPageResource<import("./models").ParentStudentLink>;
  selected: import("./models").ParentStudentLink | null;
  select: (studentId: string | null) => void;
  setEnabled: (enabled: boolean) => void;
  guardians: ParentResource<ParentLinkGuardian[]>;
  history: ParentResource<import("./models").ParentLinkAudit[]>;
  issue: (input: import("./models").ParentLinkIssue) => Promise<import("./models").ParentLinkIssued>;
  change: (action: "revoke" | "unlock", link: import("./models").ParentLink) => Promise<void>;
  pending: boolean;
};
