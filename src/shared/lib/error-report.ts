import { ApiError } from "../api/api-error";
import { WireContractError } from "../api/wire-contract";

/** Short error summary an operator can paste into a report. No stack, query, hash, response values or personal data. */
export const ERROR_REPORT_MESSAGE_LIMIT = 200;

const redactions: [RegExp, string][] = [
  [/\beyJ[\w-]+\.[\w-]+(?:\.[\w-]+)?/g, "(비공개)"],
  [/\b(token|key|secret|password|code|auth\w*)\s*[:=]\s*[^\s&,;]+/gi, "$1=(비공개)"],
  [/[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g, "(이메일)"],
  [/\+?\d[\d\s.-]{7,}\d/g, "(번호)"],
  [/[A-Za-z0-9_-]{24,}/g, "(비공개)"],
];

export type ErrorReportInput = { error: unknown; pathname: string; occurredAt: Date; build?: string };

const clip = (text: string, limit = ERROR_REPORT_MESSAGE_LIMIT) => text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
const errorName = (error: unknown) => error instanceof Error ? error.name.replace(/[^\w.$-]/g, "").slice(0, 60) || "Error" : "NonErrorValue";

export const errorMessageSummary = (error: unknown) => {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const firstLine = raw.split(/\r?\n/, 1)[0]?.trim() ?? "";
  return clip(redactions.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), firstLine)) || "(메시지 없음)";
};

export function formatErrorReport({ error, pathname, occurredAt, build }: ErrorReportInput) {
  const lines = [`오류: ${errorName(error)}`, `메시지: ${errorMessageSummary(error)}`];
  // Contract errors name the rejected field and the expected shape, never the received value.
  if (error instanceof WireContractError) lines.push(`응답 위치: ${clip(error.path.replace(/[^\w.[\]$-]/g, "?"))}`, `기대 형식: ${clip(error.expected.replace(/[\r\n]+/g, " "))}`);
  if (error instanceof ApiError) {
    lines.push(`요청 결과: ${[error.kind, error.status].filter(item => item !== undefined).join(" ")}`);
    if (error.requestId && /^[\w-]{1,80}$/.test(error.requestId)) lines.push(`요청 ID: ${error.requestId}`);
  }
  // pathname only; query strings and hashes can carry tokens.
  lines.push(`화면: ${pathname.split(/[?#]/, 1)[0] || "/"}`, `시각: ${occurredAt.toISOString()}`);
  if (build?.trim()) lines.push(`빌드: ${build.trim().slice(0, 40)}`);
  return lines.join("\n");
}
