import type { CertificationMasterDto, CertificationStatusDto, StudentCertificationCatalogDto, StudentCertificationDto } from "./student-certification-dto";

export const statusLabels: Record<CertificationStatusDto, string> = {
  PLANNED: "응시 예정",
  PREPARING: "준비 중",
  APPLIED: "신청 완료",
  ACQUIRED: "취득",
};

export type CertificationMaster = ReturnType<typeof mapCertificationMaster>;
export const mapCertificationMaster = (dto: CertificationMasterDto) => ({
  id: String(dto.id), code: dto.code, name: dto.name, issuer: dto.issuer,
  description: dto.description, informationUrl: dto.informationUrl,
  active: dto.active, version: dto.version,
});

export type StudentCertificationCatalogItem = ReturnType<typeof mapStudentCertificationCatalogItem>;
export const mapStudentCertificationCatalogItem = (dto: StudentCertificationCatalogDto) => ({
  id: String(dto.certificationId), name: dto.name, issuer: dto.issuer,
  description: dto.description, informationUrl: dto.informationUrl,
  status: dto.status, statusLabel: dto.status ? statusLabels[dto.status] : "준비 전",
  targetDate: dto.targetDate, acquiredAt: dto.acquiredAt,
});

export type StudentCertification = ReturnType<typeof mapStudentCertification>;
export const mapStudentCertification = (dto: StudentCertificationDto) => ({
  id: String(dto.studentCertificationId), certificationId: String(dto.certificationId),
  code: dto.certificationCode, name: dto.certificationName, status: dto.status,
  statusLabel: statusLabels[dto.status], targetDate: dto.targetDate, acquiredAt: dto.acquiredAt,
  memo: dto.memo, version: dto.version, updatedAt: dto.updatedAt,
});
