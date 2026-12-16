import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState } from "react";
import type { PortfolioCourse, PortfolioWork } from "../../entities/portfolio/model";
import type { PortfolioCommands, PortfolioQuery } from "../../entities/portfolio/ports";
import { StudentProfilePortfolio } from "../../features/portfolio/StudentProfilePortfolio";
import { PortfolioDetail } from "../../features/portfolio/PortfolioDetail";
import { PortfolioEditor } from "../../features/portfolio/PortfolioEditor";
import { PortfolioFilters, PortfolioSummary } from "../../features/portfolio/PortfolioFilters";
import { filterPortfolioWorks, type PortfolioFilter } from "../../entities/portfolio/run-guide";
export function PortfolioPage({ studentId, studentName, courses, query, commands, page, onPage }: {
  studentId: string | null; studentName: string; courses: PortfolioCourse[];
  query: PortfolioQuery; commands: PortfolioCommands; page: number; onPage: (page: number) => void;
}) {
  const [selected, setSelected] = useState<PortfolioWork | null>(null);
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<PortfolioFilter>({ status: null, media: null });
  // Never keep a stale signed preview after access is revoked or a refresh fails.
  const refreshed = selected && query.data.items.find(work => work.id === selected.id);
  const latest = refreshed && refreshed.version >= (selected?.version ?? 0) ? refreshed : selected;
  const current = latest && !query.error && (refreshed || query.isLoading) ? { ...latest, mediaUrl: refreshed?.mediaUrl ?? null } : null;
  if (!studentId) return <p role="alert">학생 계정 연결을 확인해 주세요.</p>;
  return <>
    <StudentProfilePortfolio query={query} summary={<PortfolioSummary works={query.data.items} />} toolbar={<PortfolioFilters works={query.data.items} filter={filter} onChange={setFilter} />} works={filterPortfolioWorks(query.data.items, filter)}
      emptyFiltered={<div><p role="status">고른 조건에 맞는 작품이 없어요.</p><button className="ghost-button" type="button" onClick={() => setFilter({ status: null, media: null })}>필터 모두 해제</button></div>} onOpen={work => { setSelected(work); setEditing(false); }} onCreate={() => { setSelected(null); setEditing(true); }} />
    {query.data.total > query.data.size && <nav aria-label="작품 목록 페이지"><IconButton label="이전" type="button" disabled={page === 0 || query.isLoading} onClick={() => onPage(page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton><span> {page + 1}페이지 </span><IconButton label="다음" type="button" disabled={(page + 1) * query.data.size >= query.data.total || query.isLoading} onClick={() => onPage(page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton></nav>}
    {editing ? <PortfolioEditor studentId={studentId} studentName={studentName} courses={courses} work={selected ?? undefined} commands={commands} onClose={() => setEditing(false)} onSaved={work => { setSelected(work); setEditing(false); }} /> : current && <PortfolioDetail onRefresh={query.retry} work={current} commands={commands} onEdit={() => { setSelected(current); setEditing(true); }} onClose={() => setSelected(null)} onUpdated={setSelected} />}
  </>;
}
