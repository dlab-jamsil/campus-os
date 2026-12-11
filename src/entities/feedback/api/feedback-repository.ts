import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import {
  parseFeedbackDto,
  parseFeedbackPageDto,
  parseFeedbackDeliveryHistoryPageDto,
  parseFeedbackSemesterPageDto,
  parseFeedbackSendDto,
  parseFeedbackTargetPageDto,
  parseFeedbackContactDto,
  parseFeedbackContactPageDto,
} from "./feedback-dto";
import {
  feedbackPhaseDto,
  mapFeedback,
  mapFeedbackDeliveryHistory,
  mapFeedbackPage,
  mapFeedbackSemesterPage,
  mapFeedbackSend,
  mapFeedbackTargetPage,
  type FeedbackPhase,
  type FeedbackTarget,
  feedbackContactChannelDto,
  mapFeedbackContact,
  type FeedbackContactChannel,
} from "./feedback-mapper";

export type FeedbackRequester = {
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

const positiveId = (value: string, label: string) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${label} 식별자가 올바르지 않습니다.`);
  }
  return parsed;
};

export const getFeedback = async (
  requester: FeedbackRequester,
  feedbackId: string,
  signal?: AbortSignal,
) => {
  const response = await requester.request(
    `/v1/feedback/${positiveId(feedbackId, "피드백")}`,
    { signal },
  );
  return mapFeedback(parseFeedbackDto(response.data));
};

export const getFeedbackPage = async (
  requester: FeedbackRequester,
  input: {
    semesterId: string;
    enrollmentId?: string;
    phase?: FeedbackPhase;
    page?: number;
    size?: number;
    signal?: AbortSignal;
  },
) => {
  const params = new URLSearchParams({
    semesterId: String(positiveId(input.semesterId, "학기")),
    page: String(input.page ?? 0),
    size: String(input.size ?? 100),
  });
  if (input.enrollmentId) {
    params.set("enrollmentId", String(positiveId(input.enrollmentId, "수강")));
  }
  if (input.phase) params.set("phase", feedbackPhaseDto[input.phase]);
  const response = await requester.request(`/v1/feedback?${params.toString()}`, {
    signal: input.signal,
  });
  return mapFeedbackPage(parseFeedbackPageDto(response.data));
};

export const saveFeedbackDraft = async (
  requester: FeedbackRequester,
  input: {
    enrollmentId: string;
    semesterId: string;
    phase: FeedbackPhase;
    body: string;
    version: number | null;
  },
) => {
  const path = [
    `/v1/feedback/enrollments/${positiveId(input.enrollmentId, "수강")}`,
    `/phases/${feedbackPhaseDto[input.phase]}/draft`,
    `?semesterId=${positiveId(input.semesterId, "학기")}`,
  ].join("");
  const response = await requester.request(path, {
    method: "PUT",
    body: { body: input.body.trim(), version: input.version },
  });
  return mapFeedback(parseFeedbackDto(response.data));
};

export const sendFeedback = async (
  requester: FeedbackRequester,
  input: { feedbackId: string; version: number; guardianRelationId?: string },
) => {
  const response = await requester.request(
    `/v1/student-term-feedback/${positiveId(input.feedbackId, "피드백")}/send`,
    { method: "POST", body: { version: input.version, guardianRelationId: input.guardianRelationId ? positiveId(input.guardianRelationId, "보호자 관계") : undefined } },
  );
  return mapFeedbackSend(parseFeedbackSendDto(response.data));
};

export const getFeedbackDeliveryHistory = async (
  requester: FeedbackRequester,
  studentId: string,
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams({ studentId: String(positiveId(studentId, "학생")), page: "0", size: "100" });
  const response = await requester.request(`/v1/feedback/deliveries?${params.toString()}`, { signal });
  const page = parseFeedbackDeliveryHistoryPageDto(response.data);
  return { items: page.items.map(mapFeedbackDeliveryHistory), totalElements: page.totalElements };
};

export const getFeedbackContactHistory = async (
  requester: FeedbackRequester,
  studentId: string,
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams({
    studentId: String(positiveId(studentId, "학생")),
    page: "0",
    size: "100",
  });
  const response = await requester.request(`/v1/feedback/contacts?${params.toString()}`, { signal });
  const page = parseFeedbackContactPageDto(response.data);
  return { items: page.items.map(mapFeedbackContact), totalElements: page.totalElements };
};

export const recordFeedbackContact = async (
  requester: FeedbackRequester,
  input: {
    enrollmentId: string;
    semesterId: string;
    phase: FeedbackPhase;
    channel: FeedbackContactChannel;
    guardianRelationId?: string;
    contactedAt: string;
    note: string;
    idempotencyKey: string;
  },
) => {
  const path = [
    `/v1/feedback/enrollments/${positiveId(input.enrollmentId, "수강")}`,
    `/phases/${feedbackPhaseDto[input.phase]}/contacts`,
    `?semesterId=${positiveId(input.semesterId, "학기")}`,
  ].join("");
  const response = await requester.request(path, {
    method: "POST",
    body: {
      channel: feedbackContactChannelDto[input.channel],
      guardianRelationId: input.guardianRelationId
        ? positiveId(input.guardianRelationId, "보호자 관계")
        : undefined,
      contactedAt: input.contactedAt,
      note: input.note.trim(),
      idempotencyKey: input.idempotencyKey,
    },
  });
  return mapFeedbackContact(parseFeedbackContactDto(response.data));
};

export type FeedbackSemesterFilters = {
  keyword?: string;
  page?: number;
  size?: number;
  signal?: AbortSignal;
};

export const getFeedbackSemesters = async (
  requester: FeedbackRequester,
  input: FeedbackSemesterFilters = {},
) => {
  const params = new URLSearchParams({
    page: String(input.page ?? 0),
    size: String(input.size ?? 100),
  });
  if (input.keyword?.trim()) params.set("keyword", input.keyword.trim());
  const response = await requester.request(`/v1/feedback/semesters?${params.toString()}`, {
    signal: input.signal,
  });
  return mapFeedbackSemesterPage(parseFeedbackSemesterPageDto(response.data));
};

export type FeedbackEnrollmentStatusFilter =
  | "ACTIVE"
  | "ENROLLED"
  | "PAUSED"
  | "COMPLETED"
  | "WITHDRAWN";

export type FeedbackTargetFilters = {
  semesterId?: string;
  enrollmentId?: string;
  phase?: FeedbackPhase;
  enrollmentStatus?: FeedbackEnrollmentStatusFilter;
  keyword?: string;
  page?: number;
  size?: number;
  signal?: AbortSignal;
};

export const getFeedbackTargets = async (
  requester: FeedbackRequester,
  input: FeedbackTargetFilters = {},
) => {
  const params = new URLSearchParams({
    enrollmentStatus: input.enrollmentStatus ?? "ACTIVE",
    page: String(input.page ?? 0),
    size: String(input.size ?? 100),
  });
  if (input.semesterId) {
    params.set("semesterId", String(positiveId(input.semesterId, "학기")));
  }
  if (input.enrollmentId) {
    params.set("enrollmentId", String(positiveId(input.enrollmentId, "수강")));
  }
  if (input.phase) params.set("phase", feedbackPhaseDto[input.phase]);
  if (input.keyword?.trim()) params.set("keyword", input.keyword.trim());
  const response = await requester.request(`/v1/feedback/targets?${params.toString()}`, {
    signal: input.signal,
  });
  return mapFeedbackTargetPage(
    parseFeedbackTargetPageDto(
      response.data,
      input.phase ? feedbackPhaseDto[input.phase] : undefined,
    ),
  );
};

const targetHistoryStatuses = ["ACTIVE", "COMPLETED", "WITHDRAWN"] as const;

const getAllTargetsForStatus = async (
  requester: FeedbackRequester,
  enrollmentStatus: (typeof targetHistoryStatuses)[number],
  signal?: AbortSignal,
) => {
  const first = await getFeedbackTargets(requester, {
    enrollmentStatus,
    page: 0,
    size: 100,
    signal,
  });
  const pages = [first];
  for (let page = 1; page < first.pagination.totalPages; page += 1) {
    pages.push(await getFeedbackTargets(requester, {
      enrollmentStatus,
      page,
      size: 100,
      signal,
    }));
  }
  return pages.flatMap((result) => result.items);
};

export const getAllFeedbackTargets = async (
  requester: FeedbackRequester,
  signal?: AbortSignal,
): Promise<FeedbackTarget[]> => {
  const groups = await Promise.all(
    targetHistoryStatuses.map((status) =>
      getAllTargetsForStatus(requester, status, signal)),
  );
  const targetsByEnrollment = new Map<string, FeedbackTarget>();
  groups.flat().forEach((target) => {
    if (!targetsByEnrollment.has(target.enrollmentId)) {
      targetsByEnrollment.set(target.enrollmentId, target);
    }
  });
  return [...targetsByEnrollment.values()];
};
