import { asId } from "../../shared/api/wire-contract";
import { isApiError } from "../../shared/api/api-error";
import type { ReportTemplateSection } from "../report-template/models";
import type { EditorBlock, ReportDocument, ReportFieldError } from "./block-models";

export const reportTextLimit = 3000;
export const reportItemTextLimit = 1000;
export const reportReasonLimit = 500;
export const reportItemLimit = 30;
export const reportAchievementLimit = 20;
export const reportExtraLimit = 10;

/** 서버가 가린 이름·연락처 표식이나 되돌리지 못한 변수. 보호자에게 그대로 공개하면 안 된다. */
export const maskTokenPattern = /\[(?:다른 학생|이름|선생님|연락처|이메일|주민등록번호)\]|\{\{[^{}]*\}\}/;
/** 보호자에게 보이는 서술형 블록에 가림 표식이 남아 있는지. 숨긴 블록과 내부 메모는 보지 않는다. */
export function blockHasMaskToken(block: EditorBlock) {
  if (block.hidden) return false;
  if (block.type === "TEXT") return maskTokenPattern.test(block.value.text);
  if (block.type === "STRENGTHS") return block.value.items.some(item => maskTokenPattern.test(item.text));
  if (block.type === "IMPROVEMENTS") return block.value.items.some(item => maskTokenPattern.test(item.issue) || maskTokenPattern.test(item.remedy));
  return false;
}

const reason = (value: string) => value.trim() ? value : null;
const num = (id: string) => asId(Number(id), "id");

/** Request body value for one block. Server-computed fields (auto, attainment, goals, source) are never sent. */
function wireValue(block: EditorBlock): Record<string, unknown> {
  switch (block.type) {
    case "TEXT": case "INTERNAL_NOTE": case "CLASS_INTRO": return { text: block.value.text };
    case "GOAL_LIST": return { studentNote: block.value.studentNote };
    case "GOAL_SCORES": return { items: block.value.items.map(item => ({ goalKey: item.goalKey, value: item.value, reason: reason(item.reason), comment: item.comment })) };
    case "METRICS": return { items: block.value.items.map(item => ({ metric: item.metric, value: item.value, reason: reason(item.reason) })) };
    case "STRENGTHS": return { items: block.value.items.map(item => ({ goalKey: item.goalKey, text: item.text })) };
    case "IMPROVEMENTS": return { items: block.value.items.map(item => ({ goalKey: item.goalKey, issue: item.issue, remedy: item.remedy })) };
    case "ACHIEVEMENTS": return { works: block.value.works.map(num), certifications: block.value.certifications.map(num), contests: block.value.contests.map(num), extra: block.value.extra.map(item => ({ title: item.title, description: item.description })) };
    case "ATTENDANCE": return {};
    case "UNKNOWN": return (block.value.raw.value ?? {}) as Record<string, unknown>;
  }
}

export function serializeReportBlocks(blocks: EditorBlock[]) {
  return blocks.map(block => ({ key: block.key, hidden: block.hidden, value: wireValue(block) }));
}

/** Copies refreshed suggestions into the local draft without touching what the instructor typed. */
export function mergeReportSuggestions(local: EditorBlock[], fresh: ReportDocument): EditorBlock[] {
  return local.map(block => {
    const server = fresh.blocks.find(item => item.key === block.key);
    if (block.type === "GOAL_SCORES" && server?.type === "GOAL_SCORES") return { ...block, value: { attainment: server.value.attainment, items: block.value.items.map(item => ({ ...item, auto: server.value.items.find(next => next.goalKey === item.goalKey)?.auto ?? null })) } };
    if (block.type === "METRICS" && server?.type === "METRICS") return { ...block, value: { items: block.value.items.map(item => ({ ...item, auto: server.value.items.find(next => next.metric === item.metric)?.auto ?? null })) } };
    return block;
  });
}

const tooLong = (value: string, max: number) => value.trim().length > max;
const differsFromAuto = (item: { value: number | null; reason: string; auto: { value: number } | null }) => item.auto !== null && item.value !== null && item.value !== item.auto.value && !item.reason.trim();

/** Checks that mirror the server's save rules so the instructor sees them on the block before a request. */
export function validateReportBlocks(blocks: EditorBlock[], sections: ReportTemplateSection[], levelsOf: (goalKey: string) => number): ReportFieldError[] {
  const errors: ReportFieldError[] = [];
  const add = (blockIndex: number, field: string, message: string) => errors.push({ blockIndex, field, message, scope: "block" });
  blocks.forEach((block, i) => {
    const section = sections.find(item => item.key === block.key);
    switch (block.type) {
      case "TEXT": case "INTERNAL_NOTE": case "CLASS_INTRO": {
        const max = block.type === "TEXT" ? section?.config.maxLength ?? reportTextLimit : reportTextLimit;
        if (tooLong(block.value.text, max)) add(i, "text", `${max.toLocaleString("ko-KR")}자 이하로 입력해 주세요.`);
        break;
      }
      case "GOAL_LIST": if (tooLong(block.value.studentNote, reportItemTextLimit)) add(i, "studentNote", "1,000자 이하로 입력해 주세요."); break;
      case "GOAL_SCORES": block.value.items.forEach((item, j) => {
        const rubric = section?.config.scale !== "PERCENT", max = rubric ? levelsOf(item.goalKey) : 100, min = rubric ? 1 : 0;
        if (item.value !== null && (item.value < min || item.value > max)) add(i, `items[${j}].value`, `${min}~${max} 사이로 정해 주세요.`);
        if (differsFromAuto(item)) add(i, `items[${j}].reason`, "자동 제안값과 다르게 정한 사유를 입력해 주세요.");
        if (tooLong(item.reason, reportReasonLimit)) add(i, `items[${j}].reason`, "사유는 500자 이하로 입력해 주세요.");
        if (tooLong(item.comment, reportItemTextLimit)) add(i, `items[${j}].comment`, "1,000자 이하로 입력해 주세요.");
      }); break;
      case "METRICS": block.value.items.forEach((item, j) => {
        const max = item.metric === "WORK_COUNT" ? 1000 : 100;
        if (item.value !== null && (item.value < 0 || item.value > max)) add(i, `items[${j}].value`, `0~${max} 사이로 입력해 주세요.`);
        if (differsFromAuto(item)) add(i, `items[${j}].reason`, "자동 제안값과 다르게 정한 사유를 입력해 주세요.");
        if (tooLong(item.reason, reportReasonLimit)) add(i, `items[${j}].reason`, "사유는 500자 이하로 입력해 주세요.");
      }); break;
      case "STRENGTHS": block.value.items.forEach((item, j) => {
        if (!item.text.trim()) add(i, `items[${j}].text`, "내용을 입력해 주세요.");
        else if (tooLong(item.text, reportItemTextLimit)) add(i, `items[${j}].text`, "1,000자 이하로 입력해 주세요.");
      }); break;
      case "IMPROVEMENTS": block.value.items.forEach((item, j) => {
        if (!item.issue.trim()) add(i, `items[${j}].issue`, "보완할 점을 입력해 주세요.");
        if (!item.remedy.trim()) add(i, `items[${j}].remedy`, "보완 방법을 입력해 주세요.");
        if (tooLong(item.issue, reportItemTextLimit) || tooLong(item.remedy, reportItemTextLimit)) add(i, `items[${j}].issue`, "1,000자 이하로 입력해 주세요.");
      }); break;
      case "ACHIEVEMENTS": block.value.extra.forEach((item, j) => {
        if (!item.title.trim()) add(i, `extra[${j}].title`, "제목을 입력해 주세요.");
        else if (tooLong(item.title, 100)) add(i, `extra[${j}].title`, "제목은 100자 이하로 입력해 주세요.");
        if (tooLong(item.description, reportReasonLimit)) add(i, `extra[${j}].description`, "설명은 500자 이하로 입력해 주세요.");
      }); break;
      default: break;
    }
  });
  return errors;
}

const codeMessages: Record<string, string> = {
  PORTAL_REPORT_TEMPLATE_REQUIRED: "이 유형에 게시된 리포트 양식이 없어요. 관리자가 양식을 게시하면 양식으로 작성할 수 있어요.",
  PORTAL_REPORT_INVALID_TEMPLATE: "고를 수 없는 리포트 양식이에요. 화면을 새로 고친 뒤 다시 시도해 주세요.",
  PORTAL_REPORT_GOAL_PLAN_REQUIRED: "수업 학기 학습 목표를 먼저 확정해 주세요. 이 양식은 확정된 목표로 리포트를 만들어요.",
  PORTAL_REPORT_PASS_LEVEL_EXCEEDS_LEVELS: "양식의 도달 기준보다 채점 단계가 적은 목표가 있어요. 수업 학기 학습 목표를 확인해 주세요.",
  PORTAL_REPORT_PERIOD_INVALID: "집계 기간은 학기 안에서 오늘까지, 시작일이 종료일보다 앞서게 정해 주세요.",
  PORTAL_REPORT_SCHEMA_MISMATCH: "리포트 형식이 바뀌었어요. 최신 리포트를 다시 불러와 주세요.",
  PORTAL_REPORT_REVIEW_REQUIRED: "이 유형은 관리자 검토를 마친 뒤 공개할 수 있어요.",
  PORTAL_REPORT_INVALID_STATUS: "반려된 리포트는 내용을 고쳐 저장한 뒤 공개할 수 있어요.",
  REFERENCE_NOT_FOUND: "고를 수 없는 성과가 있어요. 성과 선택을 확인해 주세요.",
};

export type ReportRequestError = { status: number | undefined; code: string; message: string; field: ReportFieldError | null };

/** Splits `blocks[2].value.items[0].remedy: 메시지` into the block it belongs to. */
export function parseReportFieldMessage(raw: string): ReportFieldError | null {
  const separator = raw.indexOf(": ");
  if (separator < 0) return null;
  const path = raw.slice(0, separator), message = raw.slice(separator + 2);
  const block = /^blocks\[(\d+)\](?:\.value)?\.?(.*)$/.exec(path);
  if (block) return { blockIndex: Number(block[1]), field: block[2], message, scope: "block" };
  if (path === "period" || path.startsWith("period.")) return { blockIndex: null, field: path, message, scope: "period" };
  if (path === "blocks") return { blockIndex: null, field: "", message, scope: "report" };
  return null;
}

export function reportRequestError(cause: unknown): ReportRequestError {
  const status = isApiError(cause) ? cause.status : undefined;
  const details = isApiError(cause) && cause.details && typeof cause.details === "object" ? cause.details as Record<string, unknown> : {};
  const code = typeof details.code === "string" ? details.code : "";
  const serverMessage = typeof details.message === "string" ? details.message : "";
  const field = code === "PORTAL_REPORT_INVALID_CONTENT" || code === "PORTAL_REPORT_INCOMPLETE" ? parseReportFieldMessage(serverMessage) : null;
  const message = codeMessages[code]
    ?? (code === "PORTAL_REPORT_INCOMPLETE" ? "필수 섹션을 채운 뒤 공개해 주세요. 표시한 섹션을 확인해 주세요."
      : code === "PORTAL_REPORT_INVALID_CONTENT" ? "표시한 섹션을 고친 뒤 다시 저장해 주세요."
        : status === 409 ? "다른 곳에서 먼저 바꾼 리포트가 있어요."
          : status === 403 || status === 404 ? "담당 수강의 리포트만 작성할 수 있어요."
            : "요청을 완료하지 못했어요. 입력은 그대로 있어요. 잠시 뒤 다시 시도해 주세요.");
  return { status, code, message, field };
}
