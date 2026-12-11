import { expect, test } from "@playwright/test";
import { permanentlyDelete, type DeletionRequester, type PermanentDeletionInput } from "../../src/entities/deletion/api/permanent-deletion-repository";
import { deletionError } from "../../src/entities/deletion/api/deletion-error";
import { ApiError } from "../../src/shared/api/api-error";

const cases: [PermanentDeletionInput, string][] = [
  [{ target: "course", id: 71 }, "academic/courses/71"],
  [{ target: "certification", id: 1 }, "certifications/1"],
  [{ target: "messageTemplate", id: 2 }, "messages/templates/2"],
  [{ target: "assessment", id: 3 }, "assessments/3"],
  [{ target: "consultationLead", id: 4 }, "consultation-leads/4"],
  [{ target: "announcement", id: 5 }, "announcements/5"],
  [{ target: "externalAccount", id: 6, studentId: 401 }, "students/401/external-accounts/6"],
  [{ target: "student", id: 401 }, "students/401"],
  [{ target: "semester", id: 7 }, "academic/semesters/7"],
  [{ target: "academicClass", id: 8 }, "academic/classes/8"],
];
for (const [input, path] of cases) test(`${input.target} 완전 삭제는 별도 DELETE 계약을 사용한다`, async () => {
  let calls = 0;
  const requester: DeletionRequester = { async request<T>(actual, options) {
    calls++; expect(actual).toBe(`/v1/${path}/permanent`); expect(options).toEqual({ method: "DELETE" });
    return { data: undefined as T, status: 204, requestId: "delete", headers: new Headers() };
  } };
  await permanentlyDelete(requester, input); expect(calls).toBe(1);
});

test("삭제 차단은 이력 종류와 비활성 안내만 표시하며 서버의 임의 문자열은 노출하지 않는다", async () => {
  const cause = new ApiError({ kind: "http", status: 409, requestId: "blocked", message: "개인정보", details: { code: "DELETE_HISTORY_EXISTS", blockingHistory: ["enrollments", "attendances", "lesson_unit_progress", "개인정보", 3, null] } });
  const requester: DeletionRequester = { async request() { throw cause; } };
  await expect(permanentlyDelete(requester, { target: "student", id: 401 })).rejects.toMatchObject({ status: 409, requestId: "blocked", message: "수강, 출결, 학습 진도, 연결된 이력 때문에 완전 삭제할 수 없습니다. 사용 안 함으로 바꾸기를 이용해 주세요. 상태 변경이 없는 항목은 그대로 보존해 주세요." });
  const stale = new ApiError({ kind: "http", status: 409, message: "최신 내용을 확인", details: { code: "VERSION_CONFLICT" } });
  expect(deletionError(stale)).toBe(stale);
});

test("잘못된 식별자는 요청 전에 거절한다", async () => {
  const requester: DeletionRequester = { async request() { throw new Error("호출되면 안 됩니다"); } };
  for (const id of ["../2", 0, -1, "", "1?version=2"]) await expect(permanentlyDelete(requester, { target: "student", id })).rejects.toThrow("삭제할 항목을 다시 선택");
});
