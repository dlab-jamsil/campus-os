import { asEnum, asNonNegativeInteger, asNullableId, asNullableIsoInstant, asNullableString, asRecord } from "../../../shared/api/wire-contract";
import { feedbackPhaseDto, type FeedbackPhase, type FeedbackTarget, type TermFeedback } from "./feedback-mapper";
import { getFeedbackPage, getFeedbackTargets, type FeedbackRequester } from "./feedback-repository";

export type WorkflowTarget = { target: FeedbackTarget; phase: FeedbackPhase };
export type FeedbackWorkflow = {
  version: number;
  skipReason: string | null;
  skippedBy: number | null;
  skippedAt: string | null;
  reviewStatus: "NOT_REVIEWED" | "REVIEWED";
  reviewedBy: number | null;
  reviewedAt: string | null;
  reviewedVersion: number | null;
  feedbackVersion: number | null;
};
export type WorkflowSnapshot = { workflow: FeedbackWorkflow; entry: TermFeedback | null; target: FeedbackTarget };
export type WorkflowMutation = WorkflowTarget & { action: "skip" | "restore" | "review"; expectedVersion: number; reason?: string };
export class WorkflowConflictError extends Error {
  constructor(readonly snapshot: WorkflowSnapshot, code?: string) {
    const reasons: Record<string, string> = {
      FEEDBACK_ALREADY_SHARED: "발송 중이거나 연락이 완료된 피드백은 제외할 수 없습니다.",
      FEEDBACK_SKIPPED: "제외된 피드백은 복원한 뒤 변경할 수 있습니다.",
      FEEDBACK_ENROLLMENT_INACTIVE: "종료된 수강의 피드백은 변경할 수 없습니다.",
      FEEDBACK_NOT_DRAFT: "작성 중인 초안만 검토할 수 있습니다.",
    };
    super(`${reasons[code ?? ""] ?? "피드백 상태가 변경되었습니다."} 최신 상태와 본문을 확인한 뒤 다시 시도해 주세요.`);
  }
}
export function parseFeedbackWorkflow(value: unknown): FeedbackWorkflow {
  const dto = asRecord(value);
  const version = (key: string) => dto[key] === null ? null : asNonNegativeInteger(dto[key], key);
  return {
    version: asNonNegativeInteger(dto.version, "version"),
    skipReason: asNullableString(dto.skipReason, "skipReason"),
    skippedBy: asNullableId(dto.skippedBy, "skippedBy"),
    skippedAt: asNullableIsoInstant(dto.skippedAt, "skippedAt"),
    reviewStatus: asEnum(dto.reviewStatus, ["NOT_REVIEWED", "REVIEWED"] as const, "reviewStatus"),
    reviewedBy: asNullableId(dto.reviewedBy, "reviewedBy"),
    reviewedAt: asNullableIsoInstant(dto.reviewedAt, "reviewedAt"),
    reviewedVersion: version("reviewedVersion"), feedbackVersion: version("feedbackVersion"),
  };
}
const endpoint = ({ target, phase }: WorkflowTarget, suffix: string) =>
  `/v1/feedback/enrollments/${encodeURIComponent(target.enrollmentId)}/phases/${feedbackPhaseDto[phase]}/${suffix}?semesterId=${encodeURIComponent(target.semester.id)}`;

export async function readWorkflow(requester: FeedbackRequester, input: WorkflowTarget): Promise<WorkflowSnapshot> {
  // Read the body before its workflow version; a later edit will make the review fail closed.
  const page = await getFeedbackPage(requester, { enrollmentId: input.target.enrollmentId, semesterId: input.target.semester.id, phase: input.phase, size: 1 });
  const response = await requester.request(endpoint(input, "workflow"));
  const targets = await getFeedbackTargets(requester, { enrollmentId: input.target.enrollmentId, semesterId: input.target.semester.id });
  return { workflow: parseFeedbackWorkflow(response.data), entry: page.items.find((entry) => entry.phase === input.phase && entry.enrollmentId === input.target.enrollmentId) ?? null, target: targets.items.find((target) => target.enrollmentId === input.target.enrollmentId) ?? input.target };
}
export async function mutateWorkflow(requester: FeedbackRequester, input: WorkflowMutation) {
  const response = await requester.request(endpoint(input, input.action === "review" ? "review" : "skip") + (input.action === "restore" ? `&expectedVersion=${input.expectedVersion}` : ""), {
    method: input.action === "skip" ? "PUT" : input.action === "restore" ? "DELETE" : "POST",
    ...(input.action === "restore" ? {} : { body: { expectedVersion: input.expectedVersion, ...(input.action === "skip" ? { reason: input.reason?.trim() } : {}) } }),
  });
  return parseFeedbackWorkflow(response.data);
}
