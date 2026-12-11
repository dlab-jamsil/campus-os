import { expect, test } from "@playwright/test";
import {
  getFeedbackPage,
  getFeedbackSemesters,
  getFeedbackTargets,
  getAllFeedbackTargets,
  saveFeedbackDraft,
  sendFeedback,
  getFeedbackContactHistory,
  recordFeedbackContact,
  type FeedbackRequester,
} from "../../src/entities/feedback/api/feedback-repository";
import { parseFeedbackTargetPageDto } from "../../src/entities/feedback/api/feedback-dto";
import { feedbackDeliveryKey, mapFeedbackTarget } from "../../src/entities/feedback/api/feedback-mapper";
import type { ApiResponse } from "../../src/shared/api/api-client";

const response = <T>(data: T, status = 200): ApiResponse<T> => ({
  data,
  status,
  requestId: "feedback-request",
  headers: new Headers(),
});

const feedback = {
  feedbackId: 701,
  enrollmentId: 401,
  semesterId: 101,
  semesterName: "2026 가을학기",
  phase: "BEGINNING",
  courseId: 301,
  courseCode: "PY-C1",
  courseName: "Python C1",
  authorAccountId: 2,
  authorName: "Young",
  status: "DRAFT",
  body: "수업 참여가 안정적입니다.",
  authoredAt: "2026-08-21T01:00:00Z",
  sentAt: null,
  version: 3,
};

test("피드백 학기 directory와 target filter는 최종 조회 계약을 사용한다", async () => {
  const paths: string[] = [];
  const requester: FeedbackRequester = {
    async request<T>(path): Promise<ApiResponse<T>> {
      paths.push(path);
      if (path.startsWith("/v1/feedback/semesters")) return response({ items: [{ semesterId: 101, semesterName: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", weekCount: 12, status: "CURRENT" }], page: 0, size: 20, totalElements: 1, totalPages: 1 } as T);
      return response({ items: [{ enrollmentId: 401, enrollmentStatus: "ENROLLED", student: { id: 201, name: "학생 A" }, semester: { id: 101, name: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" }, course: { id: 301, name: "Python C1" }, instructor: { id: 2, name: "Young" }, phases: [{ phase: "MIDDLE", feedbackId: null, version: null, status: "REQUIRED" }] }], page: 0, size: 20, totalElements: 1, totalPages: 1 } as T);
    },
  };

  const semesters = await getFeedbackSemesters(requester, { keyword: "가을", size: 20 });
  const targets = await getFeedbackTargets(requester, { semesterId: "101", enrollmentId: "401", phase: "middle", keyword: "학생", size: 20 });

  expect(paths[0]).toContain("/v1/feedback/semesters?");
  expect(paths[0]).toContain("keyword=%EA%B0%80%EC%9D%84");
  expect(paths[1]).toContain("enrollmentStatus=ACTIVE");
  expect(paths[1]).toContain("enrollmentId=401");
  expect(paths[1]).toContain("phase=MIDDLE");
  expect(semesters.items[0]).toMatchObject({ id: "101", status: "current", weekCount: 12 });
  expect(targets.items[0].phases[0]).toMatchObject({ phase: "middle", status: "required", feedbackId: null, version: null });
});

test("피드백 target slot은 REQUIRED와 stable feedback/version 조합을 엄격히 검증한다", () => {
  const invalid = { items: [{ enrollmentId: 401, enrollmentStatus: "ENROLLED", student: { id: 201, name: "학생 A" }, semester: { id: 101, name: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" }, course: { id: 301, name: "Python C1" }, instructor: null, phases: [{ phase: "BEGINNING", feedbackId: null, version: null, status: "DRAFT" }] }], page: 0, size: 20, totalElements: 1, totalPages: 1 };
  expect(() => parseFeedbackTargetPageDto(invalid)).toThrow(expect.objectContaining({ expected: expect.stringMatching(/paired feedbackId and version/) }));
  const contactOnly = structuredClone(invalid);
  contactOnly.items[0].phases[0].status = "SENT";
  expect(parseFeedbackTargetPageDto(contactOnly, "BEGINNING").items[0].phases[0]).toMatchObject({ status: "SENT", feedbackId: null, version: null });
});

test("휴원 기간의 피드백 제외 상태와 예정일을 보존한다", () => {
  const target = { enrollmentId: 401, enrollmentStatus: "PAUSED", student: { id: 201, name: "학생 A" }, semester: { id: 101, name: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" }, course: { id: 301, name: "Python C1" }, instructor: null, phases: [{ phase: "BEGINNING", feedbackId: null, version: null, status: "SKIPPED", eligible: false, dueDate: "2026-08-25" }] };
  const result = parseFeedbackTargetPageDto({ items: [target], page: 0, size: 20, totalElements: 1, totalPages: 1 }, "BEGINNING");
  expect(mapFeedbackTarget(result.items[0]).phases[0]).toMatchObject({ status: "skipped", eligible: false, dueDate: "2026-08-25" });
});

test("별도 연락 기록은 stable scope와 idempotency key를 보내고 감사 snapshot을 매핑한다", async () => {
  const requests: { path: string; options: Parameters<FeedbackRequester["request"]>[1] }[] = [];
  const contact = { id: 801, enrollmentId: 401, semesterId: 101, phase: "MIDDLE", channel: "KAKAO", guardianRelationId: 31, guardianNameSnapshot: "김보호", actorAccountId: 2, actorNameSnapshot: "Young", contactedAt: "2026-08-24T01:30:00Z", note: "카카오톡 안내", createdAt: "2026-08-24T01:31:00Z" };
  const requester: FeedbackRequester = {
    async request<T>(path, options): Promise<ApiResponse<T>> {
      requests.push({ path, options });
      return response((path.startsWith("/v1/feedback/contacts?")
        ? { items: [contact], page: 0, size: 100, totalElements: 1, totalPages: 1 }
        : contact) as T);
    },
  };

  const saved = await recordFeedbackContact(requester, { enrollmentId: "401", semesterId: "101", phase: "middle", channel: "kakao", guardianRelationId: "31", contactedAt: "2026-08-24T01:30:00Z", note: " 카카오톡 안내 ", idempotencyKey: "contact-key" });
  const history = await getFeedbackContactHistory(requester, "201");

  expect(requests[0]).toMatchObject({ path: "/v1/feedback/enrollments/401/phases/MIDDLE/contacts?semesterId=101", options: { method: "POST", body: { channel: "KAKAO", guardianRelationId: 31, contactedAt: "2026-08-24T01:30:00Z", note: "카카오톡 안내", idempotencyKey: "contact-key" } } });
  expect(requests[1].path).toContain("/v1/feedback/contacts?studentId=201");
  expect(saved).toMatchObject({ id: "801", phase: "middle", channel: "kakao", channelLabel: "카카오톡", guardianName: "김보호", actor: { id: "2", name: "Young" } });
  expect(history.items).toHaveLength(1);
});

test("필터 없는 target은 세 phase 전부, phase 필터는 해당 slot 하나만 허용한다", () => {
  const target = { enrollmentId: 401, enrollmentStatus: "ENROLLED", student: { id: 201, name: "학생 A" }, semester: { id: 101, name: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" }, course: { id: 301, name: "Python C1" }, instructor: null };
  const page = (phases: unknown[]) => ({ items: [{ ...target, phases }], page: 0, size: 20, totalElements: 1, totalPages: 1 });
  const required = (phase: string) => ({ phase, feedbackId: null, version: null, status: "REQUIRED" });
  expect(() => parseFeedbackTargetPageDto(page([required("BEGINNING")]))).toThrow(expect.objectContaining({ expected: expect.stringMatching(/BEGINNING, MIDDLE and ENDING/) }));
  expect(() => parseFeedbackTargetPageDto(page([required("BEGINNING"), required("MIDDLE"), required("ENDING")]), "MIDDLE")).toThrow(expect.objectContaining({ expected: expect.stringMatching(/exactly MIDDLE/) }));
  expect(parseFeedbackTargetPageDto(page([required("MIDDLE")]), "MIDDLE").items[0].phases).toHaveLength(1);
});

test("피드백 목록은 학기·수강·phase와 서버 pagination을 보존한다", async () => {
  let path = "";
  const requester: FeedbackRequester = {
    async request<T>(requestedPath): Promise<ApiResponse<T>> {
      path = requestedPath;
      return response({ items: [feedback], page: 1, size: 20, totalElements: 21, totalPages: 2 } as T);
    },
  };

  const result = await getFeedbackPage(requester, {
    semesterId: "101",
    enrollmentId: "401",
    phase: "beginning",
    page: 1,
    size: 20,
  });

  expect(path).toContain("semesterId=101");
  expect(path).toContain("enrollmentId=401");
  expect(path).toContain("phase=BEGINNING");
  expect(result.pagination).toEqual({ page: 1, size: 20, totalElements: 21, totalPages: 2 });
  expect(result.items[0]).toMatchObject({
    id: "701",
    enrollmentId: "401",
    semester: { id: "101", name: "2026 가을학기" },
    course: { id: "301", code: "PY-C1", name: "Python C1" },
    author: { id: "2", name: "Young" },
    version: 3,
  });
});

test("피드백 draft는 복합 문자열 대신 stable target ID와 version을 전송한다", async () => {
  let requestPath = "";
  let requestOptions: Parameters<FeedbackRequester["request"]>[1];
  const requester: FeedbackRequester = {
    async request<T>(path, options): Promise<ApiResponse<T>> {
      requestPath = path;
      requestOptions = options;
      return response(feedback as T);
    },
  };

  const result = await saveFeedbackDraft(requester, {
    enrollmentId: "401",
    semesterId: "101",
    phase: "beginning",
    body: "  수업 참여가 안정적입니다.  ",
    version: 2,
  });

  expect(requestPath).toBe("/v1/feedback/enrollments/401/phases/BEGINNING/draft?semesterId=101");
  expect(requestOptions).toMatchObject({
    method: "PUT",
    body: { body: "수업 참여가 안정적입니다.", version: 2 },
  });
  expect(result.version).toBe(3);
});

test("피드백 UNKNOWN 전송은 성공 상태로 축약하지 않는다", async () => {
  let requestOptions: Parameters<FeedbackRequester["request"]>[1];
  const requester: FeedbackRequester = {
    async request<T>(_path, options): Promise<ApiResponse<T>> {
      requestOptions = options;
      return response({
        feedback,
        deliveryId: 901,
        deliveryStatus: "UNKNOWN",
        failureCode: "PROVIDER_TIMEOUT",
        failureReason: "응답을 확인하지 못했습니다.",
        attemptCount: 1,
        retryable: false,
      } as T, 202);
    },
  };

  const result = await sendFeedback(requester, { feedbackId: "701", version: 3, guardianRelationId: "31" });

  expect(requestOptions).toMatchObject({ method: "POST", body: { version: 3, guardianRelationId: 31 } });
  expect(result.delivery).toMatchObject({
    id: "901",
    status: "unknown",
    statusLabel: "전송 확인 필요",
    retryable: false,
  });
  expect(result.feedback.status).toBe("draft");
});

test("피드백 PENDING 전송은 202 응답의 진행 상태를 보존한다", async () => {
  const requester: FeedbackRequester = {
    async request<T>(): Promise<ApiResponse<T>> {
      return response({
        feedback,
        deliveryId: 902,
        deliveryStatus: "PENDING",
        failureCode: null,
        failureReason: null,
        attemptCount: 1,
        retryable: false,
      } as T, 202);
    },
  };

  const result = await sendFeedback(requester, { feedbackId: "701", version: 3 });

  expect(result.delivery).toMatchObject({
    id: "902",
    status: "pending",
    statusLabel: "전송 중",
    retryable: false,
  });
  expect(result.feedback.status).toBe("draft");
});

test("피드백 이력 target은 모든 enrollment 상태와 페이지를 합치고 중복을 제거한다", async () => {
  const paths: string[] = [];
  const target = (enrollmentId: number) => ({
    enrollmentId,
    enrollmentStatus: "ENROLLED",
    student: { id: enrollmentId + 100, name: `학생 ${enrollmentId}` },
    semester: { id: 101, name: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" },
    course: { id: 301, name: "Python C1" },
    instructor: null,
    phases: ["BEGINNING", "MIDDLE", "ENDING"].map((phase) => ({ phase, feedbackId: null, version: null, status: "REQUIRED" })),
  });
  const requester: FeedbackRequester = {
    async request<T>(path): Promise<ApiResponse<T>> {
      paths.push(path);
      const url = new URL(path, "http://local");
      const status = url.searchParams.get("enrollmentStatus");
      const page = Number(url.searchParams.get("page"));
      const items = status === "ACTIVE"
        ? [target(page === 0 ? 401 : 402)]
        : status === "COMPLETED"
          ? [target(401)]
          : [target(403)];
      return response({ items, page, size: 100, totalElements: status === "ACTIVE" ? 2 : 1, totalPages: status === "ACTIVE" ? 2 : 1 } as T);
    },
  };

  const result = await getAllFeedbackTargets(requester);

  expect(result.map((item) => item.enrollmentId)).toEqual(["401", "402", "403"]);
  expect(paths).toHaveLength(4);
  expect(paths).toEqual(expect.arrayContaining([
    expect.stringContaining("enrollmentStatus=ACTIVE&page=1&size=100"),
    expect.stringContaining("enrollmentStatus=COMPLETED&page=0&size=100"),
    expect.stringContaining("enrollmentStatus=WITHDRAWN&page=0&size=100"),
  ]));
});

test("전송 상태 key는 stable feedback ID와 해당 revision version을 함께 보존한다", () => {
  expect(feedbackDeliveryKey("701", 3)).toBe("701:3");
  expect(feedbackDeliveryKey("701", 3)).not.toBe(feedbackDeliveryKey("701", 4));
});

test("제외 단계는 본문 유무와 관계없이 조회되며 불완전한 ID/version 쌍은 거절한다", () => {
  const target = { enrollmentId: 401, enrollmentStatus: "ENROLLED", student: { id: 201, name: "학생" }, semester: { id: 101, name: "학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" }, course: { id: 301, name: "Python C1" }, instructor: null, phases: [{ phase: "BEGINNING", feedbackId: null, version: null, status: "SKIPPED" }] };
  const page = { items: [target], page: 0, size: 20, totalElements: 1, totalPages: 1 };
  expect(parseFeedbackTargetPageDto(page, "BEGINNING").items[0].phases[0].status).toBe("SKIPPED");
  const withDraft = { ...page, items: [{ ...target, phases: [{ phase: "BEGINNING", feedbackId: 1, version: 3, status: "SKIPPED" }] }] };
  expect(parseFeedbackTargetPageDto(withDraft, "BEGINNING").items[0].phases[0]).toMatchObject({ status: "SKIPPED", feedbackId: 1, version: 3 });
  expect(() => parseFeedbackTargetPageDto({ ...page, items: [{ ...target, phases: [{ phase: "BEGINNING", feedbackId: 1, version: null, status: "SKIPPED" }] }] }, "BEGINNING")).toThrow();
});

test("상태 계약은 알 수 없는 검토 상태와 빠진 버전을 허용하지 않는다", async () => {
  const { parseFeedbackWorkflow } = await import("../../src/entities/feedback/api/feedback-workflow");
  const workflow = { version: 7, skipReason: null, skippedBy: null, skippedAt: null, reviewStatus: "NOT_REVIEWED", reviewedBy: null, reviewedAt: null, reviewedVersion: null, feedbackVersion: 3 };
  expect(parseFeedbackWorkflow(workflow)).toEqual(workflow);
  expect(() => parseFeedbackWorkflow({ ...workflow, reviewStatus: "UNKNOWN" })).toThrow();
  expect(() => parseFeedbackWorkflow({ ...workflow, feedbackVersion: undefined })).toThrow();
});
