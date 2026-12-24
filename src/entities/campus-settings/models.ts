import type { AiSettings } from "./ai";
export type CampusNotificationTiming =
  | "immediate"
  | "after-class"
  | "one-day-before"
  | "manual"
  | "disabled";

export type CampusNotificationPolicy = {
  enabled: boolean;
  timing: CampusNotificationTiming;
};

export type CampusSettingAudit = {
  id: string;
  actorAccountId: string;
  actorName: string;
  fromVersion: number;
  toVersion: number;
  changedFields: string[];
  changedAt: string;
};

export type CampusSettings = {
  id: string;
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
    absence: CampusNotificationPolicy;
    makeup: CampusNotificationPolicy;
    feedback: CampusNotificationPolicy;
  };
  aiAssist?: AiSettings;
  version: number;
  lastChange: CampusSettingAudit | null;
};
