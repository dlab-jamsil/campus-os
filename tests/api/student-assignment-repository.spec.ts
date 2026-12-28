import { expect, test } from "@playwright/test";
import { changeEnrollments, getClassRoster, getEnrollmentCandidates } from "../../src/entities/schedule/api/student-assignment-repository";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";

const response = (data: unknown) => ({ data, status: 200, requestId: "request", headers: new Headers() });

test("학생 배정 조회는 현재 명단과 명시적인 기존 수강 version을 파싱한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path) {
    const data = path.includes("enrollment-candidates") ? {
      content: [{ studentId: 5, name: "김코딩", grade: "초6", timeConflict: true, activeEnrollments: [{ enrollmentId: 901, enrollmentVersion: 3, classId: 41, className: "화요반", dayOfWeek: "TUESDAY", startTime: "16:00:00" }] }],
      page: 0, size: 30, totalElements: 1, totalPages: 1,
    } : {
      classId: 42, activeCount: 1, items: [{ enrollmentId: 902, enrollmentVersion: 4, studentId: 4, studentName: "박파이썬", grade: "초5", status: "ENROLLED", effectiveFrom: "2026-08-24" }],
    };
    return response(data as T);
  } };

  const roster = await getClassRoster(requester, "42");
  const candidates = await getEnrollmentCandidates(requester, { classId: "42", query: "김" });

  expect(roster).toMatchObject({ activeCount: 1, items: [expect.objectContaining({ enrollmentId: "902" })] });
  expect(candidates).toMatchObject({ withdrawnMatches: [], canCreateSeparateTemporary: false });
  expect(candidates.items[0]).toMatchObject({ studentId: "5", timeConflict: true, activeEnrollments: [{ enrollmentId: "901", enrollmentVersion: 3 }] });
});

test("학생 배정 mutation은 단일·batch endpoint와 idempotency/sourceVersion 계약을 지킨다", async () => {
  const calls: Array<{ path: string; body: unknown }> = [];
  const requester: AuthenticatedRequester = { async request<T>(path, options) {
    calls.push({ path, body: options?.body });
    return response({ items: [{ source: null, target: {} }] } as T);
  } };

  await changeEnrollments(requester, { kind: "add", classId: "42", studentIds: ["4"], effectiveDate: "2026-08-24", idempotencyKey: "add-42-4" });
  const moved = await changeEnrollments(requester, { kind: "transfer", classId: "42", sources: [{ enrollmentId: "901", enrollmentVersion: 3 }, { enrollmentId: "902", enrollmentVersion: 4 }], effectiveDate: "2026-08-24", idempotencyKey: "move-42" });
  await changeEnrollments(requester, { kind: "remove", classId: "42", sources: [{ enrollmentId: "903", enrollmentVersion: 5 }], effectiveDate: "2026-08-24", idempotencyKey: "remove-42" });

  expect(calls).toEqual([
    { path: "/v1/academic/classes/42/enrollments", body: { studentId: 4, effectiveDate: "2026-08-24", idempotencyKey: "add-42-4" } },
    { path: "/v1/academic/classes/42/enrollment-transfers/batch", body: { sources: [{ enrollmentId: 901, sourceVersion: 3 }, { enrollmentId: 902, sourceVersion: 4 }], effectiveDate: "2026-08-24", idempotencyKey: "move-42" } },
    { path: "/v1/academic/classes/42/enrollment-removals", body: { source: { enrollmentId: 903, sourceVersion: 5 }, effectiveDate: "2026-08-24", idempotencyKey: "remove-42" } },
  ]);
  expect(moved.changedCount).toBe(1);
});

test("기존 수강의 기본 시작일은 명단을 막지 않고 미등록으로 표시한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>() {
    return response({ classId: 42, activeCount: 1, items: [{ enrollmentId: 902, enrollmentVersion: 0, studentId: 4, studentName: "박파이썬", grade: "초5", status: "ENROLLED", effectiveFrom: "0001-01-01" }] } as T);
  } };
  const roster = await getClassRoster(requester, "42");
  expect(roster.activeCount).toBe(1);
  expect(roster.items[0]).toMatchObject({ studentName: "박파이썬", effectiveFrom: null });
});

test("퇴원생 동명 검색은 학년이 비어 있어도 표시하고 별도 임시 등록 허용 여부는 엄격히 검사한다", async () => {
  const result = {
    page: 0, size: 12, totalElements: 0, totalPages: 0, content: [],
    withdrawnMatches: [{ studentId: 4, name: "샘플학생" }, { studentId: 5, name: "샘플학생", grade: null }],
  };
  const search = (extra: object) => getEnrollmentCandidates({
    async request<T>() { return response({ ...result, ...extra } as T); },
  }, { classId: "42", query: "샘플학생" });
  expect(await search({})).toMatchObject({
    withdrawnMatches: [{ studentId: "4", grade: null }, { studentId: "5", grade: null }],
    canCreateSeparateTemporary: false,
  });
  await expect(search({ canCreateSeparateTemporary: "false" })).rejects.toThrow();
});
