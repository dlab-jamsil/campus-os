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
  FEEDBACK_PREVIEW: "피드백 미리보기 (최대 50자)",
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

export function needsReport(bindings: Bindings) {
  return Object.values(bindings ?? {}).some(field => field === "PARENT_CODE" || field === "FEEDBACK_PREVIEW" || field === "REPORT_LINK");
}
