import { toReportTemplateSchemaDto } from "../api/report-template-dto";
import type { ReportTemplateSection } from "../models";

const stable = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((name) => [name, stable((value as Record<string, unknown>)[name])]));
  }
  return value;
};

/**
 * Compares blocks the way the server stores them: labels and help trimmed, only accepted options kept and object
 * keys sorted. The server trims, and jsonb reorders object keys, so a raw JSON comparison never matches after a save.
 */
export function reportSectionsFingerprint(sections: readonly ReportTemplateSection[] | null) {
  if (!sections) return "null";
  return JSON.stringify(stable(toReportTemplateSchemaDto({ sections: [...sections] }).sections));
}
