export function templateVariablePattern(alimtalk: boolean) {
  return alimtalk ? /#\{([^{}#\s]{1,30})\}/g : /\{\{([a-zA-Z0-9_]+)\}\}/g;
}

export function templateVariableNames(alimtalk: boolean, ...sources: string[]) {
  const names = sources.flatMap(source =>
    Array.from(source.matchAll(templateVariablePattern(alimtalk)), match => match[1]));
  return [...new Set(names)];
}

export function variableValue(values: Record<string, string> | undefined, name: string) {
  return values && Object.prototype.hasOwnProperty.call(values, name) ? values[name] : "";
}

export const automaticVariableNames = ["student", "guardian", "학생이름", "보호자이름"];
