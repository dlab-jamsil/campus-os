import { ChevronDown, CircleCheck, GripVertical, ListTree, Pencil, Plus, Search } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { ProgressSummary } from "../../entities/lesson/progress-summary";
import { chapterKinds, pageMarks } from "../../entities/lesson/page-settings";
import { ClassroomChapterSwitcher } from "./ClassroomChapterSwitcher";
import { lessonUnitStatus } from "../../entities/lesson/lesson-progress-status";
import controls from "./LessonEditorControls.module.css";
import { useEffect, useRef, useState, type DragEvent } from "react";
import type { Lesson } from "../../entities/models";
import { Modal } from "../../shared/ui/Modal";
import styles from "./ClassroomCurriculum.module.css";

export type CurriculumItem = { chapterId: string; pageId?: string };
export type CurriculumMove = {
  item: CurriculumItem;
  destination: string;
  position: number;
};

type Props = {
  chapters: Lesson[];
  editing: boolean;
  title: string;
  progress: ProgressSummary;
  error: string;
  current: CurriculumItem;
  busy: boolean;
  onGo: (item: CurriculumItem) => void;
  onMove: (move: CurriculumMove) => Promise<boolean>;
  onAddChapter: () => void;
  onChapterAction: (chapterId: string, action: "add" | "settings") => void;
};

export function ClassroomCurriculum({
  chapters, editing, title, progress,
  error,
  current,
  busy,
  onGo,
  onMove,
  onAddChapter,
  onChapterAction,
}: Props) {
  const [expanded, setExpanded] = useState(new Set([current.chapterId]));
  useEffect(() => {
    setExpanded((previous) =>
      previous.has(current.chapterId)
        ? previous
        : new Set([...previous, current.chapterId]),
    );
  }, [current.chapterId]);
  const [query, setQuery] = useState("");
  const [moving, setMoving] = useState<CurriculumItem | null>(null);
  const [over, setOver] = useState("");
  const drag = useRef<CurriculumItem | null>(null);
  const [destination, setDestination] = useState("");
  const [position, setPosition] = useState(1);
  const find = (id: string) => chapters.find((ch) => ch.id === id);
  const lengthAt = (item: CurriculumItem, id: string) =>
    item.pageId
      ? (find(id)?.units?.length ?? 0) + Number(item.chapterId !== id)
      : chapters.length;
  const openMove = (item: CurriculumItem) => {
    setMoving(item);
    setDestination(item.chapterId);
    setPosition(
      1 +
        (item.pageId
          ? (find(item.chapterId)?.units ?? []).findIndex(
              (u) => u.id === item.pageId,
            )
          : chapters.findIndex((ch) => ch.id === item.chapterId)),
    );
  };
  const dropPosition = (
    event: DragEvent,
    target: CurriculumItem,
    commit = false,
  ) => {
    const item = drag.current;
    if (!item || busy || (!item.pageId && target.pageId)) return;
    event.stopPropagation();
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const after = event.clientY >= box.top + box.height / 2;
    const chapter = find(target.chapterId);
    if (!chapter || (chapter.kind === "external" && item.pageId)) return;
    const list = item.pageId
      ? (chapter.units ?? []).map((u) => u.id)
      : chapters.map((ch) => ch.id);
    const id = item.pageId ?? item.chapterId;
    const targetId = target.pageId ?? target.chapterId;
    const remaining = list.filter((existing) => existing !== id);
    const atEnd = Boolean(item.pageId && !target.pageId);
    if (!atEnd && id === targetId) return;
    const index = atEnd
      ? remaining.length
      : remaining.indexOf(targetId) + Number(after);
    const mark = atEnd ? "inside" : after ? "after" : "before";
    if (commit) {
      drag.current = null;
      setOver("");
      void onMove({ item, destination: chapter.id, position: index + 1 });
    } else {
      event.dataTransfer.dropEffect = "move";
      setOver(targetId + mark);
    }
  };
  const rowEvents = (item: CurriculumItem) => ({
    draggable: !busy,
    onDragStart(event: DragEvent) {
      event.stopPropagation();
      drag.current = item;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.pageId ?? item.chapterId);
    },
    onDragOver: (event: DragEvent) => dropPosition(event, item),
    onDrop: (event: DragEvent) => dropPosition(event, item, true),
    onDragEnd: () => {
      drag.current = null;
      setOver("");
    },
  });
  const indicator = (id: string) =>
    ["before", "after", "inside"].find((mark) => over === id + mark);
  const handle = (item: CurriculumItem, label: string) => editing && (
    <button
      type="button"
      className={styles.grip}
      disabled={busy}
      title={label}
      aria-label={label}
      onClick={() => openMove(item)}
    >
      <GripVertical size={16} />
    </button>
  );
  const search = query.trim().toLocaleLowerCase();
  // 편집 중에는 현재 챕터의 페이지만 목차에 둡니다. 검색할 때만 모든 챕터를 펼칩니다.
  const focused = editing && !search && chapters.some((chapter) => chapter.id === current.chapterId);
  const movingChapter = moving ? find(moving.chapterId) : null;
  const movingTitle = moving?.pageId
    ? movingChapter?.units?.find((u) => u.id === moving.pageId)?.title
    : movingChapter?.title;
  return (
    <aside id="lesson-toc" className={styles.panel} aria-label={editing ? "편집 목차" : title + " 목차"}>
      <header>
        <ListTree size={18} />
        <h3 title={title}>{title}</h3>
        <span>{chapters.length}챕터</span>
      </header>
      <label className={styles.search}>
        <Search size={15} />
        <input
          type="search" aria-label={editing ? "편집 목차 검색" : "챕터·페이지 검색"}
          value={query}
          placeholder="챕터·페이지 검색"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {focused && <ClassroomChapterSwitcher chapters={chapters} currentId={current.chapterId} busy={busy}
        handle={handle({ chapterId: current.chapterId }, (find(current.chapterId)?.title ?? "") + " 챕터 이동")}
        onGo={(chapterId) => onGo({ chapterId })}
        onAddPage={find(current.chapterId)?.kind === "external" ? undefined : () => onChapterAction(current.chapterId, "add")} />}
      <nav aria-label={editing ? "편집할 챕터와 페이지" : "교안 챕터와 페이지"} data-focused={focused || undefined}>
        {chapters.map((chapter, ci) => {
          if (focused && chapter.id !== current.chapterId) return null;
          const match = chapter.title.toLocaleLowerCase().includes(search);
          const units = (chapter.units ?? []).filter(
            (u) => match || (u.title + " " + (u.settings?.subtitle ?? "")).toLocaleLowerCase().includes(search),
          );
          if (!match && !units.length) return null;
          const open = focused || expanded.has(chapter.id) || Boolean(search);
          const item = { chapterId: chapter.id };
          return (
            <section key={chapter.id}>
              {!focused && <div
                className={styles.chapter}
                data-selected={chapter.id === current.chapterId}
                data-drop={indicator(chapter.id)}
                {...(editing ? rowEvents(item) : {})}
              >
                {handle(item, chapter.title + " 챕터 이동")}
                <button
                  className={styles.chapterToggle}
                  type="button"
                  aria-label={`챕터 ${ci + 1} ${chapter.title}`}
                  aria-expanded={open}
                  onDoubleClick={editing ? () => onChapterAction(chapter.id, "settings") : undefined}
                  onClick={() =>
                    setExpanded((previous) => {
                      const next = new Set(previous);
                      if (open) next.delete(chapter.id);
                      else next.add(chapter.id);
                      return next;
                    })
                  }
                >
                  <small>{String(ci + 1).padStart(2, "0")}</small>
                  <strong>{chapter.tags.find(tag=>chapterKinds.includes(tag)) && <small className={styles.kind}>{chapter.tags.find(tag=>chapterKinds.includes(tag))}</small>}{chapter.title}</strong>
                  <ChevronDown size={14} />
                </button>
                {editing && chapter.kind !== "external" && (
                  <button
                    className={styles.chapterAdd}
                    type="button"
                    aria-label={chapter.title + "에 페이지 추가"}
                    title="페이지 추가"
                    onClick={() => onChapterAction(chapter.id, "add")}
                  >
                    <Plus size={15} />
                  </button>
                )}
              </div>}
              {open &&
                units.map(
                  (unit) => {
                    const record = progress[chapter.id]?.units.find(item => item.unitId === unit.id);
                    const outcome = record && lessonUnitStatus(record);
                    const marks = editing ? pageMarks(unit) : null;
                    return unit.id && (
                      <div
                        className={`${styles.page} selected-row`}
                        key={unit.id}
                        aria-current={unit.id === current.pageId ? "page" : undefined}
                        data-completed={!editing && record?.completedAt ? "true" : undefined}
                        data-drop={indicator(unit.id)}
                        {...(editing ? rowEvents({ ...item, pageId: unit.id }) : {})}
                      >
                        {handle(
                          { ...item, pageId: unit.id },
                          unit.title + " 페이지 이동",
                        )}
                        <button
                          type="button"
                          data-outcome={editing ? undefined : outcome?.tone}
                          aria-current={
                            unit.id === current.pageId ? "page" : undefined
                          }
                          onClick={() => onGo({ ...item, pageId: unit.id })}
                        >
                          <small>{unit.sequence}</small>
                          <span>{unit.title}{!editing && outcome && <small className={styles.subtitle}>{outcome.label}</small>}{!marks && unit.settings?.subtitle && <small className={styles.subtitle}>{unit.settings.subtitle}</small>}</span>
                          {!editing && record?.completedAt && <CircleCheck aria-hidden="true" size={18} />}
                          {marks && <small className={styles.marks}>{[marks.type, marks.attachment && "첨부", marks.graded && "채점"].filter(Boolean).join(" · ")}</small>}
                        </button>
                      </div>
                    ); },
                )}
              {open && !chapter.units?.length && (focused ? <p className={styles.emptyNote}>아직 페이지가 없습니다.</p> :
                <button
                  className={styles.empty}
                  type="button"
                  onClick={() => onGo(item)}
                >
                  빈 챕터 열기
                </button>
              )}
            </section>
          );
        })}
        {search && !chapters.some(ch => [ch.title, ...(ch.units ?? []).map(u => u.title + " " + (u.settings?.subtitle ?? ""))].some(s => s.toLocaleLowerCase().includes(search))) && <p role="status">검색 결과가 없습니다.</p>}
      </nav>
      {editing && <button type="button" className={styles.add} onClick={onAddChapter}>
        <Plus size={16} /> 챕터 추가
      </button>}
      {moving && (
        <Modal
          title={moving.pageId ? "페이지 이동" : "챕터 이동"}
          onClose={() => {
            if (!busy) setMoving(null);
          }}
        >
          {!moving.pageId && (
            <IconButton label="챕터 이름·설명 편집"

              type="button"
              onClick={() => {
                const id = moving.chapterId;
                setMoving(null);
                onChapterAction(id, "settings");
              }}
            ><Pencil aria-hidden="true" size={18} /></IconButton>
          )}
          <form
            className={`${styles.form} ${controls.scope}`}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!(await onMove({ item: moving, destination, position })))
                return;
              setExpanded((previous) => new Set([...previous, destination]));
              setMoving(null);
            }}
          >
            <strong>{movingTitle}</strong>
            {error && <p role="alert">{error}</p>}
            {moving.pageId && (
              <label>
                도착 챕터
                <select
                  value={destination}
                  onChange={(e) => {
                    setDestination(e.target.value);
                    setPosition(lengthAt(moving, e.target.value));
                  }}
                >
                  {chapters
                    .filter((ch) => ch.kind !== "external")
                    .map((ch) => (
                      <option value={ch.id} key={ch.id}>
                        {ch.title}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label>
              이동할 순서
              <select
                value={position}
                onChange={(e) => setPosition(Number(e.target.value))}
              >
                {Array.from(
                  { length: lengthAt(moving, destination) },
                  (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}번째
                    </option>
                  ),
                )}
              </select>
            </label>
            <button type="submit" className="primary-button" disabled={busy}>
              이동
            </button>
          </form>
        </Modal>
      )}
    </aside>
  );
}
