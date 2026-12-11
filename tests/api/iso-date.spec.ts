import { expect, test } from "@playwright/test";
import { asIsoDate } from "../../src/shared/api/wire-contract";

test("ISO 연도는 1~99년도 그대로 검증하고 잘못된 날짜는 거부한다", () => {
  for (const date of ["0001-01-01", "0099-12-31", "0004-02-29", "2000-02-29", "2026-09-12"]) expect(asIsoDate(date, "date")).toBe(date);
  for (const date of ["0001-02-29", "0100-02-29", "2026-02-30", "2026-13-01", "2026-00-01", "26-09-12"]) expect(() => asIsoDate(date, "date")).toThrow();
});
