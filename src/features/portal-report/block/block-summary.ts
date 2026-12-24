import type { EditorBlock, ReportDocument } from "../../../entities/portal-report/block-models";
import { reportMetricLabels } from "../../../entities/report-template/config";

/**
 * Reading of a block for the version conflict comparison. It lists every value that is saved,
 * including the parent visibility switch, reasons, goal links and the chosen achievement records.
 */
export function blockSummary(block: EditorBlock, document: ReportDocument): string {
  const goal = (key: string | null) => key ? document.goals.find(item => item.goalKey === key)?.title ?? key : "";
  const linked = (key: string | null) => key ? `[${goal(key)}] ` : "";
  const reason = (value: string) => value.trim() ? ` (사유: ${value.trim()})` : "";
  const record = (list: { id: string; title: string }[] | undefined, id: string) => list?.find(item => item.id === id)?.title ?? `기록 ${id}`;
  const body = (() => {
    switch (block.type) {
      case "TEXT": case "INTERNAL_NOTE": case "CLASS_INTRO": return block.value.text.trim() || "(비어 있음)";
      case "GOAL_LIST": return block.value.studentNote.trim() || "(학생별 한마디 없음)";
      case "GOAL_SCORES": return block.value.items.map(item => `${goal(item.goalKey)} ${item.value ?? "미정"}${reason(item.reason)}${item.comment.trim() ? ` · ${item.comment.trim()}` : ""}`).join(" / ");
      case "METRICS": return block.value.items.map(item => `${reportMetricLabels[item.metric]} ${item.value ?? "미정"}${reason(item.reason)}`).join(" / ");
      case "STRENGTHS": return block.value.items.map(item => `${linked(item.goalKey)}${item.text.trim()}`).join(" / ") || "(항목 없음)";
      case "IMPROVEMENTS": return block.value.items.map(item => `${linked(item.goalKey)}${item.issue.trim()} → ${item.remedy.trim()}`).join(" / ") || "(항목 없음)";
      case "ACHIEVEMENTS": {
        const parts = [
          ...block.value.works.map(id => `작품 ${record(document.metrics?.works, id)}`),
          ...block.value.certifications.map(id => `자격증 ${record(document.metrics?.certifications, id)}`),
          ...block.value.contests.map(id => `대회 ${record(document.metrics?.contests, id)}`),
          ...block.value.extra.map(item => `직접 추가 ${item.title.trim()}${item.description.trim() ? `(${item.description.trim()})` : ""}`),
        ];
        return parts.join(" / ") || "(고른 성과 없음)";
      }
      case "ATTENDANCE": return "공개할 때 집계";
      case "UNKNOWN": return "(이 앱에서 볼 수 없는 섹션)";
    }
  })();
  return block.hidden ? `${body} · 보호자에게 숨김` : body;
}
