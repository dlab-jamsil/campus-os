import type { LeadStatus } from "../../entities/counseling/api/counseling-repository";

export const counselingStatusLabels: Record<LeadStatus, string> = {
  NEW: "신규 문의",
  TRIAL_SCHEDULED: "체험 예정",
  FOLLOW_UP: "후속 연락",
  CONVERTED: "등록 전환",
  ON_HOLD: "보류",
  CLOSED: "종료",
};

export const counselingStatuses = Object.entries(counselingStatusLabels) as Array<[LeadStatus, string]>;

// 화면 표시용 업무 열. 서버 상태 6개는 그대로 유지하고, 보드에서만 시안의 4개 열로 묶는다.
// 종료(CLOSED)는 열에 넣지 않고 보드 아래 접힌 "종료 n건" 영역에 따로 보여 준다.
export type CounselingLaneId = "inquiry" | "trial" | "converted" | "hold";
export type CounselingLane = { id: CounselingLaneId; label: string; statuses: LeadStatus[]; scope: string; empty: string };
export const counselingLanes: CounselingLane[] = [
  { id: "inquiry", label: "신규 문의", statuses: ["NEW", "FOLLOW_UP"], scope: "신규 문의·후속 연락", empty: "새 문의나 다시 연락할 상담이 없습니다." },
  { id: "trial", label: "체험 예정", statuses: ["TRIAL_SCHEDULED"], scope: "체험 일정 확정", empty: "체험 수업이 잡힌 상담이 없습니다." },
  { id: "converted", label: "등록 전환", statuses: ["CONVERTED"], scope: "학생 등록 완료", empty: "등록 전환한 상담이 없습니다." },
  { id: "hold", label: "보류", statuses: ["ON_HOLD"], scope: "잠시 멈춘 상담", empty: "보류한 상담이 없습니다." },
];
export const closedCounselingStatus: LeadStatus = "CLOSED";
export const counselingFitLabels = { HIGH: "수업 적합도 높음", MEDIUM: "수업 적합도 보통", LOW: "수업 적합도 낮음" } as const;

export const formatCounselingDate = (value: string | null) => value
  ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "미정";

export type CounselingTab = "active" | "converted" | "hold" | "closed";
export const counselingTabs: Array<{ value: CounselingTab; label: string }> = [
  { value: "active", label: "진행 중" },
  { value: "converted", label: "등록 전환" },
  { value: "hold", label: "보류" },
  { value: "closed", label: "종료" },
];

export function counselingTabOf(status: LeadStatus): CounselingTab {
  switch (status) {
    case "CONVERTED": return "converted";
    case "ON_HOLD": return "hold";
    case "CLOSED": return "closed";
    default: return "active";
  }
}

export const shortDate = (value?: string | null) => value
  ? new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).format(new Date(value))
  : "미정";
