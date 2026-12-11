/** Older responses and historical records have no recorded source. Never infer one. */
export type AttendanceInputSource = "KIOSK" | "INSTRUCTOR" | "OPERATOR" | "UNKNOWN" | null;
export const parseAttendanceInputSource = (value: unknown): AttendanceInputSource => value == null ? null : value === "KIOSK" || value === "INSTRUCTOR" || value === "OPERATOR" ? value : "UNKNOWN";
export const attendanceInputSourceLabel = (value: AttendanceInputSource | undefined) => value === "KIOSK" ? "키오스크" : value === "INSTRUCTOR" ? "강사 입력" : value === "OPERATOR" ? "운영자 입력" : "입력 출처 미확인";
