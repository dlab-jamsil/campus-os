export const purposeLabels = {
  MESSAGE_DRAFT: "문자 초안",
  MESSAGE_REWRITE: "문자 다듬기",
  ALIMTALK_FALLBACK: "알림톡 대체 문자",
  TEMPLATE_DRAFT: "템플릿 초안",
  FEEDBACK_DRAFT: "피드백 초안",
  REPORT_DRAFT: "리포트 초안",
};
export type Purpose = keyof typeof purposeLabels;
export const purposes = Object.keys(purposeLabels) as Purpose[];

export type AiSettings = {
  enabled: boolean;
  purposes: Purpose[];
  dailyLimitPerAccount: number;
  monthlyBudgetMicroUsd: number;
};
