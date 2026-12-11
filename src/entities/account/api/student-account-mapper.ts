import type {
  IssuedStudentAccountResponseDto,
  StudentAccountListResponseDto,
  StudentAccountResponseDto,
  StudentAccountStatusDto,
  TemporaryPasswordResponseDto,
} from "./student-account-dto";

export type StudentAccountStatus = "issuance-pending" | "active" | "locked";

export type StudentAccount = {
  id: string;
  studentId: string;
  studentName: string;
  grade: string | null;
  loginId: string;
  status: StudentAccountStatus;
  statusLabel: "발급 전" | "사용 중" | "잠김";
  lastLoginAt: string | null;
  instructorName: string | null;
  version: number;
};

export type StudentAccountPage = {
  items: StudentAccount[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type IssuedStudentAccount = {
  accountId: string;
  studentId: string;
  loginId: string;
  temporaryPassword: string;
  status: StudentAccountStatus;
  version: number;
};

export type TemporaryPassword = {
  accountId: string;
  temporaryPassword: string;
  status: StudentAccountStatus;
  version: number;
};

export type StudentAccountSecret =
  | { kind: "issued-accounts"; accounts: IssuedStudentAccount[] }
  | { kind: "temporary-password"; account: TemporaryPassword & { loginId: string } };

const statusMap: Record<StudentAccountStatusDto, { value: StudentAccountStatus; label: StudentAccount["statusLabel"] }> = {
  ISSUANCE_PENDING: { value: "issuance-pending", label: "발급 전" },
  ACTIVE: { value: "active", label: "사용 중" },
  LOCKED: { value: "locked", label: "잠김" },
};

export const mapStudentAccount = (dto: StudentAccountResponseDto): StudentAccount => ({
  id: String(dto.accountId),
  studentId: String(dto.studentId),
  studentName: dto.studentName,
  grade: dto.grade,
  loginId: dto.loginId,
  status: statusMap[dto.status].value,
  statusLabel: statusMap[dto.status].label,
  lastLoginAt: dto.lastLoginAt,
  instructorName: dto.instructorName,
  version: dto.version,
});

export const mapStudentAccountPage = (dto: StudentAccountListResponseDto): StudentAccountPage => ({
  items: dto.items.map(mapStudentAccount),
  page: dto.page,
  size: dto.size,
  totalElements: dto.totalElements,
  totalPages: dto.totalPages,
});

export const mapIssuedStudentAccount = (dto: IssuedStudentAccountResponseDto): IssuedStudentAccount => ({
  accountId: String(dto.accountId),
  studentId: String(dto.studentId),
  loginId: dto.loginId,
  temporaryPassword: dto.temporaryPassword,
  status: statusMap[dto.status].value,
  version: dto.version,
});

export const mapTemporaryPassword = (dto: TemporaryPasswordResponseDto): TemporaryPassword => ({
  accountId: String(dto.accountId),
  temporaryPassword: dto.temporaryPassword,
  status: statusMap[dto.status].value,
  version: dto.version,
});

export const toStudentAccountStatusDto = (status: StudentAccountStatus): StudentAccountStatusDto => ({
  "issuance-pending": "ISSUANCE_PENDING",
  active: "ACTIVE",
  locked: "LOCKED",
})[status] as StudentAccountStatusDto;
