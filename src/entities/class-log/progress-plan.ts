/**
 * 수업 기록의 진도 목록과 기본값.
 *
 * class-log 계약(BE #380)의 progress는 1–500자 문자열이므로 교안·챕터 ID를 따로 저장하지 않는다.
 * 같은 목차에서 만든 표시 문자열을 그대로 저장하고, 다음 회차는 직전 기록의 문자열을 목차에서 찾아
 * 그다음 챕터를 기본값으로 채운다. 목차에서 찾지 못하면 추측하지 않고 비워 둔다.
 */
export const CLASS_LOG_PROGRESS_MAX = 500;

export type ProgressCollection = { id: string; title: string; chapters: string[] };
export type ProgressOption = { key: string; collectionId: string; collectionTitle: string; chapterNumber: number; chapterTitle: string; label: string };
export type PreviousProgress = { sessionId: string; date: string; progress: string };
export type ProgressPlan = {
  options: ProgressOption[];
  /** 직전에 기록이 있는 같은 반 회차. 이전 회차가 없거나 모두 미작성이면 null. */
  previous: PreviousProgress | null;
  /** 이번 학기 이전 회차가 있었는지. 첫 회차일 때만 첫 챕터를 채운다. */
  hasEarlierSessions: boolean;
  /** 이전 기록을 확인하지 못했으면 기본값을 채우지 않는다. */
  previousError: boolean;
};
export type ProgressSuggestion =
  | { kind: "next"; option: ProgressOption; previous: PreviousProgress }
  | { kind: "first"; option: ProgressOption }
  | { kind: "finished"; previous: PreviousProgress }
  | { kind: "unmatched"; previous: PreviousProgress }
  | { kind: "no-previous" }
  | { kind: "previous-error" }
  | { kind: "no-lessons" };

export const progressLabel = (collectionTitle: string, chapterNumber: number, chapterTitle: string) =>
  `${collectionTitle.trim()} · ${chapterNumber}강 ${chapterTitle.trim()}`.slice(0, CLASS_LOG_PROGRESS_MAX);

export function buildProgressOptions(collections: ProgressCollection[]): ProgressOption[] {
  const seen = new Set<string>();
  return collections.flatMap(collection => collection.chapters.map((chapter, index) => {
    const label = progressLabel(collection.title, index + 1, chapter);
    return { key: `${collection.id}:${index + 1}`, collectionId: collection.id, collectionTitle: collection.title.trim(), chapterNumber: index + 1, chapterTitle: chapter.trim(), label };
  })).filter(option => !seen.has(option.label) && Boolean(seen.add(option.label)));
}

export const findProgressOption = (options: ProgressOption[], progress: string) => {
  const value = progress.trim();
  return value ? options.find(option => option.label === value) ?? null : null;
};

/** 저장한 진도의 다음 챕터. 목차에 없는 진도이거나 마지막 챕터면 null. */
export const nextProgressOption = (options: ProgressOption[], progress: string) => {
  const current = findProgressOption(options, progress);
  return current ? options[options.indexOf(current) + 1] ?? null : null;
};

export function suggestProgress(plan: ProgressPlan): ProgressSuggestion {
  if (plan.options.length === 0) return { kind: "no-lessons" };
  if (plan.previousError) return { kind: "previous-error" };
  if (!plan.previous) return plan.hasEarlierSessions ? { kind: "no-previous" } : { kind: "first", option: plan.options[0] };
  const current = findProgressOption(plan.options, plan.previous.progress);
  if (!current) return { kind: "unmatched", previous: plan.previous };
  const next = plan.options[plan.options.indexOf(current) + 1];
  return next ? { kind: "next", option: next, previous: plan.previous } : { kind: "finished", previous: plan.previous };
}

export function progressSuggestionHint(suggestion: ProgressSuggestion, formatDate: (date: string) => string = date => date): string {
  switch (suggestion.kind) {
    case "next": return `지난 수업(${formatDate(suggestion.previous.date)}) 진도 다음 챕터를 채웠습니다. 다르면 고르세요.`;
    case "first": return "이 반의 첫 기록이라 교안 첫 챕터를 채웠습니다. 다르면 고르세요.";
    case "finished": return `지난 수업(${formatDate(suggestion.previous.date)})에 교안 마지막 챕터까지 기록했습니다. 오늘 진도를 고르세요.`;
    case "unmatched": return `지난 수업(${formatDate(suggestion.previous.date)}) 진도를 교안 목차에서 찾지 못해 비워 두었습니다. 오늘 진도를 고르세요.`;
    case "no-previous": return "지난 수업 기록이 없어 비워 두었습니다. 교안 순서에서 오늘 진도를 고르세요.";
    case "previous-error": return "지난 수업 기록을 확인하지 못해 비워 두었습니다. 오늘 진도를 고르세요.";
    case "no-lessons": return "이 반 과정에 연결된 게시 교안이 없어 직접 입력합니다.";
  }
}
