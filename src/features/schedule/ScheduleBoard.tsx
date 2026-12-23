import { createPortal } from "react-dom";
import mobile from "./ScheduleList.module.css";
import { ClassMoveDialog, type ClassMove } from "./ClassMoveDialog";
import { regularClasses } from "../../entities/StudyLinks";
import { GripVertical, Plus, RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { ScheduleSessionEditor } from "./ScheduleSessionEditor";
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { ScheduleScope } from "../../entities/schedule/api/schedule-repository";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import type { CourseAccent, CourseAccentTone } from "../../entities/schedule/schedule-course-accent";
import { createScheduleBoardReadModel, isScheduleBoardRowNow, parseScheduleBoardSlot, scheduleSessionRoom, type ScheduleBoardGrouping } from "../../entities/schedule/schedule-board-model";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { ScheduleExceptionList } from "./ScheduleExceptionList";
import nowStyles from "./ScheduleBoardNow.module.css";
import { InlineRoster, RosterNames, StudentGrade } from "./InlineRoster";
import { ScheduleSessionDetail } from "./ScheduleSessionDetail";
import { type BoardEditorCommands, type SlotPreset } from "./ScheduleInlineClass";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import type { StudentAssignmentCommands } from "./StudentAssignmentDrawer";
import { useTimetableStudentMove } from "./useTimetableStudentMove";
import moveStyles from "./TimetableStudentMove.module.css";
import styles from "./ScheduleBoard.module.css";
import { ScheduleBoardPanel } from "./ScheduleBoardPanel";
import panelStyles from "./ScheduleBoardPanel.module.css";

const classNames = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");
const formatSessionDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const toneClass: Record<CourseAccentTone, string> = {
  green: styles.toneGreen,
  blue: styles.toneBlue,
  violet: styles.toneViolet,
  amber: styles.toneAmber,
  rose: styles.toneRose,
};
const weekdayClass: Record<string, string> = {
  월: styles.monday,
  화: styles.tuesday,
  수: styles.wednesday,
  목: styles.thursday,
  금: styles.friday,
};

export type ScheduleBoardView = "weekday" | "saturday" | "exceptions";

export function ScheduleBoard({ settingsTarget, onViewToggle, highlightNow = false, assignmentMode = false, assignmentCommands, rosterRevision = 0, editor, courseAccents = {}, currentInstructor, grouping = "instructor", initialView, instructors = [], mode, onAssignClass, onGroupingChange, onViewChange, scope, sessions }: {
  // 넓은 화면은 인라인(undefined), 모바일은 시트를 열 때만 대상 요소가 생긴다.
  onViewToggle?: () => void;
  settingsTarget?: HTMLElement | null;
  assignmentMode?: boolean;
  rosterRevision?: number;
  assignmentCommands?: StudentAssignmentCommands;
  editor?: BoardEditorCommands;
  courseAccents?: Record<string, CourseAccent>;
  /** 조회 중인 학기가 오늘을 포함할 때만 현재 시각 줄을 강조한다. */
  highlightNow?: boolean;
  currentInstructor: { id: string; name: string } | null;
  /** 강사별 열(기본) 또는 강의실별 열. */
  grouping?: ScheduleBoardGrouping;
  onGroupingChange?: (grouping: ScheduleBoardGrouping) => void;
  initialView?: ScheduleBoardView;
  instructors?: Array<{ id: string; name: string }>;
  mode: "admin" | "teacher";
  onAssignClass?: (classId: string) => void;
  onViewChange?: (view: ScheduleBoardView) => void;
  scope: ScheduleScope;
  sessions: ScheduleSession[];
}) {
  const model = useMemo(
    () => createScheduleBoardReadModel(sessions, mode === "teacher" ? currentInstructor : null, instructors, grouping),
    [currentInstructor, grouping, instructors, mode, sessions],
  );
  const [view, setView] = useState<ScheduleBoardView>(() => initialView ?? (new Date().getDay() === 6 ? "saturday" : "weekday"));
  const [selectedSession, setSelectedSession] = useState<ScheduleSession | null>(null);
  const [active, setActive] = useState<{ key: string; preset?: SlotPreset; session?: ScheduleSession } | null>(null);
  const [rosterCell, setRosterCell] = useState<string | null>(null);
  const dragged = useRef<ScheduleSession | null>(null);
  const [move, setMove] = useState<ClassMove | null>(null);
  const boardElement = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(getKoreaDateTimeParts);
  useEffect(() => {
    if (!highlightNow) return;
    setNow(getKoreaDateTimeParts());
    const timer = window.setInterval(() => setNow(getKoreaDateTimeParts()), 30_000);
    return () => window.clearInterval(timer);
  }, [highlightNow]);
  const { confirmDiscard } = useDiscardConfirmation();
  const editing = active;
  const closeEditor = () => {
    setActive(null);
    if (editing) requestAnimationFrame(() => {
      if (document.querySelector('[role="dialog"]')) return;
      const trigger = boardElement.current?.querySelector<HTMLButtonElement>(`[data-slot-key="${CSS.escape(editing.key)}"]`);
      trigger?.focus({ preventScroll: true });
      trigger?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };
  const viewWasSelected = useRef(initialView !== undefined);
  const dragFrame = useRef<number | null>(null);
  useEffect(() => () => { if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current); }, []);
  const rosterVisible = mode !== "teacher" || scope === "mine";
  const canManageRoster = (session: ScheduleSession) => rosterVisible && session.type === "regular"
    && Boolean(onAssignClass) && (mode !== "teacher" || session.instructor?.id === currentInstructor?.id);
  const studentMove = useTimetableStudentMove(assignmentMode && Boolean(onAssignClass) && rosterVisible,
    [...new Set(sessions.filter(canManageRoster).map((session) => session.classId))].sort(), rosterRevision, assignmentCommands);
  useEffect(() => { studentMove.setSelected(null); setActive(null); setRosterCell(null); }, [assignmentMode, scope]);

  useEffect(() => {
    if (!viewWasSelected.current && mode === "teacher" && !model.hasWeekdaySessions && model.hasSaturdaySessions) {
      setView("saturday");
    }
  }, [mode, model.hasSaturdaySessions, model.hasWeekdaySessions]);

  const selectView = (nextView: ScheduleBoardView) => {
    if (nextView === view || editor?.pending) return;
    confirmDiscard(() => {
      setActive(null);
      setRosterCell(null);
      viewWasSelected.current = true;
      setView(nextView);
      onViewChange?.(nextView);
    });
  };
  const selectGrouping = (next: ScheduleBoardGrouping) => {
    if (next === grouping || editor?.pending) return;
    confirmDiscard(() => { setActive(null); setRosterCell(null); setColumnId(""); onGroupingChange?.(next); });
  };
  const byRoom = grouping === "room";
  const [day, setDay] = useState("");
  const [columnId, setColumnId] = useState("");
  const days = [...new Set(model.weekdayRows.map(row => row.day))];
  const selectedDay = days.find(value => value === day);
  const selectedColumn = model.columns.find(column => column.id === columnId);
  const columns = selectedColumn && !assignmentMode ? [selectedColumn] : model.columns;
  const rows = view === "weekday"
    ? model.weekdayRows.filter(row => assignmentMode || !selectedDay || row.day === selectedDay)
    : model.saturdayRows;
  const [showGrid, setShowGrid] = useState(false);
  const canList = !assignmentMode && view !== "exceptions";
  const nextClasses = useMemo(() => new Map(regularClasses(sessions).map(item => [item.classId, item])), [sessions, now.date]);
  const nowRowId = highlightNow ? rows.find((row) => isScheduleBoardRowNow(row, now))?.id : undefined;
  const renderSessions = (items: ScheduleSession[] | undefined, row: typeof rows[number], column: typeof model.columns[number]) => {
    const slot = parseScheduleBoardSlot(row.day, row.time);
    const preset = slot && (byRoom
      ? { ...slot, instructorId: null, room: column.room ?? "" }
      : { ...slot, instructorId: column.id === "unassigned" ? null : column.id });
    const editableCell = Boolean(editor && !assignmentMode && preset);
    const activate = (key: string, session?: ScheduleSession) => {
      if ((preset || session) && !editor?.pending) confirmDiscard(() => { setRosterCell(null); setActive({ key, preset: preset ?? undefined, session }); });
    };
    if (!items?.length) {
      const key = row.id + "-" + column.id;
      if (editableCell && preset) return <button
        aria-label={`${row.day}요일 ${preset.startTime} ${column.name}${byRoom ? "" : " 강사"} 수업 추가`}
        className={styles.emptyCellButton} data-slot-key={key}
        onDragOver={event => {
          if (dragged.current && byRoom && !editor?.pending) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }
        }}
        onDrop={event => {
          const source = dragged.current;
          if (!source || !byRoom || editor?.pending) return;
          event.preventDefault();
          dragged.current = null;
          confirmDiscard(() => { setActive(null); setMove({ source, target: preset }); });
        }}
        onClick={() => activate(key)} type="button"
      ><Plus aria-hidden="true" size={15} /></button>;
      return <div className={styles.emptyCell} aria-label="수업 없음">—</div>;
    }
    return <div className={styles.sessionStack}>{items.map((session) => {
      const canEditClass = editableCell && session.type === "regular";
      const movable = canEditClass && byRoom && !editor?.pending && Boolean(session.classSlot)
        && sessions.some(item => item.classId === session.classId && item.type === "regular" && item.date >= now.date && item.status === "scheduled");
      const displayRoom = scheduleSessionRoom(session);
      const accent = courseAccents[session.courseId];
      const editable = assignmentMode && canManageRoster(session);
      // 정규 배정 편집에는 현재 수강생이 필요하지만 시간표에는 퇴원·휴원이 반영된 회차 명단을 쓴다.
      const currentRoster = editable ? studentMove.rosters[session.classId] : undefined;
      const displayed = session.type === "regular" ? nextClasses.get(session.classId) ?? session : session;
      const roster = currentRoster ? currentRoster.items.map((student) => ({ id: student.studentId, name: student.studentName, grade: student.grade, temporary: student.temporary })) : editable ? [] : displayed.roster;
      const target = editable && Boolean(studentMove.selected) && studentMove.selected?.classId !== session.classId;
      const selectSession = () => {
        if (editable && studentMove.selected) { setActive(null); void studentMove.move(session.classId); }
        else activate(session.id, displayed);
      };
      return <div key={session.id} data-class-id={session.classId} data-board-lane={accent?.lane} role="group" aria-label={session.className + " 수업"}
        draggable={movable} title={movable ? "빈칸으로 끌어 남은 정규 회차 이동" : undefined}
        onDragStart={event => {
          if (!movable) return;
          dragged.current = session;
          event.dataTransfer.setData("application/x-schedule-class", session.id);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => { dragged.current = null; }}
        className={classNames(
          styles.sessionCard,
          accent && styles.courseTone,
          accent && toneClass[accent.tone],
          session.instructor?.id === currentInstructor?.id && styles.ownClass,
          session.type === "makeup" && session.status === "cancelled" && styles.cancelled,
          session.type === "makeup" && styles.makeup,
          target && moveStyles.dropTarget,
        )}
        onDragOver={(event) => { if (target && !studentMove.pending) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }}
        onDrop={(event) => { event.preventDefault(); if (target) { setActive(null); void studentMove.move(session.classId); } }}
      >
        <strong className={mobile.label}>{row.day}요일 {row.time} · {column.name}{row.id === nowRowId && " · 지금"}</strong>
        <button className={styles.sessionButton}
        data-course-tone={accent?.tone} data-slot-key={session.id} aria-expanded={editing?.key === session.id}
        disabled={studentMove.pending || assignmentCommands?.updateEnrollments.isPending}
        onClick={selectSession}
        type="button"
      >
        {session.type === "makeup" && <span className={styles.sessionDate}>{formatSessionDate(session.date)} · 보강</span>}
        <span className={styles.cardHeading}>
          <strong>{session.className}</strong>
          {rosterVisible && <em>{roster.length}명</em>}
        </span>
        <span title={accent?.lane ? "과정 보드 색상" : accent?.trackLabel ? `${accent.trackLabel} 트랙 색상` : accent ? "내 과정 색상" : undefined}>{session.courseName}</span>
        <small>{byRoom ? session.instructor?.name ?? "강사 미배정" : displayRoom || "강의실 미정"}{session.type !== "regular" && ` · ${session.statusLabel}`}</small>
        {target && <span className={moveStyles.targetLabel}>이 반으로 이동</span>}
      </button>
        <div className={styles.sessionFooter}>
        {!assignmentMode && canManageRoster(session) && assignmentCommands ? <InlineRoster slot={`${row.day}요일 ${session.startsAt.slice(0, 5)}`} classId={session.classId}
          className={session.className} open={rosterCell === session.id}
          onOpen={() => confirmDiscard(() => { setActive(null); setRosterCell(session.id); })}
          onClose={() => setRosterCell(null)} roster={roster} commands={assignmentCommands} />
          : rosterVisible && <div className={moveStyles.names} aria-label={`${session.className} 학생 명단`}>
          {editable && !studentMove.rosters[session.classId] ? <span>{studentMove.error ? "명단 조회 실패" : "명단 불러오는 중…"}</span> : editable ? roster.map((student) => <button
            key={student.id} type="button" draggable={!studentMove.pending} disabled={studentMove.pending}
            aria-label={`${student.name} 이동 선택`} aria-pressed={studentMove.selected?.studentId === student.id && studentMove.selected.classId === session.classId}
            onClick={() => studentMove.setSelected({ studentId: student.id, name: student.name, classId: session.classId })}
            onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", student.id);
              // Let the browser capture the drag image before updating layout or selection.
              dragFrame.current = requestAnimationFrame(() => studentMove.setSelected({ studentId: student.id, name: student.name, classId: session.classId })); }}
            onDragEnd={() => { if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current); studentMove.setSelected(null); }}
          ><GripVertical size={13} aria-hidden="true" /><strong>{student.name}</strong><StudentGrade grade={student.grade} /></button>) : <RosterNames roster={roster} />}
        </div>}
        </div>
      </div>;
    })}</div>;
  };

  const dayFilter = (
    !assignmentMode && view === "weekday" && <select aria-label="요일 선택" value={selectedDay ?? ""} disabled={editor?.pending}
        onChange={event => { const value = event.target.value; confirmDiscard(() => { setRosterCell(null); setActive(null); setDay(value); }); }}>
        <option value="">평일 전체</option>
        {days.map(value => <option key={value} value={value}>{value}요일</option>)}
      </select>
  );
  const groupingControls = (
    onGroupingChange && view !== "exceptions" && <div className={styles.viewTabs} aria-label="시간표 열 기준">
        <button aria-pressed={!byRoom} className={!byRoom ? styles.active : ""} disabled={assignmentMode} onClick={() => selectGrouping("instructor")} type="button">강사별</button>
        <button aria-pressed={byRoom} className={byRoom ? styles.active : ""} disabled={assignmentMode} onClick={() => selectGrouping("room")} type="button">강의실별</button>
      </div>
  );
  const gridToggle = (
    canList && <button type="button" className={classNames("ghost-button", mobile.switchView)} disabled={editor?.pending}
        onClick={() => { setShowGrid(value => !value); onViewToggle?.(); }}>{showGrid ? "수업 목록 보기" : "전체 표 보기"}</button>
  );
  const teacherNotice = mode === "teacher" && !assignmentMode && <span className={styles.readOnlyNotice}>조회 전용 · 수업 변경은 관리자에게 요청하세요.</span>;
  return <article className={`section-panel ${styles.panel}`}>
    <div className={classNames(styles.toolbar, mobile.toolbar)}>
      <div className={classNames(styles.viewTabs, mobile.days)} aria-label="시간표 보기">
        <button aria-pressed={view === "weekday"} className={view === "weekday" ? styles.active : ""} onClick={() => selectView("weekday")} type="button">{settingsTarget !== undefined && selectedDay ? selectedDay + "요일" : "평일"}</button>
        <button aria-pressed={view === "saturday"} className={view === "saturday" ? styles.active : ""} onClick={() => selectView("saturday")} type="button">토요일</button>
        <button aria-pressed={view === "exceptions"} className={view === "exceptions" ? styles.active : ""} disabled={assignmentMode} onClick={() => selectView("exceptions")} type="button">보강·휴강</button>
      </div>
      {settingsTarget === undefined ? groupingControls : settingsTarget && createPortal(<>{dayFilter}{groupingControls}{gridToggle}{teacherNotice}</>, settingsTarget)}
      {settingsTarget === undefined && dayFilter}
      {!assignmentMode && view !== "exceptions" && model.columns.length > 1 && <select aria-label={byRoom ? "강의실 선택" : "강사 선택"}
        value={selectedColumn?.id ?? ""} disabled={editor?.pending}
        onChange={event => { const value = event.target.value; confirmDiscard(() => { setRosterCell(null); setActive(null); setColumnId(value); }); }}>
        <option value="">{byRoom ? "전체 강의실" : "전체 강사"}</option>
        {model.columns.map(column => <option key={column.id} value={column.id}>{column.name}</option>)}
      </select>}
      {settingsTarget === undefined && gridToggle}
      {assignmentMode && <span className={styles.readOnlyNotice}>학생 이름을 다른 반으로 끌어 놓으세요.</span>}
      {settingsTarget === undefined && teacherNotice}
    </div>
    {assignmentMode && <div className={moveStyles.feedback}>
      <span role="status">{studentMove.pending ? "학생을 이동하는 중…" : studentMove.selected ? `${studentMove.selected.name} → 이동할 반을 선택하세요. 오늘부터 적용됩니다.` : "이름 선택 → 대상 반 선택으로도 이동할 수 있습니다."}</span>
      {studentMove.selected && <button className="ghost-button" disabled={studentMove.pending} onClick={() => studentMove.setSelected(null)} type="button">선택 취소</button>}
      {studentMove.error && <><span role="alert">{studentMove.error}</span><IconButton label="명단 새로고침" disabled={studentMove.pending} onClick={studentMove.reload} type="button"><RefreshCw aria-hidden="true" size={17} /></IconButton></>}
    </div>}
    {view === "exceptions" ? <ScheduleExceptionList onSelect={(session) => confirmDiscard(() => setSelectedSession(session))} rosterVisible={rosterVisible} sessions={sessions} today={now.date} />
    : <div className={panelStyles.layout} data-panel-open={Boolean(editing)}>
    <div ref={boardElement} role="region" aria-label={`${view === "weekday" ? "평일" : "토요일"} ${byRoom ? "강의실별" : "강사별"} 시간표`} tabIndex={0}
      onKeyDown={(event) => { if (event.key === "Escape" && !studentMove.pending) studentMove.setSelected(null); }}
      className={classNames(styles.boardScroll, canList && !showGrid && mobile.listBoard, view === "saturday" && styles.saturdayBoard)}
    >
      <div className={styles.board} data-compact-columns={columns.length <= 3 || undefined} style={{ "--teacher-count": columns.length } as React.CSSProperties}>
        {view === "weekday" && <div className={classNames(styles.head, styles.dayHead)}>요일</div>}
        <div className={classNames(styles.head, styles.timeHead)}>시간</div>
        {columns.map((column) => <div className={classNames(styles.head, column.isCurrent && styles.currentTeacher)} key={column.id}>{column.name}{column.isCurrent && <small>내 수업</small>}</div>)}
        {rows.map((row, rowIndex) => {
          const isNow = row.id === nowRowId;
          return <React.Fragment key={row.id}>
          {view === "weekday" && (rowIndex === 0 || rows[rowIndex - 1].day !== row.day) && <div
            className={classNames(styles.dayCell, weekdayClass[row.day])}
            style={{ gridRow: `span ${rows.filter((item) => item.day === row.day).length}` }}
          >{row.day}</div>}
          <div className={classNames(styles.timeCell, weekdayClass[row.day], isNow && nowStyles.nowTime)} data-now={isNow || undefined} aria-current={isNow ? "time" : undefined}>
            {row.time}{isNow && <small className={nowStyles.nowLabel}>지금</small>}
          </div>
          {columns.map((column) => <div className={classNames(styles.cell, weekdayClass[row.day], isNow && nowStyles.nowCell)} data-now={isNow || undefined} key={`${row.id}-${column.id}`} data-filled={Boolean(row.sessionsByColumn[column.id]?.length)}>
            {renderSessions(row.sessionsByColumn[column.id], row, column)}
          </div>)}
        </React.Fragment>;
        })}
      </div>
      {canList && !showGrid && !rows.some(row => columns.some(column => row.sessionsByColumn[column.id]?.length)) && <p className={mobile.empty}>수업이 없습니다.</p>}
    </div>
    {move && editor && <ClassMoveDialog move={move} editor={editor} sessions={sessions} minimumDate={editor.semesterStart && editor.semesterStart > now.date ? editor.semesterStart : now.date} onClose={() => setMove(null)} />}
    {editing && <ScheduleBoardPanel key={editing.key}
      assignment={editing.session && canManageRoster(editing.session) ? assignmentCommands : undefined}
      assignmentMode={assignmentMode} rosterVisible={rosterVisible} onChange={studentMove.reload}
      commands={assignmentMode ? undefined : editor} preset={editing.preset} sessions={sessions} session={sessions.find(item => item.id === editing.session?.id) ?? editing.session} onClose={closeEditor} />}
    </div>}
    {selectedSession && <ScheduleSessionDetail onRename={editor?.onRename} pending={editor?.pending} canAssign={mode === "admin" && Boolean(onAssignClass)} onAssign={() => { const target = selectedSession; setSelectedSession(null); onAssignClass?.(target.classId); }} onClose={() => setSelectedSession(null)} rosterVisible={rosterVisible} session={sessions.find((item) => item.id === selectedSession.id) ?? selectedSession}>{editor && <ScheduleSessionEditor commands={editor} sessions={sessions} session={sessions.find((item) => item.id === selectedSession.id) ?? selectedSession} />}</ScheduleSessionDetail>}
  </article>;
}
