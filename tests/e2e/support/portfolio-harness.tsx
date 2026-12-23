// Browser-only component harness; never imported by the production application.
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { UnsavedChangesProvider } from "../../../src/shared/ui/useUnsavedChanges";
import { createRoot } from "react-dom/client";
import { PortfolioReviewPanel } from "../../../src/features/portfolio/PortfolioReviewPanel";
import { PortfolioEditor } from "../../../src/features/portfolio/PortfolioEditor";
import type { PortfolioWork } from "../../../src/entities/portfolio/model";
import type { PortfolioCommands } from "../../../src/entities/portfolio/ports";
import "../../../src/styles/index.css";
const host = window as unknown as { calls: unknown[] };
host.calls = [];
const work: PortfolioWork = { id: "901", studentId: "4", studentName: "샘플학생01", courseId: "71", courseName: "Scratch", title: "우주 탐험", description: "별을 모으는 게임입니다.", tool: "SCRATCH", sourceUrl: "https://scratch.mit.edu/projects/123", mediaType: "NONE", mediaUrl: null, mediaAltText: null, mediaUploadId: null, uploaderAccountId: "2", uploaderName: "Young", uploadedOnBehalf: true, reviewerAccountId: null, reviewerName: null, status: "SUBMITTED", featured: false, reviewNote: null, publicComment: null, submittedAt: "2026-12-03T01:00:00Z", reviewedAt: null, publishedAt: null, version: 1, createdAt: "2026-12-03T01:00:00Z", updatedAt: "2026-12-03T01:00:00Z" };
const root = createRoot(document.getElementById("root")!);
const commands: PortfolioCommands = {
  save: { isPending: false, error: null, execute: async input => { host.calls.push(input); return { ...work, ...input.content, status: input.publish ? "APPROVED" : "DRAFT" }; } },
  act: { isPending: false, error: null, execute: async input => ({ ...input.work, status: "SUBMITTED" }) },
  upload: { isPending: false, error: null, execute: async () => { throw new Error("Not configured"); } },
  review: { isPending: false, error: null, execute: async input => { host.calls.push(input); return work; } },
};
const panel = location.search.includes("review")
  ? <PortfolioReviewPanel query={{ data: { items: [work], total: 1, page: 0, size: 20 }, isLoading: false, error: null, retry() {} }} isPending={false} onReview={commands.review.execute} />
  : <PortfolioEditor studentId="4" studentName="샘플학생01" courses={[{ id: "71", name: "Scratch", defaultTool: "SCRATCH" }]} commands={commands} canPublish onClose={() => root.unmount()} onSaved={() => root.unmount()} />;
const router = createMemoryRouter([{ path: "/", element: <UnsavedChangesProvider>{panel}</UnsavedChangesProvider> }]);
root.render(<RouterProvider router={router} />);
