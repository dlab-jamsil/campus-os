import { useState } from "react";
import type { PortfolioCourse, PortfolioWork } from "../../entities/portfolio/model";
import type { PortfolioCommands, PortfolioQuery } from "../../entities/portfolio/ports";
import { StudentProfilePortfolio } from "../../features/portfolio/StudentProfilePortfolio";
import { PortfolioDetail } from "../../features/portfolio/PortfolioDetail";
import { PortfolioEditor } from "../../features/portfolio/PortfolioEditor";
import { PortfolioReviewPanel } from "../../features/portfolio/PortfolioReviewPanel";
import { Pagination } from "../../shared/ui/Pagination";

export type StudentPortfolioState = { query: PortfolioQuery; commands: PortfolioCommands; page: number; setPage: (page: number) => void };
export function StudentPortfolioTab({ studentId, studentName, courses, portfolio }: { studentId: string; studentName: string; courses: PortfolioCourse[]; portfolio: StudentPortfolioState }) {
  const [selected, setSelected] = useState<PortfolioWork | null>(null);
  const [editing, setEditing] = useState(false);
  const { query, commands } = portfolio;
  const current = !query.error && !query.isLoading && query.data.items.find(work => work.id === selected?.id);
  const editorCourses = Array.from(new Map([...courses, ...(selected ? [{ id: selected.courseId, name: selected.courseName }] : [])].map(course => [course.id, course])).values());
  const pending = query.data.items.filter(work => work.status === "SUBMITTED");
  return <>
    <StudentProfilePortfolio title="포트폴리오" createLabel="대리 등록" query={query} onOpen={work => { setSelected(work); setEditing(false); }} onCreate={() => { setSelected(null); setEditing(true); }} />
    <Pagination label="포트폴리오 페이지" disabled={query.isLoading} page={portfolio.page} totalPages={Math.ceil(query.data.total / query.data.size)} onPageChange={portfolio.setPage} />
    {pending.length > 0 && <PortfolioReviewPanel query={{ ...query, data: { ...query.data, items: pending, total: pending.length } }} onReview={commands.review.execute} isPending={commands.review.isPending} />}
    {editing ? <PortfolioEditor studentId={studentId} studentName={studentName} courses={editorCourses} work={selected ?? undefined} commands={commands} canPublish onClose={() => setEditing(false)} onSaved={work => { setSelected(work); setEditing(false); }} /> : current && <PortfolioDetail work={current} commands={commands} onEdit={() => { setSelected(current); setEditing(true); }} onClose={() => setSelected(null)} onUpdated={setSelected} onRefresh={query.retry} />}
  </>;
}
