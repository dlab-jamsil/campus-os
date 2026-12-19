import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import {
  parseCertificationMastersDto,
  parseStudentCertificationCatalogDto,
  parseStudentCertificationCommandDto,
  parseStudentCertificationPageDto,
  type CertificationStatusDto,
} from "./student-certification-dto";
import { mapCertificationMaster, mapStudentCertification, mapStudentCertificationCatalogItem } from "./student-certification-mapper";

export type CertificationRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
export type StudentCertificationInput = {
  certificationId: string;
  status: CertificationStatusDto;
  targetDate: string | null;
  acquiredAt: string | null;
  memo: string | null;
};

export const getCertificationMasters = async (requester: CertificationRequester, includeInactive: boolean, signal?: AbortSignal) => {
  const response = await requester.request(`/v1/certifications?includeInactive=${includeInactive}`, { signal });
  return parseCertificationMastersDto(response.data).map(mapCertificationMaster);
};

export const getMyCertificationCatalog = async (requester: CertificationRequester, signal?: AbortSignal) => {
  const response = await requester.request("/v1/certifications/me", { signal });
  return parseStudentCertificationCatalogDto(response.data).map(mapStudentCertificationCatalogItem);
};

export const getStudentCertifications = async (requester: CertificationRequester, studentId: string, signal?: AbortSignal, pageIndex = 0) => {
  const response = await requester.request(`/v1/students/${encodeURIComponent(studentId)}/certifications?page=${pageIndex}&size=100`, { signal });
  const page = parseStudentCertificationPageDto(response.data);
  return { ...page, items: page.items.map(mapStudentCertification) };
};

export const createStudentCertification = async (requester: CertificationRequester, studentId: string, input: StudentCertificationInput) => {
  const response = await requester.request(`/v1/students/${encodeURIComponent(studentId)}/certifications`, {
    method: "POST", body: { ...input, certificationId: Number(input.certificationId) },
  });
  return mapStudentCertification(parseStudentCertificationCommandDto(response.data));
};

export const updateStudentCertification = async (requester: CertificationRequester, studentId: string, recordId: string, version: number, input: Omit<StudentCertificationInput, "certificationId">) => {
  const response = await requester.request(`/v1/students/${encodeURIComponent(studentId)}/certifications/${encodeURIComponent(recordId)}`, {
    method: "PUT", body: { ...input, version },
  });
  return mapStudentCertification(parseStudentCertificationCommandDto(response.data));
};

export const deleteStudentCertification = async (requester: CertificationRequester, studentId: string, recordId: string, version: number) => {
  await requester.request(`/v1/students/${encodeURIComponent(studentId)}/certifications/${encodeURIComponent(recordId)}?version=${version}`, { method: "DELETE" });
};

export type CertificationMasterInput = { name: string; issuer: string | null; description: string | null; informationUrl: string | null };

export const createCertificationMaster = async (requester: CertificationRequester, input: CertificationMasterInput) => {
  await requester.request("/v1/certifications", { method: "POST", body: input });
};

export const updateCertificationMaster = async (requester: CertificationRequester, input: CertificationMasterInput & { id: string; active: boolean; version: number }) => {
  await requester.request(`/v1/certifications/${encodeURIComponent(input.id)}`, { method: "PUT", body: { name: input.name, issuer: input.issuer, description: input.description, informationUrl: input.informationUrl, active: input.active, version: input.version } });
};
