export const lifecycleStatusLabels = { ACTIVE: "재원", WAITING: "대기", PAUSED: "휴원", WITHDRAWN: "퇴원" };
export const periodStateLabels = { SCHEDULED: "예약", ACTIVE: "적용 중", COMPLETED: "완료", CANCELLED: "예약 취소", BLOCKED: "복귀 확인 필요" };
export const lifecycleActionLabels = { SCHEDULED: "상태 변경 예약", STARTED: "상태 적용", CANCELLED: "예약 취소", RETURN_BLOCKED: "자동 복귀 보류", WITHDRAWN: "퇴원으로 휴원 종료", RETURNED: "휴원 복귀", REACTIVATED: "재등록" };
export const lifecycleFailureLabels = {
  CLASS_CANCELLED: "기존 반이 폐강되었습니다. 복귀할 반을 선택해 주세요.", SEMESTER_DELETED: "기존 학기가 삭제되었습니다. 복귀할 반을 선택해 주세요.",
  SEMESTER_ENDED: "기존 학기가 끝났습니다. 복귀할 반을 선택해 주세요.", ENROLLMENT_ENDED: "기존 수강이 종료되었습니다. 복귀할 반을 선택해 주세요.",
  ENROLLMENT_ALREADY_TRANSFERRED: "이미 다른 반으로 이동한 수강입니다. 현재 배정을 확인해 주세요.", ENROLLMENT_ALREADY_ACTIVE: "이미 재원 중인 수강이 있습니다. 현재 배정을 확인해 주세요.",
  ENROLLMENT_TIME_CONFLICT: "다른 수강과 시간이 겹칩니다. 복귀할 반을 변경해 주세요.", STUDENT_WITHDRAWN: "퇴원 상태입니다. 최신 재원 상태를 확인해 주세요.",
};
