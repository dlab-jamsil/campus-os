import { reportItemLimit, reportItemTextLimit, reportTextLimit } from "../../entities/portal-report/block-content";
import type { BlockOf, EditorBlock } from "../../entities/portal-report/block-models";
import type { AiAssistFailure, ReportDraftKind, ReportDraftSource, ReportDraftViolation, ReportDraftWarning } from "../../entities/ai-assist/models";
import type { ReportTemplateSection } from "../../entities/report-template/models";
import { failureMessage } from "./message-assist-copy";

/** 서버가 초안을 만드는 서술형 블록. 숫자·참조로 채우는 블록, 수업 소개, 내부 메모에는 버튼을 두지 않는다. */
type TextBlock = Omit<BlockOf<"TEXT" | "INTERNAL_NOTE">, "type"> & { type: "TEXT" };
export type DraftableBlock = TextBlock | BlockOf<"STRENGTHS"> | BlockOf<"IMPROVEMENTS">;
export const isDraftable = (block: EditorBlock, section: ReportTemplateSection | undefined): block is DraftableBlock =>
  (block.type === "TEXT" || block.type === "STRENGTHS" || block.type === "IMPROVEMENTS") && section?.type === block.type;

export const sourceLabels: Record<ReportDraftSource | "TEACHER_NOTE", string> = {
  CLASS_LOG: "수업 기록 진도",
  STUDENT_NOTE: "학생 메모",
  ATTENDANCE: "출결",
  ASSESSMENT: "진단 결과",
  GOAL_PROGRESS: "학습 목표 진도",
  TEACHER_NOTE: "선생님 메모",
};
export const sourceHints: Record<ReportDraftSource, string> = {
  CLASS_LOG: "회차별 진도(최근 40회)",
  STUDENT_NOTE: "학생 기록의 메모(최근 20건)",
  ATTENDANCE: "정규 회차 출결 횟수",
  ASSESSMENT: "진단 응시 수와 평균",
  GOAL_PROGRESS: "교안 진도율과 목표별 완료율",
};
export const defaultSources: ReportDraftSource[] = ["CLASS_LOG", "STUDENT_NOTE", "ATTENDANCE", "GOAL_PROGRESS"];

export const reportWarningLabels: Record<ReportDraftWarning, string> = {
  NUMBER_NOT_IN_SOURCE: "이 중 보낸 자료에 없는 숫자가 있어요. 맞는지 확인해 주세요.",
  MASK_TOKEN_REMAINING: "[다른 학생] 같은 가림 표시가 남아 있어요. 넣은 뒤 고쳐 주세요.",
};
const violationLabels: Record<ReportDraftViolation, string> = {
  EMPTY: "초안이 비어 있었어요",
  TOO_LONG: "글자 수 제한을 넘었어요",
  PERSONAL_DATA: "연락처처럼 보이는 내용이 있었어요",
  URL_NOT_IN_SOURCE: "자료에 없는 주소가 있었어요",
  ADVERTISING: "광고처럼 보이는 표현이 있었어요",
  BANNED_TERM: "보호자에게 보낼 수 없는 표현이 있었어요",
  OTHER: "검토 기준을 통과하지 못했어요",
};
export const omittedMessage = (violations: ReportDraftViolation[]) => {
  const reasons = [...new Set(violations.length ? violations : ["OTHER" as const])].map(item => violationLabels[item]).join(", ");
  return `이 블록 초안은 넣을 수 없어요(${reasons}). 자료나 메모를 바꿔 다시 만들거나 직접 써 주세요.`;
};
export const kindNotes: Record<ReportDraftKind, string | null> = {
  TEXT: null,
  STRENGTH: "잘한 점 항목 하나로 넣어요.",
  IMPROVEMENT: "지도 방법 초안이에요. 넣은 뒤 보완할 점을 직접 적어 주세요.",
};

const kept = "작성한 내용은 그대로 있어요.";
/** 리포트 초안 실패 안내. 공통 안내를 쓰고 리포트에만 있는 경우와 입력 규칙만 바꾼다. */
export function reportFailureMessage(failure: AiAssistFailure) {
  switch (failure.kind) {
    case "report-not-found": return "이 학생의 리포트 자료를 찾을 수 없어요. 담당 수업인지 확인해 주세요.";
    case "block-not-draftable": return "이 블록은 초안을 만들 수 없어요. 직접 작성해 주세요.";
    case "source-empty": return `고른 자료가 이 기간에 없어요. 다른 자료를 고르거나 선생님 메모를 적어 주세요. ${kept}`;
    case "invalid-request": return `보낼 내용을 확인해 주세요. 선생님 메모는 1,500자까지 보낼 수 있어요. ${kept}`;
    case "output-rejected": return `초안을 만들지 못했어요. 자료나 메모를 바꿔 다시 시도하거나 직접 작성해 주세요. ${kept}`;
    default: return failureMessage(failure);
  }
}
export const blocksReportRetry = (failure: AiAssistFailure) =>
  ["disabled", "invalid-budget", "daily-limit", "budget-exhausted", "forbidden", "report-not-found", "block-not-draftable"].includes(failure.kind);

/** 저장 검증과 같은 UTF-16 길이 상한. 본문 블록은 양식의 `maxLength`, 항목은 항목 하나의 상한이다. */
export const draftLimit = (block: DraftableBlock, section: ReportTemplateSection | undefined) =>
  block.type === "TEXT" ? section?.config.maxLength ?? reportTextLimit : reportItemTextLimit;
const itemMax = (section: ReportTemplateSection | undefined) => Math.min(section?.config.max ?? reportItemLimit, reportItemLimit);

/** 바꾸기 전에 확인할 이미 쓴 내용(주격 조사 포함). 항목 블록은 내용이 있는 항목 수로 센다. */
export function writtenSummary(block: DraftableBlock): string | null {
  if (block.type === "TEXT") return block.value.text.trim() ? "지금 쓴 내용이" : null;
  // 관련 목표만 고른 항목도 작성한 것으로 센다(바꾸면 목표 선택이 사라진다).
  const filled = block.type === "STRENGTHS"
    ? block.value.items.filter(item => item.text.trim() || item.goalKey).length
    : block.value.items.filter(item => item.issue.trim() || item.remedy.trim() || item.goalKey).length;
  return filled ? `지금 적은 항목 ${filled}개가` : null;
}

export type ApplyMode = "replace" | "append";
/** 넣을 수 없는 이유. 없으면 null이다. */
export function applyProblem(block: DraftableBlock, section: ReportTemplateSection | undefined, text: string, mode: ApplyMode): string | null {
  const limit = draftLimit(block, section);
  if (!text.trim()) return "넣을 초안이 비어 있어요.";
  if (text.length > limit) return `${limit.toLocaleString("ko-KR")}자를 넘어 넣을 수 없어요. 줄여 주세요.`;
  if (mode === "append" && block.type === "TEXT" && block.value.text.trim() && `${block.value.text.trimEnd()}\n\n${text}`.length > limit)
    return `덧붙이면 ${limit.toLocaleString("ko-KR")}자를 넘어요. 바꾸거나 줄여 주세요.`;
  if (mode === "append" && block.type !== "TEXT" && block.value.items.length >= itemMax(section)) return `항목은 ${itemMax(section)}개까지 적을 수 있어요.`;
  return null;
}

/** 초안을 블록에 넣은 새 값. 저장하지 않으며, 작성기의 저장 흐름이 그대로 서버 검증을 거친다. */
export function applyDraft(block: DraftableBlock, text: string, mode: ApplyMode): DraftableBlock {
  if (block.type === "TEXT") {
    const current = block.value.text.trimEnd();
    return { ...block, value: { text: mode === "append" && current ? `${current}\n\n${text}` : text } };
  }
  if (block.type === "STRENGTHS") {
    const item = { goalKey: null, text };
    return { ...block, value: { items: mode === "append" ? [...block.value.items, item] : [item] } };
  }
  const item = { goalKey: null, issue: "", remedy: text };
  return { ...block, value: { items: mode === "append" ? [...block.value.items, item] : [item] } };
}

/** 숫자 경고가 있을 때 초안에 나온 숫자(서버는 어느 숫자인지 알려 주지 않는다). 같은 값은 한 번만 보여 준다. */
const NUMBER_SHOWN = 8;
export const numbersIn = (text: string) => {
  const all = [...new Set(text.match(/\d+(?:[.,]\d+)?%?/g) ?? [])];
  return { shown: all.slice(0, NUMBER_SHOWN), more: Math.max(0, all.length - NUMBER_SHOWN) };
};
