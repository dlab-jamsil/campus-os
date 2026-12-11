import { expect, test } from "@playwright/test";
import {
  createCertificationMaster,
  createStudentCertification,
  deleteStudentCertification,
  getCertificationMasters,
  getMyCertificationCatalog,
  getStudentCertifications,
  updateCertificationMaster,
  updateStudentCertification,
  type CertificationRequester,
} from "../../src/entities/student/api/student-certification-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const master = { id: 1201, code: "CERT-1", name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos", active: true, version: 2, createdAt: "2026-08-25T01:00:00Z", updatedAt: "2026-08-25T02:00:00Z" };
const record = { studentCertificationId: 1301, certificationId: 1201, certificationCode: "COS3", certificationName: "COS 3급", status: "PREPARING", targetDate: "2026-12-20", acquiredAt: null, memo: "겨울 시험", version: 3, createdAt: "2026-08-25T01:00:00Z", updatedAt: "2026-08-25T02:00:00Z" };

test("학생 자격증 목록과 마스터는 stable ID, 상태, version을 보존한다", async () => {
  const requester: CertificationRequester = { async request<T>(path): Promise<ApiResponse<T>> {
    if (path === "/v1/certifications?includeInactive=true") return { data: [master] as T, status: 200, requestId: "masters", headers: new Headers() };
    expect(path).toBe("/v1/students/401/certifications?page=0&size=100");
    return { data: { items: [record], page: 0, size: 100, totalElements: 1, totalPages: 1 } as T, status: 200, requestId: "records", headers: new Headers() };
  } };

  await expect(getCertificationMasters(requester, true)).resolves.toEqual([{ id: "1201", code: "CERT-1", name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos", active: true, version: 2 }]);
  await expect(getStudentCertifications(requester, "401")).resolves.toMatchObject({ items: [{ id: "1301", certificationId: "1201", status: "PREPARING", statusLabel: "준비 중", version: 3 }], totalElements: 1 });
});

test("학생 자격증 생성·수정·삭제는 날짜와 최신 version을 전송한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: CertificationRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    if (options?.method === "DELETE") return { data: undefined as T, status: 204, requestId: "delete", headers: new Headers() };
    return { data: { ...record, id: 1301, status: options?.method === "PUT" ? "ACQUIRED" : "PREPARING", acquiredAt: options?.method === "PUT" ? "2026-11-30" : null, version: options?.method === "PUT" ? 4 : 0 } as T, status: options?.method === "POST" ? 201 : 200, requestId: "mutation", headers: new Headers() };
  } };

  await createStudentCertification(requester, "401", { certificationId: "1201", status: "PREPARING", targetDate: "2026-12-20", acquiredAt: null, memo: "겨울 시험" });
  await updateStudentCertification(requester, "401", "1301", 3, { status: "ACQUIRED", targetDate: "2026-12-20", acquiredAt: "2026-11-30", memo: "합격" });
  await deleteStudentCertification(requester, "401", "1301", 4);

  expect(requests).toEqual([
    { path: "/v1/students/401/certifications", method: "POST", body: { certificationId: 1201, status: "PREPARING", targetDate: "2026-12-20", acquiredAt: null, memo: "겨울 시험" } },
    { path: "/v1/students/401/certifications/1301", method: "PUT", body: { status: "ACQUIRED", targetDate: "2026-12-20", acquiredAt: "2026-11-30", memo: "합격", version: 3 } },
    { path: "/v1/students/401/certifications/1301?version=4", method: "DELETE", body: undefined },
  ]);
});

test("자격증 마스터는 코드 입력 없이 안내 정보와 version 계약을 사용한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: CertificationRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    return { data: master as T, status: options?.method === "POST" ? 201 : 200, requestId: "master", headers: new Headers() };
  } };
  await createCertificationMaster(requester, { name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos" });
  await updateCertificationMaster(requester, { id: "1201", name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos", active: false, version: 2 });
  expect(requests).toEqual([
    { path: "/v1/certifications", method: "POST", body: { name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos" } },
    { path: "/v1/certifications/1201", method: "PUT", body: { name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos", active: false, version: 2 } },
  ]);
});

test("학생 자격증 안내는 내부 코드와 메모 없이 본인 상태를 보존한다", async () => {
  const requester: CertificationRequester = { async request<T>(path): Promise<ApiResponse<T>> {
    expect(path).toBe("/v1/certifications/me");
    return { data: [{ certificationId: 1201, name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos", status: "ACQUIRED", targetDate: null, acquiredAt: "2026-11-30" }] as T, status: 200, requestId: "catalog", headers: new Headers() };
  } };
  await expect(getMyCertificationCatalog(requester)).resolves.toEqual([{ id: "1201", name: "COS 3급", issuer: "YBM", description: "Python 기초 역량을 확인합니다.", informationUrl: "https://example.com/cos", status: "ACQUIRED", statusLabel: "취득", targetDate: null, acquiredAt: "2026-11-30" }]);
});
