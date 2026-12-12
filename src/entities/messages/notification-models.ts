export const attendanceKinds = ["ARRIVAL", "ABSENCE", "LATE", "DEPARTURE"] as const;
export type AttendanceKind = typeof attendanceKinds[number];
export const attendanceTemplateStates = ["NOT_CONNECTED", "READY", "SMS_ONLY_FALLBACK", "UNAVAILABLE"] as const;
/** UNRECOGNIZED is a server state this screen does not know yet. */
export type AttendanceTemplateState = typeof attendanceTemplateStates[number] | "UNRECOGNIZED";
export type AttendanceNotificationSettings = {
  version: number; enabled: boolean; startsAt: string; endsAt: string; absenceAfterMinutes: number;
  templates: { kind: AttendanceKind; templateId: string | null; supported: boolean; state: AttendanceTemplateState }[];
};
/** scheduledCount·canceledCount are null when the server does not report them yet. */
export type MessageStatusSummary = { needsConfirmationCount: number; failedCount: number; scheduledCount: number | null; canceledCount: number | null; practiceMode: boolean; smsStub: boolean; alimtalkStub: boolean; senderNumberConfigured: boolean; kakaoChannelConfigured: boolean };
export type AttendanceNotificationAccess = { data: AttendanceNotificationSettings | null; error: Error | null; isPending: boolean; retry: () => void; save: (input: AttendanceNotificationSettings) => Promise<void> };
