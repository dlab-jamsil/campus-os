import { expect, test } from "@playwright/test";
import { practiceLink } from "../../src/entities/integration/practice-launch";

const origin = "https://practice.example.test";
const data = { origin, enabled: true, allowed: true, reasonCode: null };
test("연동 설정과 서버 주소가 모두 맞아야 Python 연습 연결 주소를 만든다", () => {
  expect(practiceLink(origin)).toBeNull();
  expect(practiceLink(origin, { origin, data: null })).toBeNull();
  expect(practiceLink(origin, { origin, data: { ...data, enabled: false } })).toBeNull();
  expect(practiceLink(origin, { origin, data: { ...data, origin: origin + ".other.test" } })).toBeNull();
  for (const url of [origin + ".other.test", origin + ":8443", "http://practice.example.test"]) {
    expect(practiceLink(url, { origin, data })).toBeNull();
  }
  for (const path of ["//other.test", "/sso/campus/start", "/%252f"]) {
    expect(practiceLink(origin + path, { origin, data })?.message).toBeTruthy();
  }
  expect(practiceLink(origin, { origin, data })?.href).toBe(origin + "/sso/campus/start?return=%2F");
});
