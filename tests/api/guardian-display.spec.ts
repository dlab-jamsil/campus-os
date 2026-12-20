import { expect, test } from "@playwright/test";
import { guardianDisplayName, guardianRealName, studentGuardianLabel } from "../../src/entities/guardian/guardian-display";

test("보호자 이름이 없으면 관계 없이 '보호자'로 표시한다", () => {
  for (const name of [null, undefined, "", "   "]) expect(guardianDisplayName({ name })).toBe("보호자");
  expect(guardianDisplayName({ name: null, relationship: "OTHER" })).toBe("보호자");
  expect(studentGuardianLabel("김서연", { name: null })).toBe("김서연 보호자");
});

test("'이름 미확인' 같은 자리표시 값은 이름이 없는 것으로 본다", () => {
  for (const name of ["대표보호자(이름 미확인)", "보호자 (이름 미확인)", "이름 미등록", "대표 보호자"]) {
    expect(guardianRealName(name)).toBeNull();
    expect(guardianDisplayName({ name })).toBe("보호자");
  }
  expect(guardianDisplayName({ name: "대표보호자(이름 미확인)", relationship: "MOTHER" })).toBe("어머니");
});

test("이름이 없고 관계만 있으면 관계 라벨로 표시한다", () => {
  expect(guardianDisplayName({ relationship: "MOTHER" })).toBe("어머니");
  expect(guardianDisplayName({ relationship: "father" })).toBe("아버지");
  expect(guardianDisplayName({ name: "", relationship: "조모" })).toBe("할머니");
  expect(studentGuardianLabel("김서연", { relationship: "MOTHER" })).toBe("김서연 어머니");
});

test("기존 이름은 보존하되 발송 대상에는 학생과 관계만 표시한다", () => {
  expect(guardianDisplayName({ name: " 박지영 ", relationship: "MOTHER" })).toBe("박지영");
  expect(studentGuardianLabel("김서연", { name: "박지영", relationship: "MOTHER" })).toBe("김서연 어머니");
  expect(studentGuardianLabel("김서연", { name: "박지영" })).toBe("김서연 보호자");
});

test("서버가 같은 규칙으로 만든 호칭은 이름으로 보지 않아 겹쳐 쓰지 않는다", () => {
  expect(studentGuardianLabel("김서연", { name: "어머니", relationship: "MOTHER" })).toBe("김서연 어머니");
  expect(studentGuardianLabel("김서연", { name: "보호자", relationship: "OTHER" })).toBe("김서연 보호자");
  expect(guardianDisplayName({ relationship: "UNKNOWN_VALUE" })).toBe("보호자");
});
