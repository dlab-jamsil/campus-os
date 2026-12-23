// 보호자가 미리 알린 결석(BE #504). 출결 상태가 아니며 당일 직원이 결석을 확정할 때 근거로 본다.
// 등록·취소만으로는 출결 행, 보강 건, 결석 알림이 생기지 않는다.

export const defaultPlannedAbsenceReason = "보호자 사전 연락";
export const plannedAbsenceReasonMaxLength = 500;

/** 오늘 출결 행에 붙는 ACTIVE 결석 예정. `version`은 취소 요청에 그대로 보낸다. */
export type AttendancePlannedAbsence = {
  id: string;
  reason: string;
  createdByName: string;
  version: number;
};

export const plannedAbsenceStatusValues = ["ACTIVE", "APPLIED", "CANCELLED", "ATTENDED"] as const;
export type PlannedAbsenceStatus = (typeof plannedAbsenceStatusValues)[number];

export type PlannedAbsence = AttendancePlannedAbsence & {
  enrollmentId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  status: PlannedAbsenceStatus;
  session: { date: string; startsAt: string; courseName: string };
};

/** 결석 예정은 오늘 이후 회차에 출결이 기록되기 전까지만 등록할 수 있다. */
export const canPlanAbsence = (sessionDate: string, today: string, status: string) =>
  sessionDate >= today && status === "미도착";
