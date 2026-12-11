export const attendanceKinds = ["ARRIVAL", "ABSENCE", "LATE", "DEPARTURE"] as const;
export type AttendanceKind = typeof attendanceKinds[number];
export type AttendanceNotificationSettings = {
  version: number; enabled: boolean; startsAt: string; endsAt: string; absenceAfterMinutes: number;
  templates: { kind: AttendanceKind; templateId: string | null; supported: boolean; state: "NOT_CONNECTED" | "READY" | "SMS_ONLY_FALLBACK" | "UNAVAILABLE" }[];
};
export type MessageStatusSummary = { needsConfirmationCount: number; failedCount: number; practiceMode: boolean; smsStub: boolean; alimtalkStub: boolean; senderNumberConfigured: boolean; kakaoChannelConfigured: boolean };
export type AttendanceNotificationAccess = { data: AttendanceNotificationSettings | null; error: Error | null; isPending: boolean; retry: () => void; save: (input: AttendanceNotificationSettings) => Promise<void> };
