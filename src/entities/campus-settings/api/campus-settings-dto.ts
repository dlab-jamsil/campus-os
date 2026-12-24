import type { AiSettings } from "../ai";
import { parseAiSettings } from "./ai";
import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asIsoInstant,
  asNonNegativeInteger,
  asNullableString,
  asRecord,
  asString,
  WireContractError,
} from "../../../shared/api/wire-contract";

export const campusNotificationTimings = [
  "IMMEDIATE",
  "AFTER_CLASS",
  "ONE_DAY_BEFORE",
  "MANUAL",
  "DISABLED",
] as const;

export type CampusNotificationTimingDto = typeof campusNotificationTimings[number];

export type CampusNotificationPolicyDto = {
  enabled: boolean;
  timing: CampusNotificationTimingDto;
};

export type CampusSettingAuditDto = {
  id: number;
  actorAccountId: number;
  actorName: string;
  fromVersion: number;
  toVersion: number;
  changedFields: string[];
  changedAt: string;
};

export type CampusSettingDto = {
  settingId: number;
  name: string;
  timezone: string;
  temporaryPasswordPrefix: string;
  temporaryPasswordDigitCount: number;
  semesterDefaults: {
    defaultWeeks: number | null;
    configured: boolean;
    suggestedDefaultWeeks: number;
  };
  sms: {
    senderNumberMasked: string | null;
    senderConfigured: boolean;
    providerConfigured: boolean;
    ready: boolean;
  };
  notifications: {
    absence: CampusNotificationPolicyDto;
    makeup: CampusNotificationPolicyDto;
    feedback: CampusNotificationPolicyDto;
  };
  aiAssist?: AiSettings;
  version: number;
  lastChange: CampusSettingAuditDto | null;
};

const asNullableInteger = (value: unknown, path: string) => {
  if (value === null) return null;
  const parsed = asNonNegativeInteger(value, path);
  if (parsed < 1 || parsed > 52) throw new WireContractError(path, "integer between 1 and 52");
  return parsed;
};

const parseNotificationPolicy = (
  value: unknown,
  path: string,
  allowedTimings: readonly CampusNotificationTimingDto[],
): CampusNotificationPolicyDto => {
  const record = asRecord(value, path);
  const enabled = asBoolean(record.enabled, `${path}.enabled`);
  const timing = asEnum(record.timing, campusNotificationTimings, `${path}.timing`);
  if (enabled === (timing === "DISABLED")) {
    throw new WireContractError(path, "enabled policy or disabled timing pair");
  }
  if (enabled && !allowedTimings.includes(timing)) {
    throw new WireContractError(`${path}.timing`, allowedTimings.join(" | "));
  }
  return { enabled, timing };
};

export const parseCampusSettingAuditDto = (value: unknown, path = "response"): CampusSettingAuditDto => {
  const record = asRecord(value, path);
  return {
    id: asId(record.id, `${path}.id`),
    actorAccountId: asId(record.actorAccountId, `${path}.actorAccountId`),
    actorName: asString(record.actorName, `${path}.actorName`),
    fromVersion: asNonNegativeInteger(record.fromVersion, `${path}.fromVersion`),
    toVersion: asNonNegativeInteger(record.toVersion, `${path}.toVersion`),
    changedFields: asArray(record.changedFields, `${path}.changedFields`).map((field, index) =>
      asString(field, `${path}.changedFields[${index}]`)),
    changedAt: asIsoInstant(record.changedAt, `${path}.changedAt`),
  };
};

export const parseCampusSettingDto = (value: unknown): CampusSettingDto => {
  const record = asRecord(value);
  const semester = asRecord(record.semesterDefaults, "response.semesterDefaults");
  const sms = asRecord(record.sms, "response.sms");
  const notifications = asRecord(record.notifications, "response.notifications");
  const defaultWeeks = asNullableInteger(semester.defaultWeeks, "response.semesterDefaults.defaultWeeks");
  const configured = asBoolean(semester.configured, "response.semesterDefaults.configured");
  if (configured !== (defaultWeeks !== null)) {
    throw new WireContractError("response.semesterDefaults", "configured state matching defaultWeeks");
  }
  const suggestedDefaultWeeks = asNonNegativeInteger(
    semester.suggestedDefaultWeeks,
    "response.semesterDefaults.suggestedDefaultWeeks",
  );
  if (suggestedDefaultWeeks < 1 || suggestedDefaultWeeks > 52) {
    throw new WireContractError("response.semesterDefaults.suggestedDefaultWeeks", "integer between 1 and 52");
  }
  const senderConfigured = asBoolean(sms.senderConfigured, "response.sms.senderConfigured");
  const providerConfigured = asBoolean(sms.providerConfigured, "response.sms.providerConfigured");
  const ready = asBoolean(sms.ready, "response.sms.ready");
  if (ready !== (senderConfigured && providerConfigured)) {
    throw new WireContractError("response.sms.ready", "sender and provider readiness");
  }
  const senderNumberMasked = asNullableString(sms.senderNumberMasked, "response.sms.senderNumberMasked");
  if (senderConfigured && (!senderNumberMasked || !senderNumberMasked.includes("*"))) {
    throw new WireContractError("response.sms.senderNumberMasked", "masked configured sender number");
  }
  if (!senderConfigured && senderNumberMasked !== null) {
    throw new WireContractError("response.sms.senderNumberMasked", "null when sender is not configured");
  }
  const lastChange = record.lastChange === null
    ? null
    : parseCampusSettingAuditDto(record.lastChange, "response.lastChange");

  return {
    settingId: asId(record.settingId, "response.settingId"),
    name: asString(record.name, "response.name"),
    timezone: asString(record.timezone, "response.timezone"),
    temporaryPasswordPrefix: asString(record.temporaryPasswordPrefix ?? "", "response.temporaryPasswordPrefix"),
    temporaryPasswordDigitCount: asNonNegativeInteger(record.temporaryPasswordDigitCount ?? 6, "response.temporaryPasswordDigitCount"),
    semesterDefaults: { defaultWeeks, configured, suggestedDefaultWeeks },
    sms: {
      senderNumberMasked,
      senderConfigured,
      providerConfigured,
      ready,
    },
    notifications: {
      absence: parseNotificationPolicy(notifications.absence, "response.notifications.absence", ["IMMEDIATE", "AFTER_CLASS"]),
      makeup: parseNotificationPolicy(notifications.makeup, "response.notifications.makeup", ["IMMEDIATE", "ONE_DAY_BEFORE"]),
      feedback: parseNotificationPolicy(notifications.feedback, "response.notifications.feedback", ["IMMEDIATE", "MANUAL"]),
    },
    aiAssist: record.aiAssist === undefined ? undefined : parseAiSettings(record.aiAssist),
    version: asNonNegativeInteger(record.version, "response.version"),
    lastChange,
  };
};

export const parseCampusSettingAuditsDto = (value: unknown) =>
  asArray(value, "response").map((audit, index) => parseCampusSettingAuditDto(audit, `response[${index}]`));
