import type { AccountCapabilityDto, AccountResponseDto, AccountRoleDto, AccountStatusDto, TokenResponseDto } from "./auth-dto";

export type AccountRole = "admin" | "teacher" | "staff" | "student";
export type AccountStatus = "issuance-pending" | "active" | "locked" | "inactive";
export type AccountCapability = "attendance-manage" | "student-records" | "feedback-write" | "schedule-edit" | "materials-edit" | "student-account-create";

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresInSeconds: number;
  passwordChangeRequired: boolean;
};

export type AuthenticatedAccount = {
  id: string;
  campusId: string;
  loginId: string;
  displayName: string;
  role: AccountRole;
  roleLabel: string;
  status: AccountStatus;
  statusLabel: string;
  capabilities: AccountCapability[];
  studentId: string | null;
  active: boolean;
  locked: boolean;
  temporaryPassword: boolean;
};

const roleMap: Record<AccountRoleDto, { value: AccountRole; label: string }> = {
  ADMIN: { value: "admin", label: "관리자" },
  INSTRUCTOR: { value: "teacher", label: "강사" },
  STAFF: { value: "staff", label: "직원" },
  STUDENT: { value: "student", label: "학생" },
};

const statusMap: Record<AccountStatusDto, { value: AccountStatus; label: string }> = {
  ISSUANCE_PENDING: { value: "issuance-pending", label: "발급 전" },
  ACTIVE: { value: "active", label: "사용 중" },
  LOCKED: { value: "locked", label: "잠김" },
  INACTIVE: { value: "inactive", label: "사용 안 함" },
};

const capabilityMap: Record<AccountCapabilityDto, AccountCapability> = {
  ATTENDANCE_MANAGE: "attendance-manage",
  STUDENT_RECORDS: "student-records",
  FEEDBACK_WRITE: "feedback-write",
  SCHEDULE_EDIT: "schedule-edit",
  STUDENT_ACCOUNT_CREATE: "student-account-create",
  MATERIALS_EDIT: "materials-edit",
};

export const accountCapabilityLabels: Record<AccountCapability, string> = {
  "attendance-manage": "출결 관리",
  "student-records": "학생 기록",
  "feedback-write": "피드백 작성",
  "schedule-edit": "시간표 수정",
  "student-account-create": "학생 계정 생성",
  "materials-edit": "교안 수정",
};

export const mapTokenResponse = (dto: TokenResponseDto): SessionTokens => ({
  accessToken: dto.accessToken,
  refreshToken: dto.refreshToken,
  tokenType: dto.tokenType,
  expiresInSeconds: dto.expiresIn,
  passwordChangeRequired: dto.passwordChangeRequired,
});

export const mapAuthenticatedAccount = (dto: AccountResponseDto): AuthenticatedAccount => ({
  id: String(dto.id),
  campusId: String(dto.campusId),
  loginId: dto.loginId,
  displayName: dto.displayName,
  role: roleMap[dto.role].value,
  roleLabel: roleMap[dto.role].label,
  status: statusMap[dto.status].value,
  statusLabel: statusMap[dto.status].label,
  capabilities: dto.capabilities.map((capability) => capabilityMap[capability]),
  studentId: dto.studentId === null ? null : String(dto.studentId),
  active: dto.active,
  locked: dto.locked,
  temporaryPassword: dto.temporaryPassword,
});
