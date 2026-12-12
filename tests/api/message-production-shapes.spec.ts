import { expect, test } from "@playwright/test";
import { getRecentMessageCampaigns, getMessageTemplates, getTemplateBindingEvents, type MessageRequester } from "../../src/entities/messages/api/message-repository";
import { parseAttendanceNotifications } from "../../src/entities/messages/api/notification-repository";
import { parseMessageCampaign } from "../../src/entities/messages/api/message-dto";
import { studentGuardianLabel } from "../../src/entities/guardian/guardian-display";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { WireContractError } from "../../src/shared/api/wire-contract";
import { deletedStudentCampaign, feedbackCampaign, futureEnumCampaign, productionAttendanceSettings, productionBindingEvents, productionCampaignPage, productionTemplates, unreadableCampaign } from "../e2e/support/messages-production-shapes";

const respond = (data: unknown): MessageRequester => ({ async request<T>(): Promise<ApiResponse<T>> { return { data: data as T, status: 200, requestId: "mock", headers: new Headers() }; } });

test("학기 피드백 발송 건의 null 학생 이름·보호자 관계도 목록 전체를 거부하지 않는다 (#13)", async () => {
  const page = await getRecentMessageCampaigns(respond(productionCampaignPage));
  expect(page.items.map(item => item.id)).toEqual(["852", "853", "854"]);
  expect(page.unreadable).toBe(1);
  const [feedback, deleted, future] = page.items;
  expect(feedback.recipients[0]).toMatchObject({ studentId: "4", studentName: null, guardianRelationId: null, guardianRelationship: null, guardianId: "41" });
  expect(deleted.recipients[0]).toMatchObject({ studentId: null, guardianId: null, guardianRelationId: null, status: "FAILED" });
  expect(future).toMatchObject({ status: "UNRECOGNIZED", targetType: "UNRECOGNIZED", recipients: [{ status: "UNRECOGNIZED", channel: undefined }] });
  expect(studentGuardianLabel(feedback.recipients[0].studentName, { name: null, relationship: null })).toBe("학생 정보 없음 보호자");
});

test("단건 캠페인 조회에서는 필수 값 누락을 그대로 계약 오류로 알린다", () => {
  expect(() => parseMessageCampaign(unreadableCampaign)).toThrow(WireContractError);
  expect(parseMessageCampaign(feedbackCampaign).recipients).toHaveLength(1);
  expect(parseMessageCampaign(deletedStudentCampaign).recipients[0].retryable).toBe(true);
  expect(parseMessageCampaign(futureEnumCampaign).recipients[0].status).toBe("UNRECOGNIZED");
});

test("모르는 템플릿 채널·심사 상태·정책·변수 연결은 안전한 값으로 대체한다", async () => {
  const [reviewing, future] = await getMessageTemplates(respond(productionTemplates));
  // Unknown review state is "확인 필요"; unknown policy never enables alimtalk; unknown purpose stays out of automatic notices.
  expect(reviewing).toMatchObject({ channel: "ALIMTALK", defaultChannelPolicy: "SMS_ONLY", purpose: "ADVERTISING", variableBindings: { 학생이름: "STUDENT_NAME" }, providerBinding: { status: "UNKNOWN" } });
  expect(reviewing.variableBindings).not.toHaveProperty("반이름");
  expect(future).toMatchObject({ channel: "UNRECOGNIZED", defaultChannelPolicy: "SMS_ONLY", fallbackContent: null, variables: undefined, providerBinding: null });
  await expect(getTemplateBindingEvents(respond(productionBindingEvents), "1252")).resolves.toMatchObject([{ status: "UNKNOWN" }]);
});

test("출석 알림의 모르는 연결 상태는 알 수 없음으로 남기고 종류는 그대로 검사한다", () => {
  expect(parseAttendanceNotifications(productionAttendanceSettings).templates.map(item => item.state)).toEqual(["NOT_CONNECTED", "UNRECOGNIZED", "NOT_CONNECTED", "NOT_CONNECTED"]);
  const unknownKind = { ...productionAttendanceSettings, templates: [{ kind: "PICKUP", templateId: null, supported: true, state: "READY" }] };
  expect(() => parseAttendanceNotifications(unknownKind)).toThrow(WireContractError);
});
