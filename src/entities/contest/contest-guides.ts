export type ContestStatus = "DRAFT" | "PUBLISHED" | "ENDED";
export type ContestGuide = { id: string; name: string; organizer: string; summary: string; fit: string; officialUrl: string; schedule: string[]; preparation: string[]; status: ContestStatus; version: number; updatedByAccountId: string; updatedAt: string };
export type SaveContestInput = Omit<ContestGuide, "id" | "status" | "updatedByAccountId" | "updatedAt"> & { id?: string };

export type ContestSource = {
  id: string;
  name: string;
  baseUrl: string;
  allowedHost: string;
  adapterKey: string;
  parserVersion: string;
  active: boolean;
  collectionStatus: "NEVER" | "RUNNING" | "SUCCESS" | "FAILED";
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastFailureCode: string | null;
  version: number;
};
export type CreateContestSourceInput = Pick<ContestSource, "name" | "baseUrl" | "adapterKey" | "parserVersion" | "active">;

export type ContestCandidateStatus = "PENDING" | "PUBLISHED" | "REJECTED";
export type ContestCandidate = {
  id: string;
  sourceId: string;
  contestId: string | null;
  sourceUrl: string;
  contentHash: string;
  parserVersion: string;
  collectedAt: string;
  name: string;
  organizer: string;
  summary: string;
  fit: string;
  officialUrl: string;
  schedule: string[];
  preparation: string[];
  status: ContestCandidateStatus;
  reviewedByAccountId: string | null;
  reviewedAt: string | null;
  version: number;
};
export type SaveContestCandidateInput = Pick<ContestCandidate, "id" | "name" | "organizer" | "summary" | "fit" | "officialUrl" | "schedule" | "preparation" | "version">;
export type ContestCandidateDiff = {
  candidate: ContestCandidate;
  contest: ContestGuide | null;
  changedFields: string[];
  fields: Record<string, { current: unknown; candidate: unknown; changed: boolean }>;
};
