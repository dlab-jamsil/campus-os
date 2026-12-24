import type { EditorBlock, ReportDocument } from "../../../entities/portal-report/block-models";
import { reportMetricLabels } from "../../../entities/report-template/config";

/** One-line reading of a block for the version conflict comparison. */
export function blockSummary(block: EditorBlock, document: ReportDocument): string {
  const goal = (key: string | null) => document.goals.find(item => item.goalKey === key)?.title ?? key ?? "";
  switch (block.type) {
    case "TEXT": case "INTERNAL_NOTE": case "CLASS_INTRO": return block.value.text.trim() || "(비어 있음)";
    case "GOAL_LIST": return block.value.studentNote.trim() || "(학생별 한마디 없음)";
    case "GOAL_SCORES": return block.value.items.map(item => `${goal(item.goalKey)} ${item.value ?? "미정"}${item.comment.trim() ? ` · ${item.comment.trim()}` : ""}`).join(" / ");
    case "METRICS": return block.value.items.map(item => `${reportMetricLabels[item.metric]} ${item.value ?? "미정"}`).join(" / ");
    case "STRENGTHS": return block.value.items.map(item => item.text.trim()).join(" / ") || "(항목 없음)";
    case "IMPROVEMENTS": return block.value.items.map(item => `${item.issue.trim()} → ${item.remedy.trim()}`).join(" / ") || "(항목 없음)";
    case "ACHIEVEMENTS": return `작품 ${block.value.works.length}개 · 자격증 ${block.value.certifications.length}개 · 대회 ${block.value.contests.length}개 · 직접 추가 ${block.value.extra.length}개`;
    case "ATTENDANCE": return "공개할 때 집계";
    case "UNKNOWN": return "(이 앱에서 볼 수 없는 섹션)";
  }
}
