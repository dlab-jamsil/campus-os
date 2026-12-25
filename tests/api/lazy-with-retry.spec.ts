import { expect, test } from "@playwright/test";
import { importWithRetry, isRetryingModuleLoad } from "../../src/shared/lib/lazy-with-retry";

test("화면 파일을 두 번 받지 못하면 두 번째 오류를 복구 안내로 전달한다", async () => {
  const first = new TypeError("Failed to fetch dynamically imported module");
  const second = new Error("Unable to preload CSS for /assets/page.css");
  let requests = 0;
  const result = importWithRetry(async () => {
    if (++requests === 1) throw first;
    expect(isRetryingModuleLoad(first)).toBe(true);
    throw second;
  }, 0);
  await expect(result).rejects.toBe(second);
  expect(requests).toBe(2);
  expect(isRetryingModuleLoad(second)).toBe(false);
});

test("화면 코드 자체의 오류는 다시 실행하지 않고 그대로 전달한다", async () => {
  const error = new TypeError("Cannot read properties of undefined");
  let requests = 0;
  await expect(importWithRetry(async () => {
    requests++;
    throw error;
  }, 0)).rejects.toBe(error);
  expect(requests).toBe(1);
  expect(isRetryingModuleLoad(error)).toBe(false);
});
