import { expect, test } from "@playwright/test";
import { LMS_MAX_BYTES, messageBytes, messageTypeOf, SMS_MAX_BYTES } from "../../src/entities/messages/message-length";

// 백엔드 common.text.MessageLengthTest와 같은 예시와 단문·장문 경계.
test("한글은 2byte, ASCII는 1byte, CP949로 표현할 수 없는 문자는 UTF-8 byte로 센다", () => {
  expect(messageBytes("가나다")).toBe(6);
  expect(messageBytes("abc 123")).toBe(7);
  expect(messageBytes("{{student}}님")).toBe(13);
  expect(messageBytes("😀")).toBe(4);
  expect(messageBytes("")).toBe(0);
  // CP949에 있는 기호는 2byte, 없는 BMP 기호(✅ U+2705)는 UTF-8 3byte다.
  expect(messageBytes("·※☎")).toBe(6);
  expect(messageBytes("✅")).toBe(3);
});

test("90byte까지 단문이고 넘으면 장문이다", () => {
  expect([SMS_MAX_BYTES, LMS_MAX_BYTES]).toEqual([90, 2000]);
  expect(messageBytes("가".repeat(45))).toBe(90);
  expect(messageTypeOf(messageBytes("가".repeat(45)))).toBe("SMS");
  // 리뷰 사례: '가' 44자 + ✅ = 88 + 3 = 91byte 장문.
  expect(messageBytes(`${"가".repeat(44)}✅`)).toBe(91);
  expect(messageTypeOf(messageBytes(`${"가".repeat(44)}✅`))).toBe("LMS");
  expect(messageBytes(`${"가".repeat(44)}a`)).toBe(89);
});

test("2,000byte 경계를 서버와 같게 센다", () => {
  expect(messageBytes("가".repeat(1000))).toBe(LMS_MAX_BYTES);
  expect(messageBytes(`${"가".repeat(999)}✅`)).toBe(2001);
  expect(messageBytes(`${"가".repeat(999)}ab`)).toBe(2000);
});
