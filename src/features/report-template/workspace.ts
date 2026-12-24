import type { CreateReportTemplateInput, PublishReportTemplateInput, SaveReportTemplateDraftInput } from "../../entities/report-template/api/report-template-repository";
import type { ReportTemplateBindings, ReportTemplateDetail, ReportTemplateSummary } from "../../entities/report-template/models";
import type { CourseDefinition } from "../../entities/models";
import { isApiError, isExceptionalApiError } from "../../shared/api/api-error";
import { parseApiErrorDto, WireContractError } from "../../shared/api/wire-contract";

type Command<Input, Output> = { execute: (input: Input) => Promise<Output>; isPending: boolean; error: Error | null };
type Load = { isLoading: boolean; error: Error | null; retry: () => void };

/** What the template screens need from the app data boundary. */
export type ReportTemplateAccess = {
  query: {
    templates: Load & { data: ReportTemplateSummary[]; loaded: boolean; activate: () => void };
    detail: Load & { data: ReportTemplateDetail | null; select: (id: string | null) => void };
    bindings: Load & { data: ReportTemplateBindings | null; courses: Pick<CourseDefinition, "id" | "name" | "status">[]; activate: () => void };
  };
  commands: {
    create: Command<CreateReportTemplateInput, ReportTemplateDetail>;
    saveDraft: Command<SaveReportTemplateDraftInput & { startsNewVersion?: boolean }, ReportTemplateDetail>;
    publish: Command<PublishReportTemplateInput, ReportTemplateDetail>;
    saveBindings: Command<ReportTemplateBindings, ReportTemplateBindings>;
  };
};

export const isConflictError = (cause: unknown) => isApiError(cause) && cause.status === 409;

export function fieldErrorsOf(cause: unknown): Record<string, string> | null {
  if (!isApiError(cause) || cause.status !== 400) return null;
  try { return parseApiErrorDto(cause.details).fieldErrors; } catch { return null; }
}

/** Local explanation for failures the form can recover from; exceptional transport failures keep the shared toast. */
export function describeTemplateFailure(cause: unknown, subject: "save" | "publish" | "create" | "bindings"): string | null {
  // 서버·연결·권한·응답 형식 오류는 화면 하단 토스트가 안내한다.
  if (isExceptionalApiError(cause) || cause instanceof WireContractError) return null;
  if (!isApiError(cause)) return cause instanceof Error ? cause.message : "작업을 마치지 못했어요. 잠시 후 다시 시도해 주세요.";
  if (cause.status === 404) return subject === "bindings" ? "지정한 템플릿이나 과정을 찾지 못했어요. 목록을 다시 불러온 뒤 골라 주세요." : "템플릿을 찾지 못했어요. 목록을 다시 불러와 주세요.";
  if (cause.status === 422) return "해당 유형에서 게시한 템플릿만 지정할 수 있어요.";
  if (cause.status === 409) {
    if (subject === "bindings") return "다른 관리자가 먼저 적용 범위를 바꿨어요. 고친 내용은 남아 있어요. 다시 저장하면 지금 내용으로 바꿔요.";
    if (subject === "publish") return "다른 관리자가 먼저 이 템플릿을 바꿨어요. 최신 초안을 확인한 뒤 다시 게시해 주세요.";
    return "다른 관리자가 먼저 이 템플릿을 바꿨어요. 고친 내용은 남아 있어요. 다시 저장하면 지금 내용으로 바꿔요.";
  }
  if (cause.status === 400) {
    if (subject === "bindings") return "같은 유형과 과정을 두 번 지정했어요. 중복된 행을 정리해 주세요.";
    if (subject === "create") return "만들 수 없는 값이 있어요. 이름과 유형을 확인해 주세요.";
    return "저장할 수 없는 값이 있어요. 표시된 블록을 확인해 주세요.";
  }
  return "작업을 마치지 못했어요. 잠시 후 다시 시도해 주세요.";
}

export const formatTemplateDate = (value: string | null) => value
  ? new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(new Date(value))
  : null;
