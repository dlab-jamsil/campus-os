export const purposeLabels = {
  MESSAGE_DRAFT: "문자 초안",
  MESSAGE_REWRITE: "문자 다듬기",
  ALIMTALK_FALLBACK: "알림톡 대체 문자",
  TEMPLATE_DRAFT: "템플릿 초안",
  FEEDBACK_DRAFT: "피드백 초안",
  REPORT_DRAFT: "리포트 초안",
  OPS_ASSISTANT: "운영 도우미",
};
export type Purpose = keyof typeof purposeLabels;
/** 이름만으로 쓰임을 알기 어려운 목적의 짧은 설명. */
export const purposeDescriptions: Partial<Record<Purpose, string>> = {
  OPS_ASSISTANT: "상단 바에서 대화로 결석 예정을 등록·취소",
};
export const purposes = Object.keys(purposeLabels) as Purpose[];
/** 이 화면이 아직 모르는 서버 목적의 라벨. 사용량 행과 허용할 용도 안내에서 쓴다. */
export const otherPurposeLabel = "기타 AI 기능";

export type AiSettings = {
  enabled: boolean;
  purposes: Purpose[];
  /** 서버가 새로 추가해 이 화면이 모르는 목적. 보이지 않지만 저장할 때 그대로 돌려보낸다. */
  otherPurposes: string[];
  dailyLimitPerAccount: number;
  monthlyBudgetMicroUsd: number;
};
