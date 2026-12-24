import type {
  CampusNotificationPolicy,
  CampusNotificationTiming,
  CampusSettingAudit,
  CampusSettings,
} from "../models";
import type {
  CampusNotificationPolicyDto,
  CampusNotificationTimingDto,
  CampusSettingAuditDto,
  CampusSettingDto,
} from "./campus-settings-dto";

const notificationTimingMap: Record<CampusNotificationTimingDto, CampusNotificationTiming> = {
  IMMEDIATE: "immediate",
  AFTER_CLASS: "after-class",
  ONE_DAY_BEFORE: "one-day-before",
  MANUAL: "manual",
  DISABLED: "disabled",
};

const notificationTimingDtoMap: Record<CampusNotificationTiming, CampusNotificationTimingDto> = {
  immediate: "IMMEDIATE",
  "after-class": "AFTER_CLASS",
  "one-day-before": "ONE_DAY_BEFORE",
  manual: "MANUAL",
  disabled: "DISABLED",
};

const mapPolicy = (policy: CampusNotificationPolicyDto): CampusNotificationPolicy => ({
  enabled: policy.enabled,
  timing: notificationTimingMap[policy.timing],
});

export const toCampusNotificationPolicyDto = (policy: CampusNotificationPolicy) => ({
  enabled: policy.enabled,
  timing: notificationTimingDtoMap[policy.enabled ? policy.timing : "disabled"],
});

export const mapCampusSettingAudit = (audit: CampusSettingAuditDto): CampusSettingAudit => ({
  id: String(audit.id),
  actorAccountId: String(audit.actorAccountId),
  actorName: audit.actorName,
  fromVersion: audit.fromVersion,
  toVersion: audit.toVersion,
  changedFields: audit.changedFields,
  changedAt: audit.changedAt,
});

export const mapCampusSettings = (settings: CampusSettingDto): CampusSettings => ({
  id: String(settings.settingId),
  name: settings.name,
  timezone: settings.timezone,
  temporaryPasswordPrefix: settings.temporaryPasswordPrefix,
  temporaryPasswordDigitCount: settings.temporaryPasswordDigitCount,
  semesterDefaults: settings.semesterDefaults,
  sms: settings.sms,
  notifications: {
    absence: mapPolicy(settings.notifications.absence),
    makeup: mapPolicy(settings.notifications.makeup),
    feedback: mapPolicy(settings.notifications.feedback),
  },
  aiAssist: settings.aiAssist,
  version: settings.version,
  lastChange: settings.lastChange ? mapCampusSettingAudit(settings.lastChange) : null,
});
