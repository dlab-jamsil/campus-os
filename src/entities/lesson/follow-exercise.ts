import type { LessonContentBlock, LessonGradingRule } from "../models";

const marker = /^\s*#\s*-{3,}/;
const isCode = (line: string) => Boolean(line.trim()) && !/^\s*#/.test(line);
function splitLongGroup(lines: string[]) {
  if (lines.filter(isCode).length <= 7) return [lines];
  const parts: string[][] = [];
  let part: string[] = [],
    count = 0,
    previous = "";
  for (const line of lines) {
    if (count >= 5 && !/:\s*(#.*)?$/.test(previous) && !/^\s*(else|elif|except|finally)\b/.test(line)) {
      parts.push(part);
      part = [];
      count = 0;
    }
    part.push(line);
    if (isCode(line)) {
      previous = line;
      count++;
    }
  }
  if (count < 2 && parts.length) parts[parts.length - 1].push(...part);
  else parts.push(part);
  return parts;
}
export function followSteps(code: string) {
  const lines = code.replace(/\r/g, "").split("\n");
  const marked = lines.some((line) => marker.test(line));
  let groups: string[][] = [[]];
  for (const line of lines) {
    if (marked ? marker.test(line) : !line.trim()) groups.push([]);
    else groups[groups.length - 1].push(line);
  }
  if (!marked) {
    const chunks = groups.filter((group) => group.length).flatMap(splitLongGroup);
    groups = [];
    let pending: string[] = [];
    chunks.forEach((chunk, index) => {
      pending.push(...(pending.length ? [""] : []), ...chunk);
      if (pending.filter(isCode).length >= 3 || index === chunks.length - 1) {
        groups.push(pending);
        pending = [];
      }
    });
  }
  return groups
    .filter((group) => group.some((line) => line.trim()))
    .map((group) => {
      const lines = group
        .join("\n")
        .replace(/^\n+|\n+$/g, "")
        .split("\n");
      const notes: string[] = [];
      while (lines.length && /^\s*#/.test(lines[0])) notes.push(lines.shift()!.replace(/^\s*#\s?/, ""));
      return { note: notes.join(" "), code: (lines.length ? lines : group).join("\n") };
    });
}
export function buildFollowExercise(steps: ReturnType<typeof followSteps>, projectKey?: string) {
  const prefix = "follow-" + crypto.randomUUID();
  const blocks: LessonContentBlock[] = [],
    rules: LessonGradingRule[] = [];
  let previous = "";
  steps.forEach((step, index) => {
    const id = prefix + "-" + (index + 1),
      title = index + 1 + "단계";
    blocks.push({ id: id + "-heading", type: "heading", level: 3, text: title });
    if (step.note) blocks.push({ id: id + "-note", type: "paragraph", text: step.note });
    blocks.push(
      { id: id + "-example", type: "code", purpose: "example", language: "python", code: step.code },
      { id, type: "code", purpose: "practice", language: "python", code: previous, tabTitle: title },
    );
    previous += (previous ? "\n\n" : "") + step.code;
    const rule = {
      blockId: id,
      comparison: "CODE_LINES" as const,
      tests: [{ input: "", expectedOutput: previous }],
    };
    rules.push(rule);
  });
  if (projectKey)
    blocks.push({
      id: prefix + "-project",
      type: "callout",
      tone: "info",
      title: "프로젝트 작업실",
      body: "같은 예제로 작품을 시작합니다.",
      projectKey,
    });
  return { blocks, rules };
}
