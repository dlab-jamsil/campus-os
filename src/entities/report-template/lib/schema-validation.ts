import { reportLimits } from "../config";
import type { ReportTemplateSection } from "../models";

export const reportBlockFields = ["label", "help", "maxLength", "placeholder", "scale", "passLevel", "metrics", "allowedKinds", "min", "max", "block"] as const;
export type ReportBlockField = typeof reportBlockFields[number];
export type ReportBlockErrors = Record<string, Partial<Record<ReportBlockField, string>>>;
export type ReportSchemaErrors = { blocks: ReportBlockErrors; general: string | null };

const isInteger = (value: number | undefined): value is number => value !== undefined && Number.isInteger(value);

/** The same rules the server applies (REPORT_TEMPLATE_API.md), checked before saving so errors appear next to the input. */
export function validateReportSections(sections: ReportTemplateSection[]): ReportSchemaErrors {
  const blocks: ReportBlockErrors = {};
  const set = (key: string, field: ReportBlockField, message: string) => { (blocks[key] ??= {})[field] = message; };
  for (const section of sections) {
    if (!section.type) continue;
    const label = section.label.trim();
    if (!label) set(section.key, "label", "라벨을 입력해 주세요.");
    else if (label.length > reportLimits.label) set(section.key, "label", `라벨은 ${reportLimits.label}자까지 쓸 수 있어요.`);
    if (section.help.trim().length > reportLimits.help) set(section.key, "help", `도움말은 ${reportLimits.help.toLocaleString("ko-KR")}자까지 쓸 수 있어요.`);
    const { config } = section;
    switch (section.type) {
      case "TEXT":
        if (config.maxLength !== undefined && (!isInteger(config.maxLength) || config.maxLength < 1 || config.maxLength > reportLimits.textMaxLength)) {
          set(section.key, "maxLength", `1부터 ${reportLimits.textMaxLength.toLocaleString("ko-KR")} 사이의 숫자를 입력해 주세요.`);
        }
        break;
      case "GOAL_SCORES":
        if (config.scale !== "RUBRIC" && config.scale !== "PERCENT") set(section.key, "scale", "평가 방식을 골라 주세요.");
        if (config.scale === "RUBRIC" && (!isInteger(config.passLevel) || config.passLevel < 1 || config.passLevel > reportLimits.passLevel)) {
          set(section.key, "passLevel", `1부터 ${reportLimits.passLevel} 사이의 단계를 입력해 주세요.`);
        }
        break;
      case "METRICS":
        if (!config.metrics?.length) set(section.key, "metrics", "보여 줄 지표를 하나 이상 골라 주세요.");
        break;
      case "ACHIEVEMENTS":
        if (!config.allowedKinds?.length) set(section.key, "allowedKinds", "보여 줄 기록을 하나 이상 골라 주세요.");
        break;
      case "STRENGTHS":
      case "IMPROVEMENTS":
        if (config.min !== undefined && (!isInteger(config.min) || config.min < 0)) set(section.key, "min", "0 이상의 숫자를 입력해 주세요.");
        if (config.max !== undefined && (!isInteger(config.max) || config.max < Math.max(1, config.min ?? 0))) {
          set(section.key, "max", "최소 개수 이상, 1 이상의 숫자를 입력해 주세요.");
        }
        break;
      default:
        break;
    }
  }
  return { blocks, general: sections.length ? null : "블록을 하나 이상 넣어 주세요." };
}

export const hasReportSchemaErrors = (errors: ReportSchemaErrors) => !!errors.general || Object.keys(errors.blocks).length > 0;

const serverFieldMap: Record<string, ReportBlockField> = {
  label: "label", help: "help", key: "block", type: "block", required: "block", parentVisible: "block", config: "block",
  "config.maxLength": "maxLength", "config.placeholder": "placeholder", "config.scale": "scale", "config.passLevel": "passLevel",
  "config.metrics": "metrics", "config.allowedKinds": "allowedKinds", "config.min": "min", "config.max": "max",
};

/**
 * Maps server field paths such as `schema.sections[2].config.maxLength` to the block that was sent at that index.
 * Unrecognized paths fall back to a general message instead of showing the raw path.
 */
export function mapReportSchemaFieldErrors(fieldErrors: Record<string, string>, sentSections: ReportTemplateSection[]): ReportSchemaErrors {
  const blocks: ReportBlockErrors = {};
  let general: string | null = null;
  for (const path of Object.keys(fieldErrors)) {
    const match = /^schema\.sections\[(\d+)\]\.([A-Za-z.]+)(?:\[\d+\])?$/.exec(path);
    const section = match ? sentSections[Number(match[1])] : undefined;
    if (!match || !section) { general = "저장할 수 없는 구성이 있어요. 블록 설정을 확인해 주세요."; continue; }
    const field = serverFieldMap[match[2]] ?? "block";
    (blocks[section.key] ??= {})[field] = field === "block" ? "이 블록의 설정을 확인해 주세요." : "이 값을 확인해 주세요.";
  }
  return { blocks, general };
}
