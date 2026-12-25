import type { AssistantActionStatus, AssistantFailure, AssistantNotice } from "../../entities/assistant/models";

/** 패널·진입 버튼·캠퍼스 설정 목적이 함께 쓰는 이름. */
export const assistantName = "운영 도우미";

export const noticeCopy: Record<AssistantNotice, string> = {
  NUMERIC_ID_MASKED: "숫자 ID는 가리고 보냈어요. 학생 이름으로 요청해 주세요.",
  CONTACT_REDACTED: "연락처는 가리고 보냈어요.",
};

/** 카드에 붙는 상태 배지. 확인 대기 카드에는 배지를 달지 않는다. */
export const actionStatusLabel: Record<Exclude<AssistantActionStatus, "PROPOSED">, string> = {
  EXECUTED: "완료",
  CANCELLED: "취소함",
  EXPIRED: "만료",
  STALE: "다시 확인 필요",
  FAILED: "실패",
  UNKNOWN: "확인 필요",
};

/** 확인이 실패한 이유. 서버 오류 코드로 고르고, 모르는 코드는 출결 화면 확인으로 안내한다. */
const failedCopy: Record<string, string> = {
  PLANNED_ABSENCE_SESSION_CANCELLED: "휴강한 수업이라 결석 예정을 등록하지 못했어요.",
  PLANNED_ABSENCE_SESSION_PAST: "지난 수업이라 결석 예정을 등록하지 못했어요.",
  PLANNED_ABSENCE_ATTENDANCE_RECORDED: "출결이 이미 기록된 수업이라 결석 예정을 등록하지 못했어요.",
  PLANNED_ABSENCE_VERSION_CONFLICT: "결석 예정이 그사이 바뀌었어요. 출결 화면에서 확인해 주세요.",
  PLANNED_ABSENCE_NOT_ACTIVE: "이미 취소됐거나 출결로 바뀐 결석 예정이에요.",
  HISTORICAL_SEMESTER_READ_ONLY: "이전 학기 기록은 바꿀 수 없어요. 관리자에게 요청해 주세요.",
  FORBIDDEN: "이 학생의 출결을 바꿀 권한이 없어요.",
  NOT_FOUND: "이 수업 명단에서 학생을 찾지 못했어요.",
};
export const actionFailedMessage = (code: string | null) => (code && failedCopy[code]) ?? "처리하지 못했어요. 출결 화면에서 상태를 확인해 주세요.";

/** 확인·취소 요청 자체가 실패했을 때. 카드 안에서 안내하고 카드는 그대로 둔다. */
export function actionRequestFailure(failure: AssistantFailure): string {
  switch (failure.kind) {
    case "action-forbidden": return "이 요청을 확인할 권한이 없어요.";
    case "action-not-found": return "요청을 찾지 못했어요. 다시 요청해 주세요.";
    case "action-resolved": return "이미 처리된 요청이에요. 아래 상태를 확인해 주세요.";
    case "confirm-retry": return "다른 변경과 겹쳐 처리하지 못했어요. 한 번 더 눌러 주세요.";
    case "timeout": return "응답이 늦어요. 출결 화면에서 등록됐는지 먼저 확인해 주세요.";
    case "network": return "연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.";
    default: return "처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  }
}

/** 메시지를 보내지 못했을 때. 입력은 대화에 남아 있어 다시 보낼 수 있다. */
export function messageFailure(failure: AssistantFailure | null): string {
  switch (failure?.kind) {
    case "turn-in-progress": return "앞의 요청을 아직 처리하고 있어요. 잠시 뒤 다시 보내 주세요.";
    case "choice-stale": return "그사이 후보가 바뀌었어요. 학생 이름을 다시 입력해 주세요.";
    case "conversation-gone": return "대화 보관 기간이 지났어요. 다시 보내면 새 대화로 시작해요.";
    case "invalid-message": return "보낼 수 없는 내용이에요. 1,000자 안으로 다시 써 주세요.";
    case "disabled": return "운영 도우미가 꺼져 있어요. 출결 화면에서 처리해 주세요.";
    case "forbidden": return "이 계정은 운영 도우미를 쓸 수 없어요.";
    case "notice-required": return "아래 안내를 확인한 뒤 다시 보내 주세요.";
    case "timeout": return "응답이 늦어 기다리지 않았어요. 다시 보내도 같은 요청은 한 번만 처리돼요.";
    case "network": return "연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 보내 주세요.";
    default: return "보내지 못했어요. 잠시 뒤 다시 보내 주세요.";
  }
}

