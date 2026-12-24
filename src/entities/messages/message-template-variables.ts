export function templateVariablePattern(alimtalk: boolean) {
  return alimtalk ? /#\{([^{}#\s]{1,30})\}|\[\*(?:이름|[1-8])\*\]/g : /\{\{([a-zA-Z0-9_]+)\}\}/g;
}

export function templateVariableNames(alimtalk: boolean, ...sources: string[]) {
  const names = sources.flatMap(source =>
    Array.from(source.matchAll(templateVariablePattern(alimtalk)), match => match[1] ?? match[0]));
  return [...new Set(names)];
}

export function validAlimtalkSyntax(source: string) {
  const remainder = source.replace(templateVariablePattern(true), "");
  return !remainder.includes("[*") && !remainder.includes("#{") && !remainder.includes("{{")
    && !(source.includes("[*") && source.includes("#{"));
}

export function variableValue(values: Record<string, string> | undefined, name: string) {
  return values && Object.prototype.hasOwnProperty.call(values, name) ? values[name] : "";
}

export const automaticVariableNames = ["student", "guardian", "학생이름", "보호자이름"];

export const studentFieldLabels = {
  STUDENT_NAME: "학생 이름",
  GUARDIAN_NAME: "보호자 이름",
  SEMESTER_NAME: "학기 이름",
  CLASS_NAME: "수업 이름",
  PARENT_CODE: "보호자 확인번호 (공통 버튼)",
  // 학습 내용 미리보기는 리포트 안내에 넣지 않는다(BE #542, 422 MESSAGE_REPORT_PREVIEW_NOT_ALLOWED). 이전에 저장한 연결을 알아보도록 이름만 남긴다.
  FEEDBACK_PREVIEW: "학습 내용 미리보기 (사용 중지)",
  REPORT_LINK: "보호자 리포트 링크",
} as const;

export function alimtalkVariableLabel(key: string, contentVariables: string[]) {
  const index = contentVariables.indexOf(key);
  const token = key.startsWith("[*") ? key : "#{" + key + "}";
  if (index < 0) return token + " (대체 문자)";
  return key.startsWith("[*") ? token : token + " → [*" + (index + 1) + "*]";
}

type Bindings = Record<string, string> | undefined;

export function hasReportLink(source: string, bindings: Bindings) {
  return templateVariableNames(true, source).some(key =>
    (key === "link" && !bindings?.[key]) || bindings?.[key] === "REPORT_LINK");
}

/** 더 이상 연결할 수 없는 정보. 템플릿 편집기에서는 이미 저장된 연결만 보여 주고 새로 고르지 못하게 한다. */
export const retiredStudentFields: readonly string[] = ["FEEDBACK_PREVIEW"];
export const hasRetiredBinding = (bindings: Bindings) => Object.values(bindings ?? {}).some(field => retiredStudentFields.includes(field));

export function needsReport(bindings: Bindings) {
  return Object.values(bindings ?? {}).some(field => field === "PARENT_CODE" || field === "FEEDBACK_PREVIEW" || field === "REPORT_LINK");
}
