import { expect, test } from "@playwright/test";
import { archiveMessageTemplate, cancelMessageCampaign, deleteMessageTemplate, restoreMessageTemplate, updateSmsConsent, changeTemplateBinding, importAlimtalkTemplate, getTemplateBindingEvents, reconcileMessageDelivery, createMessageTemplate, getMessageCampaignPages, getMessageCampaigns, getRecentMessageCampaigns, getMessageTemplates, retryMessageDelivery, sendMessageCampaign, updateMessageTemplate, type MessageRequester } from "../../src/entities/messages/api/message-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { ApiError } from "../../src/shared/api/api-error";

const delivery = { id: 901, studentId: 301, studentName: "김학생", guardianRelationId: 701, guardianId: 601, guardianName: "김보호", guardianRelationship: "MOTHER", maskedPhone: "010-****-1234", content: "휴강 안내입니다.", status: "FAILED", failureReason: "공급자 거절", attemptCount: 1, retryable: true, sentAt: null, version: 2 };
const campaign = { id: 801, idempotencyKey: "holiday-2026-09", title: "휴강 안내", targetType: "STUDENT", templateName: null, content: "휴강 안내입니다.", status: "PARTIALLY_FAILED", recipientCount: 1, sentCount: 0, sentAt: null, scheduledAt: null, createdAt: "2026-08-25T08:00:00Z", version: 3, recipients: [delivery] };
const template = { id: 1201, code: "HOLIDAY", name: "휴강 안내", content: "{{student}} 학생 휴강 안내입니다.", channel: "TEXT", providerBinding: null, active: true, version: 4 };

test("캠페인과 수신자 결과는 stable ID, 마스킹 번호와 재시도 상태를 보존한다", async () => {
  const requester: MessageRequester = { async request<T>(path): Promise<ApiResponse<T>> { expect(path).toBe("/v1/messages?page=0&size=20"); return { data: { content: [campaign], page: 0, size: 20, totalElements: 1, totalPages: 1 } as T, status: 200, requestId: "messages", headers: new Headers() }; } };
  await expect(getMessageCampaigns(requester)).resolves.toMatchObject({ items: [{ id: "801", idempotencyKey: "holiday-2026-09", recipients: [{ id: "901", maskedPhone: "010-****-1234", retryable: true, version: 2 }] }] });
});

test("수신자 보호자 이름과 관계는 null을 허용한다", async () => {
  const unnamed = { ...campaign, recipients: [{ ...delivery, guardianName: null, guardianRelationship: null }, { ...delivery, id: 902, guardianName: "" }] };
  const requester: MessageRequester = { async request<T>(): Promise<ApiResponse<T>> { return { data: { content: [unnamed], page: 0, size: 20, totalElements: 1, totalPages: 1 } as T, status: 200, requestId: "messages", headers: new Headers() }; } };
  await expect(getMessageCampaigns(requester)).resolves.toMatchObject({ items: [{ recipients: [{ guardianName: null, guardianRelationship: null }, { guardianName: "" }] }] });
});

test("캠페인 목록은 최근 페이지만 먼저 읽고 요청한 페이지부터 이어 읽는다", async () => {
  const paths: string[] = [];
  const requester: MessageRequester = { async request<T>(path): Promise<ApiResponse<T>> { paths.push(path); const page = Number(new URL(`https://local${path}`).searchParams.get("page")); return { data: { content: [{ ...campaign, id: 801 + page, idempotencyKey: `page-${page}` }], page, size: 20, totalElements: 4, totalPages: 4 } as T, status: 200, requestId: `page-${page}`, headers: new Headers() }; } };
  await expect(getRecentMessageCampaigns(requester)).resolves.toMatchObject({ items: [{ id: "801" }], page: 0, totalElements: 4, totalPages: 4 });
  expect(paths).toEqual(["/v1/messages?page=0&size=20"]);
  paths.length = 0;
  await expect(getMessageCampaignPages(requester, 1, 2)).resolves.toMatchObject({ items: [{ id: "802" }, { id: "803" }], page: 2, totalPages: 4 });
  expect(paths).toEqual(["/v1/messages?page=1&size=20", "/v1/messages?page=2&size=20"]);
  paths.length = 0;
  await expect(getMessageCampaignPages(requester, 3, 5)).resolves.toMatchObject({ items: [{ id: "804" }], page: 3 });
  expect(paths).toEqual(["/v1/messages?page=3&size=20"]);
});

test("대상 조건 발송은 전화번호와 campusId 없이 idempotency key와 stable ID만 전송한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: MessageRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, method: options?.method, body: options?.body }); return { data: campaign as T, status: 202, requestId: "send", headers: new Headers() }; } };
  await sendMessageCampaign(requester, { idempotencyKey: "holiday-2026-09", title: "휴강 안내", targetType: "STUDENT", templateId: null, content: "휴강 안내입니다.", scheduledAt: null, classId: null, classSessionId: null, recipients: [{ studentId: "301", guardianRelationId: "701" }] });
  expect(requests).toEqual([{ path: "/v1/messages/bulk", method: "POST", body: { idempotencyKey: "holiday-2026-09", title: "휴강 안내", targetType: "STUDENT", templateId: null, content: "휴강 안내입니다.", variables: {}, scheduledAt: null, classId: null, classSessionId: null, recipients: [{ studentId: 301, guardianRelationId: 701 }] } }]);
  expect(JSON.stringify(requests)).not.toContain("phone"); expect(JSON.stringify(requests)).not.toContain("campusId");
});

test("수업·결석자·캠퍼스 전체 대상은 서버가 해석할 조건 ID만 보낸다", async () => {
  const bodies: Record<string, unknown>[] = [];
  const requester: MessageRequester = { async request<T>(_path, options): Promise<ApiResponse<T>> { bodies.push(options?.body as Record<string, unknown>); return { data: campaign as T, status: 202, requestId: "targets", headers: new Headers() }; } };
  const base = { title: "안내", templateId: null, content: "안내 내용", scheduledAt: null, recipients: [] } as const;
  await sendMessageCampaign(requester, { ...base, idempotencyKey: "class-1", targetType: "CLASS", classId: "71", classSessionId: null });
  await sendMessageCampaign(requester, { ...base, idempotencyKey: "absent-1", targetType: "ABSENT_STUDENTS", classId: null, classSessionId: "46009" });
  await sendMessageCampaign(requester, { ...base, idempotencyKey: "all-1", targetType: "ALL", classId: null, classSessionId: null });
  expect(bodies).toEqual([
    expect.objectContaining({ targetType: "CLASS", classId: 71, classSessionId: null, recipients: [] }),
    expect.objectContaining({ targetType: "ABSENT_STUDENTS", classId: null, classSessionId: 46009, recipients: [] }),
    expect.objectContaining({ targetType: "ALL", classId: null, classSessionId: null, recipients: [] }),
  ]);
});

test("템플릿 version 수정과 실패 delivery 재시도 계약을 사용한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: MessageRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    const data = path.includes("deliveries") ? delivery : path.endsWith("templates") && !options?.method ? [template] : template;
    return { data: data as T, status: 200, requestId: "template", headers: new Headers() };
  } };
  await getMessageTemplates(requester); await createMessageTemplate(requester, { name: "휴강 안내", content: "안내", channel: "TEXT" }); await updateMessageTemplate(requester, { id: "1201", name: "휴강 공지", content: "새 안내", channel: "TEXT", active: true, version: 4 }); await retryMessageDelivery(requester, "901");
  expect(requests).toEqual([
    { path: "/v1/messages/templates", method: undefined, body: undefined },
    { path: "/v1/messages/templates", method: "POST", body: { name: "휴강 안내", content: "안내", channel: "TEXT" } },
    { path: "/v1/messages/templates/1201", method: "PUT", body: { name: "휴강 공지", content: "새 안내", channel: "TEXT", active: true, version: 4 } },
    { path: "/v1/messages/deliveries/901/retry", method: "POST", body: undefined },
  ]);
});


test("알림톡 binding version·가져오기·확인 기록과 대체 연결을 보존한다", async () => {
  const requests: { path: string; body: unknown }[] = [];
  const alimtalk = { ...template, channel: "ALIMTALK", fallbackContent: "대체 안내", defaultChannelPolicy: "ALIMTALK_FIRST", purpose: "INFORMATIONAL", variables: ["학생이름"], alimtalkSendable: true };
  const requester: MessageRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, body: options?.body });
    const data = path.endsWith("events") ? [] : path.includes("deliveries") ? { ...delivery, channel: "SMS", fallbackOfDeliveryId: 900, fallbackDeliveryId: null, providerReferenceKey: "reference", providerResendAllowed: false } : alimtalk;
    return { data: data as T, status: 200, requestId: "alimtalk", headers: new Headers() };
  } };
  await expect(importAlimtalkTemplate(requester, { name: "안내", content: "원문", fallbackContent: "대체 안내", providerTemplateId: "MOCK-CODE", defaultChannelPolicy: "ALIMTALK_FIRST" })).resolves.toMatchObject({ fallbackContent: "대체 안내", alimtalkSendable: true, variables: ["학생이름"] });
  await changeTemplateBinding(requester, { id: "1201", action: "review-request", version: 3 });
  await changeTemplateBinding(requester, { id: "1201", action: "status", status: "APPROVED", providerTemplateId: "MOCK-CODE", version: 4 });
  await changeTemplateBinding(requester, { id: "1201", action: "revisions", version: 5 });
  await getTemplateBindingEvents(requester, "1201");
  await expect(reconcileMessageDelivery(requester, { campaignId: "801", deliveryId: "901", result: "FAILED", note: "  사용내역 확인  ", providerMessageKey: "" })).resolves.toMatchObject({ channel: "SMS", fallbackOfDeliveryId: "900", providerReferenceKey: "reference" });
  expect(requests.slice(1)).toEqual([
    { path: "/v1/messages/templates/1201/provider-binding/review-request", body: { version: 3 } },
    { path: "/v1/messages/templates/1201/provider-binding/status", body: { status: "APPROVED", providerTemplateId: "MOCK-CODE", version: 4 } },
    { path: "/v1/messages/templates/1201/provider-binding/revisions", body: { version: 5 } },
    { path: "/v1/messages/templates/1201/provider-binding/events", body: undefined },
    { path: "/v1/messages/deliveries/901/reconciliation", body: { result: "FAILED", note: "사용내역 확인" } },
  ]);
});

type Call = { path: string; method?: string; body?: unknown };
const recording = (respond: (call: Call) => unknown) => {
  const calls: Call[] = [];
  const requester: MessageRequester = { async request<T>(path: string, options?: { method?: string; body?: unknown }): Promise<ApiResponse<T>> { const call = { path, method: options?.method, body: options?.body }; calls.push(call); return { data: respond(call) as T, status: 200, requestId: "test", headers: new Headers() }; } };
  return { calls, requester };
};
const conflict = (code: string) => new ApiError({ kind: "http", status: 409, message: "server text", details: { code, message: "server text" } });

test("예약 취소는 캠페인 ID만 보내고 CANCELED 캠페인과 수신자, 취소 시각을 읽는다", async () => {
  const canceled = { ...campaign, status: "CANCELED", canceledAt: "2026-12-12T02:00:00Z", canceledByAccountId: 7, recipients: [{ ...delivery, status: "CANCELED", retryable: false }] };
  const { calls, requester } = recording(() => canceled);
  await expect(cancelMessageCampaign(requester, "801")).resolves.toMatchObject({ status: "CANCELED", canceledAt: "2026-12-12T02:00:00Z", recipients: [{ status: "CANCELED" }] });
  expect(calls).toEqual([{ path: "/v1/messages/801/cancel", method: "POST", body: undefined }]);
  const legacy = recording(() => ({ ...campaign, status: "LATER_STATUS" }));
  await expect(cancelMessageCampaign(legacy.requester, "801")).resolves.toMatchObject({ status: "UNRECOGNIZED", canceledAt: null });
});

test("예약 취소 409는 코드별 문장으로 바꾸고 서버 문구를 보여 주지 않는다", async () => {
  const cases: [string, string][] = [
    ["MESSAGE_CANCEL_NOT_SCHEDULED", "예약 발송이 아니거나 이미 발송이 시작되어 취소할 수 없습니다."],
    ["MESSAGE_CANCEL_SCHEDULE_PASSED", "예약 시각이 지나 곧 발송됩니다."],
    ["MESSAGE_CANCEL_DISPATCH_STARTED", "일부 수신자에게 발송이 시작되어 아무것도 취소하지 않았습니다."],
    ["SOMETHING_NEW", "예약을 취소할 수 없는 상태입니다."],
  ];
  for (const [code, message] of cases) {
    const requester: MessageRequester = { async request() { throw conflict(code); } };
    await expect(cancelMessageCampaign(requester, "801")).rejects.toThrow(message);
  }
  const forbidden: MessageRequester = { async request() { throw new ApiError({ kind: "forbidden", status: 403, message: "권한이 없습니다." }); } };
  await expect(cancelMessageCampaign(forbidden, "801")).rejects.toThrow("권한이 없습니다.");
});

test("템플릿은 보관 포함 조회, 보관, 다시 사용, 삭제 경로를 나누고 발송 기록이 있으면 보관을 안내한다", async () => {
  const { calls, requester } = recording(call => call.path.endsWith("/restore?version=2") ? { ...template, version: 5 } : call.method ? undefined : [template, { ...template, id: 1202, active: false }]);
  await expect(getMessageTemplates(requester, undefined, true)).resolves.toMatchObject([{ active: true }, { id: "1202", active: false }]);
  await archiveMessageTemplate(requester, "1201", 4);
  await expect(restoreMessageTemplate(requester, "1201", 2)).resolves.toMatchObject({ active: true, version: 5 });
  await deleteMessageTemplate(requester, "1202");
  expect(calls.map(({ path, method }) => `${method ?? "GET"} ${path}`)).toEqual(["GET /v1/messages/templates?includeInactive=true", "DELETE /v1/messages/templates/1201?version=4", "POST /v1/messages/templates/1201/restore?version=2", "DELETE /v1/messages/templates/1202/permanent"]);
  const blocked: MessageRequester = { async request() { throw conflict("DELETE_HISTORY_EXISTS"); } };
  const error = await deleteMessageTemplate(blocked, "1202").catch((cause: unknown) => cause);
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).message).toBe("발송 기록이 있어 삭제할 수 없습니다. 보관해 두면 목록과 새 발송에서 숨겨집니다.");
  expect((error as ApiError).details).toBeUndefined();
});

test("수신 동의 변경은 보호자 관계 ID와 상태만 보내고 모르는 응답 상태는 null로 읽는다", async () => {
  const { calls, requester } = recording(call => ({ guardianRelationId: 31, status: (call.body as { status: string }).status, changedAt: "2026-12-12T02:00:00Z" }));
  await expect(updateSmsConsent(requester, { guardianRelationId: "31", status: "OPTED_OUT", reason: " 보호자 요청 " })).resolves.toEqual({ guardianRelationId: "31", status: "OPTED_OUT" });
  expect(calls[0]).toEqual({ path: "/v1/messages/consents/31", method: "PUT", body: { status: "OPTED_OUT", reason: "보호자 요청" } });
  await updateSmsConsent(requester, { guardianRelationId: "31", status: "UNKNOWN" });
  expect(calls[1].body).toEqual({ status: "UNKNOWN" });
  const odd = recording(() => ({ guardianRelationId: 31, status: "LATER", changedAt: "2026-12-12T02:00:00Z" }));
  await expect(updateSmsConsent(odd.requester, { guardianRelationId: "31", status: "OPTED_IN" })).resolves.toEqual({ guardianRelationId: "31", status: null });
  await expect(updateSmsConsent(requester, { guardianRelationId: "abc", status: "OPTED_IN" })).rejects.toThrow("보호자 관계 식별자가 올바르지 않습니다.");
});
