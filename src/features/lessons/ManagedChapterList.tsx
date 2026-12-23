import { BookPlus } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState, type RefObject } from "react";

import type { Lesson } from "../../entities/models";
import { DraftModal } from "../../shared/ui/DraftModal";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import { ManagedChapterRow } from "./ManagedChapterRow";
import type { ChapterLearningStats } from "./useChapterLearningStats";
import styles from "./ManagedChapterList.module.css";

type Props = {
  chapters: Lesson[]; busy: boolean; heading: RefObject<HTMLHeadingElement | null>;
  /** 학생 완료율·검토 대기. 불러오기 전이거나 실패하면 null이고 해당 칸은 `—`입니다. */
  stats: ChapterLearningStats | null; statsError: string; onRetryStats: () => void;
  onAdd: () => void; onOpen: (chapter: Lesson, page?: string) => void;
  onDelete?: (chapter: Lesson) => Promise<void>;
  onRename: (chapter: Lesson, title: string) => Promise<boolean>;
  onMove: (chapter: Lesson, direction: -1 | 1) => Promise<void>;
  onSetVisibility: (chapters: Lesson[], visibility: string) => Promise<string[]>;
};
type Filter = "all" | "draft" | "review";

export function ManagedChapterList({ chapters, busy, heading, stats, statsError, onRetryStats, onAdd, onOpen, onDelete, onRename, onMove, onSetVisibility }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [collapsedMatches, setCollapsedMatches] = useState<string[]>([]);
  const query = search.trim().toLocaleLowerCase();
  const isDraft = (chapter: Lesson) => chapter.visibility !== "학생 공개";
  const hasReview = (chapter: Lesson) => (stats?.byChapter.get(chapter.id)?.pendingReviewCount ?? 0) > 0;
  const drafts = chapters.filter(isDraft).length;
  const reviewing = chapters.filter(hasReview).length;
  const rows = chapters.flatMap((chapter, index) => {
    if ((filter === "draft" && !isDraft(chapter)) || (filter === "review" && !hasReview(chapter))) return [];
    const titleMatch = chapter.title.toLocaleLowerCase().includes(query);
    const pages = titleMatch ? chapter.units ?? [] : (chapter.units ?? []).filter(unit => unit.title.toLocaleLowerCase().includes(query));
    return titleMatch || pages.length ? [{ chapter, index, pages }] : [];
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [renaming, setRenaming] = useState<Lesson | null>(null);
  const [title, setTitle] = useState("");
  const selection = chapters.filter(chapter => selected.includes(chapter.id));
  const apply = async (visibility: string) => setSelected(await onSetVisibility(selection, visibility));
  const filters = [
    { value: "all" as const, label: "전체", count: chapters.length },
    { value: "draft" as const, label: "초안", count: drafts },
    { value: "review" as const, label: "검토 대기 있음", count: stats ? reviewing : undefined },
  ];
  return <section aria-label="챕터 목차">
    <h2 ref={heading} tabIndex={-1} className="sr-only">챕터 {chapters.length}개</h2>
    <div className={styles.toolbar}>
      <label className={styles.search}><span className="sr-only">목차 검색</span><input type="search" aria-label="강의실 목차 검색" placeholder="챕터·페이지 검색" value={search} onChange={event => { setSearch(event.target.value); setCollapsedMatches([]); setSelected([]); }}/></label>
      <SegmentedControl ariaLabel="챕터 상태" onChange={value => { setFilter(value); setSelected([]); }} options={filters} value={filter} />
      <IconButton label="챕터 추가" tone="primary" disabled={busy} type="button" onClick={onAdd}><BookPlus aria-hidden="true" size={17} /></IconButton>
    </div>
    {statsError && <p className={styles.statsError}>{statsError} 학생 완료와 검토 칸은 비워 둡니다.<button className="ghost-button" onClick={onRetryStats} type="button">다시 불러오기</button></p>}
    {selection.length > 0 && <div className={styles.batch} aria-label="선택 챕터 작업"><strong>{selection.length}개 선택됨</strong><button className="ghost-button" disabled={busy} onClick={() => void apply("학생 공개")}>공개에 포함</button><button className="ghost-button" disabled={busy} onClick={() => void apply("강사 전용")}>초안으로</button><button className="ghost-button" disabled={busy} onClick={() => setSelected([])}>선택 해제</button></div>}
    {chapters.length > 0 && <div className={styles.columns} aria-hidden="true"><span /><span>#</span><span>챕터</span><span>구성</span><span>학생 완료</span><span>검토</span><span /></div>}
    <ol className={styles.list}>{rows.map(({ chapter, index, pages }) => {
      const open = query ? !collapsedMatches.includes(chapter.id) : expanded.includes(chapter.id);
      const toggle = (ids: string[]) => ids.includes(chapter.id) ? ids.filter(id => id !== chapter.id) : [...ids, chapter.id];
      return <ManagedChapterRow key={chapter.id} chapter={chapter} index={index} count={chapters.length} busy={busy} pages={pages} open={open} selected={selected.includes(chapter.id)}
        stat={stats?.byChapter.get(chapter.id)} hasLearners={(stats?.targetStudentCount ?? 0) > 0}
        onToggle={() => { if (query) setCollapsedMatches(toggle); else setExpanded(toggle); }}
        onSelect={checked => setSelected(current => checked ? [...current, chapter.id] : current.filter(id => id !== chapter.id))}
        onOpen={onOpen} onMove={onMove} onDelete={onDelete} onRename={() => { setRenaming(chapter); setTitle(chapter.title); }} />;
    })}</ol>
    {chapters.length > 0 && !rows.length && <p className={styles.empty} role="status">{query ? "검색 결과가 없습니다." : filter === "draft" ? "초안 챕터가 없습니다." : "검토 대기 답안이 있는 챕터가 없습니다."}</p>}
    {!chapters.length && <p className={styles.empty}>아직 챕터가 없습니다. 챕터를 추가해 목차를 구성해 주세요.</p>}
    {renaming && <DraftModal draft={title} title="챕터 제목 바꾸기" onClose={() => { if (!busy) setRenaming(null); }}><form className={styles.rename} onSubmit={event => { event.preventDefault(); void onRename(renaming, title.trim()).then(saved => { if (saved) setRenaming(null); }); }}><label>챕터 제목<input required maxLength={150} value={title} disabled={busy} onChange={event => setTitle(event.target.value)}/></label><button className="primary-button" disabled={busy || !title.trim()} type="submit">제목 저장</button></form></DraftModal>}
  </section>;
}
