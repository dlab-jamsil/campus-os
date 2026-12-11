import { expect, test } from "@playwright/test";
import { ERROR_REPORT_MESSAGE_LIMIT, formatErrorReport } from "../../src/shared/lib/error-report";
import { ApiError } from "../../src/shared/api/api-error";
import { asString, WireContractError } from "../../src/shared/api/wire-contract";

const occurredAt = new Date("2026-12-11T01:02:03.456Z");

test("오류 정보는 이름, 메시지 첫 줄, 경로, ISO 시각과 빌드만 담는다", () => {
  const error = new TypeError("Cannot read properties of undefined (reading 'status')\n    at MessageHistory (MessageHistory.tsx:25:10)");
  expect(formatErrorReport({ error, pathname: "/messages", occurredAt, build: "abc123def456" })).toBe([
    "오류: TypeError",
    "메시지: Cannot read properties of undefined (reading 'status')",
    "화면: /messages",
    "시각: 2026-12-11T01:02:03.456Z",
    "빌드: abc123def456",
  ].join("\n"));
  expect(formatErrorReport({ error, pathname: "/messages", occurredAt, build: "" })).not.toContain("빌드");
});

test("쿼리·해시·스택·토큰·연락처와 긴 메시지는 남기지 않는다", () => {
  const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxIn0", "c2lnbmF0dXJl"].join(".");
  const mail = ["someone", "example.com"].join("@");
  const phone = ["010", "1234", "5678"].join("-");
  const error = new Error(`token=${jwt} ${mail} ${phone} ${"a".repeat(40)} ${"안내".repeat(150)}\nstack line`);
  const report = formatErrorReport({ error, pathname: "/students/12?key=secret#token", occurredAt });
  expect(report).toContain("화면: /students/12\n");
  for (const hidden of [jwt, mail, phone, "a".repeat(40), "secret", "stack line"]) expect(report).not.toContain(hidden);
  const message = report.split("\n")[1].replace("메시지: ", "");
  expect(message.length).toBeLessThanOrEqual(ERROR_REPORT_MESSAGE_LIMIT);
  expect(formatErrorReport({ error: "plain", pathname: "/", occurredAt })).toContain("오류: NonErrorValue\n메시지: plain");
});

test("응답 계약 오류는 거부한 위치와 기대 형식만 담고 받은 값은 담지 않는다", () => {
  let error: unknown;
  try { asString({ name: "샘플학생01" }, "response.content[0].recipients[0].studentName"); } catch (cause) { error = cause; }
  expect(error).toBeInstanceOf(WireContractError);
  const report = formatErrorReport({ error, pathname: "/messages", occurredAt });
  expect(report).toBe([
    "오류: WireContractError",
    "메시지: 처리 결과를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.",
    "응답 위치: response.content[0].recipients[0].studentName",
    "기대 형식: string",
    "화면: /messages",
    "시각: 2026-12-11T01:02:03.456Z",
  ].join("\n"));
  expect(report).not.toContain("샘플학생01");
  const api = new ApiError({ kind: "server", status: 503, requestId: "web-abc-123", message: "잠시 후 다시 시도해 주세요.", details: { phone: "secret" } });
  expect(formatErrorReport({ error: api, pathname: "/messages", occurredAt })).toContain("요청 결과: server 503\n요청 ID: web-abc-123\n화면: /messages");
  expect(formatErrorReport({ error: api, pathname: "/messages", occurredAt })).not.toContain("secret");
});
