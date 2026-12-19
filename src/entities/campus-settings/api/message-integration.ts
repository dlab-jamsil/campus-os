import type { CampusSettingsRequester } from "./campus-settings-repository";

type Template = { id: number; name: string; content: string; revision: string };
export type IntegrationState = {
  smsLive: boolean; alimtalkLive: boolean; smsTest: boolean; alimtalkTest: boolean;
  sender?: string | null; smsContent: string; templates: Template[];
};
export type TestChannel = "SMS" | "ALIMTALK";
const path = "/v1/messages/integration";

export function createMessageIntegration(requester: CampusSettingsRequester) {
  return {
    requester,
    async load(signal: AbortSignal) {
      const { data } = await requester.request<IntegrationState>(path, { signal });
      if (!data || ![data.smsLive, data.alimtalkLive, data.smsTest, data.alimtalkTest].every(flag => typeof flag === "boolean")
        || typeof data.smsContent !== "string" || (data.sender != null && !/^\*{3}-\d{4}$/.test(data.sender))
        || !Array.isArray(data.templates) || !data.templates.every(t => t && Number.isSafeInteger(t.id)
          && typeof t.name === "string" && typeof t.content === "string" && typeof t.revision === "string")) {
        throw new Error("연동 정보를 확인할 수 없습니다.");
      }
      return data;
    },
    async send(channel: TestChannel, phone: string, template: Template | undefined, signal: AbortSignal) {
      const { data } = await requester.request<{ status: string }>(path + "/tests", {
        method: "POST", signal, timeoutMs: 35000, body: { channel, phone, requestId: crypto.randomUUID(),
          ...(channel === "ALIMTALK" && template ? { templateId: template.id, revision: template.revision } : {}) },
      });
      return data.status;
    },
  };
}
export type MessageIntegration = ReturnType<typeof createMessageIntegration>;
