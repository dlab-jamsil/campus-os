export const portfolioTools = ["SCRATCH", "ENTRY", "TURTLE", "PYGAME", "STREAMLIT", "TKINTER", "PYQT", "OTHER"] as const;
export type PortfolioTool = typeof portfolioTools[number];
export const portfolioStatuses = ["DRAFT", "SUBMITTED", "CHANGES_REQUESTED", "APPROVED", "WITHDRAWN"] as const;
export type PortfolioStatus = typeof portfolioStatuses[number];
export const toolLabels: Record<PortfolioTool, string> = { SCRATCH: "스크래치", ENTRY: "엔트리", TURTLE: "turtle", PYGAME: "pygame", STREAMLIT: "Streamlit", TKINTER: "tkinter", PYQT: "PyQt", OTHER: "기타" };
export const statusLabels: Record<PortfolioStatus, string> = { DRAFT: "작성 중", SUBMITTED: "확인 대기", CHANGES_REQUESTED: "수정 요청", APPROVED: "공개됨", WITHDRAWN: "내려둠" };
export type PortfolioContent = {
  courseId: string; title: string; description: string; tool: PortfolioTool; sourceUrl: string | null;
  mediaType: "NONE" | "IMAGE" | "VIDEO"; mediaUrl: string | null; mediaAltText: string | null; mediaUploadId: string | null;
};
export type PortfolioWork = PortfolioContent & {
  id: string; studentId: string; studentName: string; courseName: string; uploaderAccountId: string; uploaderName: string;
  uploadedOnBehalf: boolean; reviewerAccountId: string | null; reviewerName: string | null;
  status: PortfolioStatus; featured: boolean; reviewNote: string | null; publicComment: string | null;
  submittedAt: string | null; reviewedAt: string | null; publishedAt: string | null; version: number; createdAt: string; updatedAt: string;
};
export type PortfolioPage = { items: PortfolioWork[]; total: number; page: number; size: number };
export type PortfolioCourse = { id: string; name: string; defaultTool?: PortfolioTool };
export type PortfolioReview = { work: PortfolioWork; decision: "APPROVE" | "REQUEST_CHANGES"; reviewNote?: string; publicComment?: string };
export type PortfolioSave = { studentId: string; content: PortfolioContent; work?: PortfolioWork; publish?: boolean };
export type PortfolioAction = { work: PortfolioWork; action: "submit" | "withdraw" | "featured" };
export function safePortfolioUrl(value: string | null): string | undefined {
  if (!value || /[\\\s\u0000-\u001f]/.test(value)) return undefined;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password && url.hostname ? url.href : undefined; } catch { return undefined; }
}
/** Only explicit tool names are inferred; an unspecified Python library stays OTHER. */
export function courseTool(name: string): PortfolioTool {
  const normalized = name.toLowerCase();
  return portfolioTools.find(tool => tool !== "OTHER" && (normalized.includes(tool.toLowerCase()) || normalized.includes(toolLabels[tool].toLowerCase()))) ?? "OTHER";
}
