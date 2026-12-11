import type { ProgressSummary } from "../../entities/lesson/progress-summary";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Check, ChevronDown, ChevronRight, ExternalLink, Search, Trash2 } from "lucide-react";
import type { Lesson } from "../../entities/models";
import styles from "./ClassroomHome.module.css";
import manage from "./LessonCollectionManagement.module.css";
import { IconButton } from "../../shared/ui/IconButton";

export type ChapterManagement = {
  busy: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
  onDelete?: (chapter: Lesson) => void;
  onSetVisibility: (chapters: Lesson[], visibility: string) => Promise<string[]>;
};

export function LessonChapterList({ chapters, progress, onOpen, management, tools }: {
  chapters: Lesson[]; progress: ProgressSummary; onOpen: (chapter: Lesson, page?: string) => void;
  management?: ChapterManagement; tools?: ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [collapsedMatches, setCollapsedMatches] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibility, setVisibility] = useState("강사 전용");
  const all = useRef<HTMLInputElement>(null);
  const query = search.trim().toLocaleLowerCase();
  const rows = chapters.flatMap((chapter, index) => {
    const titleMatches = chapter.title.toLocaleLowerCase().includes(query);
    const units = chapter.units ?? [];
    const pages = titleMatches ? units : units.filter(unit => unit.title.toLocaleLowerCase().includes(query));
    return titleMatches || pages.length ? [{ chapter, index, pages }] : [];
  });
  const selected = rows.filter(({chapter}) => selectedIds.includes(chapter.id)).map(({chapter}) => chapter);
  const busy = management?.busy;
  const managing = Boolean(management);
  useEffect(() => { if (!managing) setSelectedIds([]); }, [managing]);
  useEffect(() => { if (all.current) all.current.indeterminate = selected.length > 0 && selected.length < rows.length; }, [selected.length, rows.length]);
  return <section aria-label="강의 목차">
    <div className={styles.titleRow}><h2 ref={management?.heading} tabIndex={-1}>강의 목차</h2>
      <label className={styles.search}><Search size={16} aria-hidden="true"/><input type="search" aria-label="강의실 목차 검색" placeholder="챕터·페이지 검색" value={search} disabled={busy}
        onChange={e => { setSearch(e.target.value); setCollapsedMatches([]); setSelectedIds([]); }}/></label>
    </div>
    {tools}
    {management && rows.length > 0 && <div className={manage.batch} aria-label="챕터 작성 상태 변경" role="group">
      <label className={manage.selectAll}><input ref={all} type="checkbox" checked={selected.length === rows.length} disabled={busy}
        onChange={e => setSelectedIds(e.target.checked ? rows.map(({chapter}) => chapter.id) : [])}/>{query ? "검색 결과 전체 선택" : "전체 선택"}</label>
      <span aria-live="polite">{selected.length}개 선택</span>
      <div className={manage.batchActions}>
        <label className={manage.batchStatus}>선택한 챕터를<select aria-label="선택한 챕터의 작성 상태" disabled={busy || !selected.length} value={visibility} onChange={event => setVisibility(event.target.value)}><option value="강사 전용">초안</option><option value="학생 공개">공개에 포함</option></select></label>
        <button className="ghost-button" disabled={busy || !selected.length} onClick={async () => setSelectedIds(await management.onSetVisibility(selected, visibility))} type="button">상태 적용</button>
      </div>
    </div>}
    <ol className={styles.chapterList}>{rows.map(({chapter, index, pages}) => {
      const open = query ? !collapsedMatches.includes(chapter.id) : expanded === chapter.id;
      const external = chapter.kind === "external";
      return <li key={chapter.id} className={styles.chapter}>
        <div className={styles.chapterRow} data-managing={managing}>
          {management && <label className={manage.selectChapter}><input aria-label={chapter.title + " 선택"} type="checkbox" disabled={busy} checked={selectedIds.includes(chapter.id)}
            onChange={e => setSelectedIds(ids => e.target.checked ? [...ids, chapter.id] : ids.filter(id => id !== chapter.id))}/></label>}
          <button type="button" className={styles.chapterButton} disabled={busy} aria-label={chapter.title} aria-expanded={external ? undefined : open}
            onClick={() => {
              if (external) onOpen(chapter);
              else if (query) setCollapsedMatches(ids => open ? [...ids, chapter.id] : ids.filter(id => id !== chapter.id));
              else setExpanded(open ? null : chapter.id);
            }}>
            <span className={styles.sequence}>{String(index + 1).padStart(2, "0")}</span><span className={styles.chapterName}>{chapter.tags.length > 0 && <small>{chapter.tags.join(" · ")}</small>}<strong>{chapter.title}</strong></span>
            <span className={styles.count}>{external ? <ExternalLink size={16}/> : `${chapter.units?.length ?? 0}페이지`}</span>{open ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}
          </button>
          {management && <span className={styles.chapterStatus}>{chapter.visibility === "학생 공개" ? "공개에 포함" : "초안"}</span>}
          <button type="button" className={styles.openChapter} disabled={busy} aria-label={chapter.title + " 챕터 열기"} onClick={() => onOpen(chapter)}>열기</button>
          {management?.onDelete && <IconButton className={styles.deleteChapter} tone="danger" disabled={busy || chapter.version === undefined} label={chapter.title + " 챕터 삭제"} onClick={() => management.onDelete?.(chapter)}><Trash2 size={16} aria-hidden="true"/></IconButton>}
        </div>
        {open && chapter.summary && <p className={styles.chapterSummary}>{chapter.summary}</p>}
        {open && !external && <ol className={styles.pages}>{pages.map(unit => <li key={unit.id ?? unit.sequence}><button type="button" disabled={busy} onClick={() => onOpen(chapter, unit.id)}><span>{unit.sequence}</span>{unit.title}{progress[chapter.id]?.units.some(row => row.unitId === unit.id && row.completedAt) && <Check aria-label="완료" size={16}/>}</button></li>)}</ol>}
      </li>;
    })}</ol>
    {!rows.length && <p role="status">{query ? "검색 결과가 없습니다." : "아직 챕터가 없습니다."}</p>}
  </section>;
}
