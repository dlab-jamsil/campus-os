import type { StudentExternalAccountDto } from "./student-external-account-dto";

export const mapStudentExternalAccount = (dto: StudentExternalAccountDto) => ({
  id: String(dto.id),
  studentId: String(dto.studentId),
  siteName: dto.siteName,
  loginUrl: dto.loginUrl,
  loginId: dto.loginId,
  accountAlias: dto.accountAlias,
  passwordResetUrl: dto.passwordResetUrl,
  internalMemo: dto.internalMemo,
  hasSecret: dto.hasSecret,
  lastVerifiedAt: dto.lastVerifiedAt,
  displayOrder: dto.displayOrder,
  active: dto.active,
  version: dto.version,
});

export type StudentExternalAccount = ReturnType<typeof mapStudentExternalAccount>;
