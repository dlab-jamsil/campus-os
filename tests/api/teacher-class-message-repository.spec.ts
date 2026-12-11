import { expect, test } from "@playwright/test";
import { getClassMessage, getClassMessageRecipients, recoverClassMessage, retryClassMessage, sendClassMessage } from "../../src/entities/messages/api/teacher-class-message-repository";
import type { MessageRequester } from "../../src/entities/messages/api/message-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { classCampaign, classDelivery } from "../e2e/support/teacher-message-mock";

const input = { sessionId: "46009", idempotencyKey: "request-key", content: "출결 안내", recipients: [{ studentId: "5", guardianRelationId: "701" }] };
test("BE391 담당 회차의 다중 보호자·수신 불가·발송·ID 조회·키 조회·재시도 경로를 보존한다", async () => {
  const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
  const requester: MessageRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    calls.push({ path, method: options?.method, body: options?.body });
    return { data: (path.endsWith("recipients") ? [{ studentId: 5, guardianRelationId: 701, relationship: "MOTHER", receivable: true }, { studentId: 5, guardianRelationId: 702, relationship: "FATHER", receivable: false }] : path.endsWith("retry") ? classDelivery : classCampaign) as T, status: 200, requestId: "class-message", headers: new Headers() };
  } };
  await expect(getClassMessageRecipients(requester, "46009")).resolves.toEqual([{ studentId: "5", guardianRelationId: "701", relationship: "MOTHER", receivable: true }, { studentId: "5", guardianRelationId: "702", relationship: "FATHER", receivable: false }]);
  await sendClassMessage(requester, input); await getClassMessage(requester, { sessionId: "46009", campaignId: "801" });
  await recoverClassMessage(requester, { sessionId: "46009", key: "request/key" }); await retryClassMessage(requester, { sessionId: "46009", campaignId: "801", deliveryId: "901" });
  expect(calls.map(row => row.path)).toEqual(["recipients", "messages", "messages/801", "messages/by-idempotency-key/request%2Fkey", "messages/801/deliveries/901/retry"].map(path => `/v1/teacher-class-actions/sessions/46009/${path}`));
  expect(calls[1]).toMatchObject({ method: "POST", body: { idempotencyKey: "request-key", content: "출결 안내", recipients: [{ studentId: 5, guardianRelationId: 701 }] } });
  expect(calls[4].method).toBe("POST"); expect(JSON.stringify(calls)).not.toContain("phone");
});
test("범위·본문·대상·요청 키가 잘못되면 전역 API로 우회하거나 요청하지 않는다", async () => {
  let calls = 0;
  const requester: MessageRequester = { async request() { calls++; throw new Error("must not request"); } };
  for (const value of [{ ...input, sessionId: "../1" }, { ...input, content: " " }, { ...input, content: "가".repeat(2001) }, { ...input, recipients: [] }, { ...input, recipients: Array(101).fill(input.recipients[0]) }, { ...input, idempotencyKey: "x".repeat(101) }]) await expect(sendClassMessage(requester, value)).rejects.toThrow();
  expect(calls).toBe(0);
});
for (const status of [403, 404, 409]) test(`담당 문자 ${status}는 성공이나 빈 목록으로 바꾸지 않는다`, async () => {
  const cause = new Error(String(status)); const requester: MessageRequester = { async request() { throw cause; } };
  await expect(getClassMessageRecipients(requester, "46009")).rejects.toBe(cause);
  await expect(recoverClassMessage(requester, { sessionId: "46009", key: "key" })).rejects.toBe(cause);
});
