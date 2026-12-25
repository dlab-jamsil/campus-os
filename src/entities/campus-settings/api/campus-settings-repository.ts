import type { AiSettings } from "../ai";
import { toAiSettingsBody } from "./ai";
import type { ApiClient } from "../../../shared/api/api-client";
import type { CampusNotificationPolicy, CampusSettingAudit, CampusSettings } from "../models";
import { parseCampusSettingAuditsDto, parseCampusSettingDto } from "./campus-settings-dto";
import {
  mapCampusSettingAudit,
  mapCampusSettings,
  toCampusNotificationPolicyDto,
} from "./campus-settings-mapper";

export type CampusSettingsRequester = Pick<ApiClient, "request">;

export type UpdateCampusSettingsInput = {
  name: string;
  timezone: string;
  temporaryPasswordPrefix?: string;
  temporaryPasswordDigitCount?: number;
  defaultSemesterWeeks: number | null;
  smsSenderNumber?: string | null;
  absenceNotification: CampusNotificationPolicy;
  makeupNotification: CampusNotificationPolicy;
  feedbackNotification: CampusNotificationPolicy;
  aiAssist?: AiSettings;
  version: number;
};

export const getCampusSettings = async (
  requester: CampusSettingsRequester,
  signal?: AbortSignal,
): Promise<CampusSettings> => {
  const response = await requester.request("/v1/campus/settings", { signal });
  return mapCampusSettings(parseCampusSettingDto(response.data));
};

export const getCampusSettingAudits = async (
  requester: CampusSettingsRequester,
  limit = 20,
  signal?: AbortSignal,
): Promise<CampusSettingAudit[]> => {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("감사 이력 조회 개수는 1 이상 100 이하여야 합니다.");
  }
  const response = await requester.request(`/v1/campus/settings/audits?limit=${limit}`, { signal });
  return parseCampusSettingAuditsDto(response.data).map(mapCampusSettingAudit);
};

export const updateCampusSettings = async (
  requester: CampusSettingsRequester,
  input: UpdateCampusSettingsInput,
  signal?: AbortSignal,
): Promise<CampusSettings> => {
  const body: Record<string, unknown> = {
      name: input.name.trim(),
      timezone: input.timezone.trim(),
      temporaryPasswordPrefix: input.temporaryPasswordPrefix,
      temporaryPasswordDigitCount: input.temporaryPasswordDigitCount,
      defaultSemesterWeeks: input.defaultSemesterWeeks,
      absenceNotification: toCampusNotificationPolicyDto(input.absenceNotification),
      makeupNotification: toCampusNotificationPolicyDto(input.makeupNotification),
      feedbackNotification: toCampusNotificationPolicyDto(input.feedbackNotification),
      ...(input.aiAssist && { aiAssist: toAiSettingsBody(input.aiAssist) }),
      version: input.version,
  };
  if (input.smsSenderNumber !== undefined) {
    body.smsSenderNumber = input.smsSenderNumber === null
      ? null
      : input.smsSenderNumber.trim();
  }
  const response = await requester.request("/v1/campus/settings", {
    method: "PATCH",
    body,
    ...(signal ? { signal } : {}),
  });
  return mapCampusSettings(parseCampusSettingDto(response.data));
};
