import { expect, test } from "@playwright/test";
import { getDataRequirements } from "../../src/app/data-requirements";
import type { TeacherPermissions } from "../../src/entities/models";

const noPermissions: TeacherPermissions = {
  attendanceManage: false,
  feedbackWrite: false,
  materialsEdit: false,
  scheduleEdit: false,
  studentRecords: false,
};

const activeDomains = (requirements: ReturnType<typeof getDataRequirements>) => Object.entries(requirements)
  .filter(([, active]) => active)
  .map(([domain]) => domain);

test.describe("경로별 데이터 활성화", () => {
  test("자격증 편집 화면은 연결할 과정 목록도 조회한다", () => {
    expect(activeDomains(getDataRequirements("certifications", "admin", noPermissions))).toEqual([
      "certifications",
      "curriculum",
    ]);
  });

  for (const studentRecords of [true, false]) {
    test(`강사 대시보드는 학생 기록 권한 ${studentRecords ? "허용" : "차단"}에 따라 작품 조회를 활성화한다`, () => {
      const requirements = getDataRequirements("dashboard", "teacher", {
        ...noPermissions,
        attendanceManage: true,
        feedbackWrite: true,
        studentRecords,
      });
      expect(requirements.portfolio).toBe(studentRecords);
      expect(activeDomains(requirements)).toEqual([
        ...(studentRecords ? ["portfolio"] : []),
        "attendance",
        "dashboard",
        "feedback",
        ...(studentRecords ? ["operations"] : []),
        "schedule",
      ]);
    });
  }

  for (const role of ["admin", "staff"] as const) {
    test(`운영 홈은 공통 데이터를 조회하고 작품 검토는 관리자에게만 활성화한다 (${role})`, () => {
      expect(activeDomains(getDataRequirements("dashboard", role, noPermissions))).toEqual([
        ...(role === "admin" ? ["portfolio"] : []),
        "attendance",
        "dashboard",
        "operations",
        "schedule",
      ]);
    });
  }

  test("학생 진단 테스트는 작성자 전용 과정과 학생 목록을 요청하지 않는다", () => {
    expect(activeDomains(getDataRequirements("testing", "student", noPermissions))).toEqual([
      "testing",
    ]);
  });
});
