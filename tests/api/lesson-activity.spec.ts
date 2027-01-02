import { expect, test } from "@playwright/test";
import { recordLessonActivity } from "../../src/entities/lesson/api/lesson-learning-repository";
import { ApiError } from "../../src/shared/api/api-error";
import type { ApiRequestOptions } from "../../src/shared/api/api-client";

const input = { value: "전송하지 않을 입력", lessonId: "201", unitId: "401", activeSeconds: 15, eventId: "635ba560-190e-4138-8beb-6ca3a978e5d2" };

test("시간 초과는 같은 활동 ID로 한 번만 재시도하며 입력 내용은 전송하지 않는다", async () => {
  const requests: unknown[] = [];
  const request = async (path: string, options?: ApiRequestOptions) => {
    requests.push([path, options]);
    if (requests.length === 1) throw new ApiError({ kind: "timeout", message: "시간 초과" });
    return { status: 204 } as never;
  };
  await recordLessonActivity({ request }, input);
  const expected = ["/v1/lessons/201/units/401/activity", {
    method: "PUT", keepalive: true, body: { eventId: input.eventId, activeSeconds: 15 },
  }];
  expect(requests).toEqual([expected, expected]);
});

for (const kind of ["forbidden", "unauthorized", "validation", "server"] as const) {
  test("활동 기록 오류의 재시도 횟수 " + kind, async () => {
    let attempts = 0;
    const request = async () => {
      attempts++;
      throw new ApiError({ kind, message: "기록 실패" });
    };
    await expect(recordLessonActivity({ request }, input)).rejects.toThrow("기록 실패");
    expect(attempts).toBe(kind === "server" ? 2 : 1);
  });
}
