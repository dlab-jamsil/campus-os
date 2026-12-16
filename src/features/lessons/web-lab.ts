import type { LessonContentBlock } from "../../entities/models";

export type Control = {
  tag: string; id: string; textContent: string; value: string; placeholder: string;
  numeric: boolean; maxLength: number; style: Record<string, string>;
};

// Read the flat teaching template as data. Never parse it into the host DOM.
export function webTemplate(blocks: LessonContentBlock[]) {
  const examples = blocks.filter(b => b.type === "code" && b.language === "html" && b.purpose === "example");
  const example = examples[0];
  if (examples.length !== 1 || example?.type !== "code" || example.code.length > 32000) return;
  return example.code;
}

export function webExample(template?: string) {
  if (!template) return;
  const parts = template.split(/<script>/i);
  if (parts.length !== 2 || !/<\/script>/i.test(parts[1]) || /type=["']file|AudioContext/i.test(template)) return;
  const code = parts[1].split(/<\/script>/i)[0].trim();
  const markup = parts[0].split(/<\/style>|<body>/i).pop()!;
  const controls: Control[] = [];
  for (const match of markup.matchAll(/<(input|button|p|h2|label|br|div)\b([^>]*)>([^<]*)/gi)) {
    const tag = match[1].toLowerCase();
    const attr = (name: string) => new RegExp("\\s" + name + "=[\"']([^\"']*)[\"']", "i").exec(match[2])?.[1] ?? "";
    controls.push({ tag, id: attr("id"), textContent: tag === "input" ? "" : match[3].trim(),
      value: attr("value"), placeholder: attr("placeholder"), numeric: attr("type") === "number",
      maxLength: Math.min(512, Math.max(1, Number.parseInt(attr("maxlength")) || 512)), style: {} });
  }
  if (controls.length && controls.length <= 40 && code) return { code, controls };
}

export type WebExample = NonNullable<ReturnType<typeof webExample>>;
export type LabEvent = { index?: number; values?: string[]; answers?: string[] };
export type LabView = { controls: Control[]; message: string; focus: number; wait: number | null };
export type LabReply = { view: LabView } | { error: string };
