import type { StudentCertificationInput } from "./api/student-certification-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";

type Dates = Pick<StudentCertificationInput, "status" | "targetDate" | "acquiredAt">;

export function withCertificationStatus<T extends Dates>(draft: T, status: Dates["status"]) {
  if (draft.status === status) return draft;
  return {
    ...draft, status,
    targetDate: status === "PREPARING" ? draft.targetDate ?? getKoreaDateTimeParts().date : draft.targetDate,
    acquiredAt: status === "ACQUIRED" ? draft.acquiredAt ?? getKoreaDateTimeParts().date : draft.acquiredAt,
  };
}

// 숨겨진 입력의 기본값은 보내지 않고, 이미 저장된 목표일은 이력으로 남긴다.
export function certificationDates(draft: Dates, originalTarget: string | null = null) {
  return {
    targetDate: draft.status === "PREPARING" ? draft.targetDate : originalTarget,
    acquiredAt: draft.status === "ACQUIRED" ? draft.acquiredAt : null,
  };
}
