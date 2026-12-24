import { Modal } from "../../shared/ui/Modal";
import { PageTabs, PageTabPanels } from "../../shared/ui/PageTabs";
import { UserRoundPlus } from "lucide-react";
import { BookOpen } from "lucide-react";
import { CalendarCog, CalendarPlus, Ellipsis, SlidersHorizontal, Plus, Settings2 } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { SessionExceptionInput } from "../../entities/schedule/api/session-exception-repository";
import type { DeleteSemesterInput, SemesterDeletionPreview } from "../../entities/schedule/api/semester-deletion-repository";
import { SemesterDeleteModal } from "../../features/schedule/SemesterDeleteModal";
import { ClassNameDialog } from "../../features/schedule/ClassNameDialog";
import { ScheduleToday } from "../../features/schedule/ScheduleToday";
import { ScheduleDateEvent } from "../../features/schedule/ScheduleDateEvent";
import { calendarEntries, type CalendarEntry } from "../../entities/schedule/semester-calendar";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useEffect, useMemo, useRef, useState } from "react";
import { CourseColors, useCourseColors } from "../../features/schedule/CourseColors";
import { Link, useSearchParams } from "react-router-dom";
import type { CourseDefinition, LearningProgram, RoadmapGroup } from "../../entities/models";
import type { AcademicSemester, CreateScheduleClassInput, CreateSemesterInput, DuplicateScheduleInput, ScheduleClass, UpdateScheduleClassInput, UpdateTodaySessionInput, UpdateSemesterInput } from "../../entities/schedule/api/schedule-repository";
import type { ScheduleScope } from "../../entities/schedule/api/schedule-repository";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import type { CurriculumLaneId } from "../../entities/curriculum/models";
import { createCourseAccentMap } from "../../entities/schedule/schedule-course-accent";
import type { InstructorAccount } from "../../entities/teacher/api/instructor-repository";
import { ScheduleBoard, type ScheduleBoardView } from "../../features/schedule/ScheduleBoard";
import type { ScheduleBoardGrouping } from "../../entities/schedule/schedule-board-model";
import { ScheduleMonthCalendar } from "../../features/schedule/ScheduleMonthCalendar";
import { ScheduleClassCreateModal, ScheduleClassEditModal, ScheduleDuplicateModal, ScheduleSemesterCreateModal } from "../../features/schedule/ScheduleManagementModals";
import { StudentAssignmentDrawer, type StudentAssignmentCommands } from "../../features/schedule/StudentAssignmentDrawer";
import type { ClassClosureImpact } from "../../features/schedule/ScheduleClassClosure";
import { SemesterSettingsModal } from "../../features/schedule/SemesterSettingsModal";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { ClassGoalLinkContext } from "../../features/schedule/ClassGoalLink";
import { classGoalSearch, ScheduleClassGoals, type ScheduleClassGoalAccess } from "./ScheduleClassGoals";
import styles from "./SchedulePage.module.css";

export function SchedulePage({ account, classGoals = null, boardLanes, canManage, canSetDefault, commands, courses, defaultSemesterId, error, instructors, isLoading, mode, onRetry, onScopeChange, onSemesterChange, programs, roadmapGroups, scope, selectedSemester, selectedSemesterId, semesters, sessions, window }: {
  account: { campusId: string; id: string; name: string };
  /** 학기 학습 목표. 관리자와 강사에게만 전달한다. */
  classGoals?: ScheduleClassGoalAccess | null;
  canManage: boolean;
  canSetDefault: boolean;
  commands: StudentAssignmentCommands & {
    deleteSemester: { execute: (input: DeleteSemesterInput) => Promise<unknown>; isPending: boolean };
    loadSemesterDeletionPreview: { execute: (id: string) => Promise<SemesterDeletionPreview>; isPending: boolean };
    createClass: { execute: (input: CreateScheduleClassInput) => Promise<unknown>; isPending: boolean };
    changeException: { execute: (input: SessionExceptionInput) => Promise<unknown>; isPending: boolean };
    editTodaySession: { execute: (input: UpdateTodaySessionInput) => Promise<unknown>; isPending: boolean };
    closeClass: { execute: (input: Pick<ScheduleClass, "id" | "name" | "version">) => Promise<unknown>; isPending: boolean };
    loadClassClosure: { execute: (classId: string) => Promise<ClassClosureImpact>; isPending: boolean };
    createSemester: { execute: (input: CreateSemesterInput) => Promise<unknown>; isPending: boolean };
    duplicateSemester: { execute: (input: DuplicateScheduleInput) => Promise<unknown>; isPending: boolean };
    loadClass: { execute: (classId: string) => Promise<ScheduleClass>; isPending: boolean };
    setDefaultSemester: { execute: (semesterId: string) => Promise<unknown>; isPending: boolean };
    updateClass: { execute: (input: UpdateScheduleClassInput) => Promise<unknown>; isPending: boolean };
    updateSemester: { execute: (input: UpdateSemesterInput) => Promise<unknown>; isPending: boolean };
  };
  courses: CourseDefinition[];
  defaultSemesterId: string;
  error: Error | null;
  isLoading: boolean;
  instructors: InstructorAccount[];
  mode: "admin" | "teacher";
  onRetry: () => void;
  onScopeChange: (scope: ScheduleScope) => void;
  onSemesterChange: (semesterId: string) => void;
  programs: LearningProgram[];
  boardLanes: Record<string, CurriculumLaneId>;
  roadmapGroups: RoadmapGroup[];
  scope: ScheduleScope;
  selectedSemester: AcademicSemester | undefined;
  selectedSemesterId: string;
  semesters: AcademicSemester[];
  sessions: ScheduleSession[];
  window: { from: string; to: string };
}) {
  const feedback = useActionFeedback();
  const [createOpen, setCreateOpen] = useState(false);
  const { confirmDiscard } = useDiscardConfirmation();
  const [createSemesterOpen, setCreateSemesterOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [renaming, setRenaming] = useState<ScheduleClass | null>(null);
  const [editingClass, setEditingClass] = useState<ScheduleClass | null>(null);
  const [rosterRevision, setRosterRevision] = useState(0);
  const [assignmentState, setAssignmentMode] = useState(false);
  const [assignmentClassId, setAssignmentClassId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const viewParam = params.get("view");
  const requestedView = viewParam === "month" || viewParam === "today" ? viewParam : "board";
  // 저장 중에는 뒤로 가기로 주소가 바뀌어도 보던 화면을 유지하고, 저장이 끝나면 주소의 보기로 옮긴다.
  const shownView = useRef<"board" | "month" | "today">(requestedView);
  const saving = commands.loadClass.isPending || commands.changeException.isPending || commands.deleteSemester.isPending || commands.duplicateSemester.isPending || commands.createSemester.isPending || commands.setDefaultSemester.isPending || commands.createClass.isPending || commands.updateClass.isPending || commands.closeClass.isPending || commands.editTodaySession.isPending || commands.updateEnrollments.isPending || commands.changeSessionStudent.isPending || commands.addTemporary.isPending || commands.updateSemester.isPending;
  if (!saving) shownView.current = requestedView;
  const scheduleView = shownView.current;
  // 학생 배정은 요일 시간표에서만 켜진다. 뒤로 가기로 다른 보기에 오면 배정을 끝낸다.
  const assignmentMode = assignmentState && scheduleView === "board";
  useEffect(() => { if (scheduleView !== "board") setAssignmentMode(false); }, [scheduleView]);
  // 사용자가 고른 보기는 기록에 남겨 뒤로 가기로 이전 보기를 되찾게 한다.
  const setScheduleView = (view: "board" | "month" | "today", replace = false) => {
    if (view === scheduleView) return;
    const next = new URLSearchParams(params);
    if (view === "board") next.delete("view"); else next.set("view", view);
    setParams(next, { replace });
  };
  const [boardView, setBoardView] = useState<ScheduleBoardView>();
  const groupingKey = `schedule.grouping.${account.campusId}.${account.id}`;
  const preferredGrouping = useMemo(() => {
    try { return globalThis.localStorage.getItem(groupingKey) === "room" ? "room" : "instructor"; }
    catch { return "instructor"; }
  }, [groupingKey, params]);
  const columnsParam = params.get("columns");
  const boardGrouping: ScheduleBoardGrouping = columnsParam === "room" || columnsParam === "instructor" ? columnsParam : preferredGrouping;
  const setBoardGrouping = (grouping: ScheduleBoardGrouping) => {
    const next = new URLSearchParams(params);
    try { globalThis.localStorage.setItem(groupingKey, grouping); } catch { /* 저장이 제한된 환경에서는 URL만 사용한다. */ }
    next.set("columns", grouping);
    setParams(next, { replace: true });
  };
  const [deletingSemester, setDeletingSemester] = useState<AcademicSemester | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [calendarSelection, setCalendarSelection] = useState<{ semesterId: string; date: string }>();
  const [eventEditor, setEventEditor] = useState<{ semester: AcademicSemester; date: string; entry?: CalendarEntry }>();
  const entries = useMemo(() => calendarEntries(selectedSemester), [selectedSemester]);
  const today = getKoreaDateTimeParts().date;
  const calendarDate = calendarSelection?.semesterId === selectedSemesterId ? calendarSelection.date : sessions[0]?.date ?? selectedSemester?.startDate ?? today;
  const selectDate = (date: string) => setCalendarSelection({ semesterId: selectedSemesterId, date });
  const editEvent = (date: string, entry?: CalendarEntry) => {
    if (selectedSemester) confirmDiscard(() => setEventEditor({ semester: selectedSemester, date, entry }));
  };
  const canEditViewedSemester = canManage && (mode !== "teacher" || selectedSemesterId === defaultSemesterId);
  const requestedCourse = params.get("newCourse");
  const initialCourse = courses.find(course => course.id === requestedCourse && course.status === "운영 중");
  const closeCreate = () => {
    setCreateOpen(false);
    if (requestedCourse) {
      const next = new URLSearchParams(params);
      next.delete("newCourse");
      setParams(next, { replace: true });
    }
  };
  const canAssign = canEditViewedSemester && (mode !== "teacher" || scope === "mine");
  const canEditClasses = canEditViewedSemester && mode === "admin";
  const canAddClass = canEditClasses && scheduleView !== "today";
  const canEditEvents = canEditClasses && selectedSemester?.calendarEvents !== undefined;
  const tabs = {
    id: "schedule", value: scheduleView,
    options: [
      { value: "today", label: "오늘 수업", disabled: assignmentMode || saving },
      { value: "board", label: "요일 시간표", disabled: saving },
      { value: "month", label: "월간 달력", disabled: assignmentMode || saving },
    ],
  } as const;
  const switchView = (view: typeof scheduleView) => {
    if (!saving) setScheduleView(view);
  };
  const settings = useCourseColors(`schedule.colors.${account.campusId}.${account.id}`, useMemo(() => createCourseAccentMap(roadmapGroups, boardLanes), [roadmapGroups, boardLanes]));
  const assignmentClasses = useMemo(() => Array.from(new Map(sessions.filter((session) => session.type === "regular").map((session) => [session.classId, { id: session.classId, name: session.className }])).values()), [sessions]);
  useEffect(() => { setAssignmentMode(false); setAssignmentClassId(null); setEditingClass(null); setRenaming(null); }, [selectedSemesterId]);
  const rename = (id: string) => { void feedback.run(() => commands.loadClass.execute(id).then(setRenaming)); };
  const [compact, setCompact] = useState(() => globalThis.matchMedia("(max-width: 640px)").matches);
  const [sheet, setSheet] = useState<"settings" | "more" | null>(null);
  const [boardTools, setBoardTools] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const media = globalThis.matchMedia("(max-width: 640px)");
    const resize = () => { setCompact(media.matches); setSheet(null); };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const moreTrigger = useRef<HTMLButtonElement | null>(null);
  const endAssignment = useRef<HTMLButtonElement>(null);
  const wasAssigning = useRef(false);
  useEffect(() => {
    if (assignmentMode) endAssignment.current?.focus();
    else if (wasAssigning.current) moreTrigger.current?.focus();
    wasAssigning.current = assignmentMode;
  }, [assignmentMode]);
  const semesterStatus = [
    !defaultSemesterId ? "현재 학기 미설정" : selectedSemesterId !== defaultSemesterId ? "다른 학기" : "",
    mode === "teacher" && scope === "campus" ? "전체 시간표" : "",
  ].filter(Boolean).join(" · ");
  // 후속 모달이 열릴 때 사라지는 시트 내부 버튼 대신 바깥 버튼을 복귀 대상으로 기록한다.
  const manageSemester = () => confirmDiscard(() => {
    settingsTrigger.current?.focus({ preventScroll: true });
    setSheet(null);
    setSettingsOpen(true);
  });
  const registerEvent = () => {
    if (sheet === "more") moreTrigger.current?.focus({ preventScroll: true });
    setSheet(null);
    editEvent(scheduleView === "month" ? calendarDate : today >= window.from && today <= window.to ? today : calendarDate);
  };
  const toggleAssignment = () => { setSheet(null); confirmDiscard(() => { setScheduleView("board", true); setAssignmentMode(!assignmentMode); }); };
  const semesterControls = <>
      <div className={styles.semesterControls}><label className={styles.semesterSelect}><span className="sr-only">조회할 시간표</span><select aria-label="조회할 시간표 선택" disabled={semesters.length === 0 || saving} onChange={(event) => { const id = event.target.value; confirmDiscard(() => onSemesterChange(id)); }} value={selectedSemesterId}>{semesters.length === 0 ? <option value="">등록된 학기 없음</option> : semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name}{semester.id === defaultSemesterId ? " · 현재" : ""}</option>)}</select></label>
        {canEditClasses && (compact
          ? <button className="ghost-button" type="button" disabled={saving} onClick={manageSemester}><CalendarCog aria-hidden="true" size={18} />학기 관리</button>
          : <IconButton label="학기 관리" disabled={saving} onClick={manageSemester} type="button"><Settings2 aria-hidden="true" size={18} /></IconButton>)}
      </div>
      {mode === "teacher" && <div className={styles.scopeTabs} aria-label="강사 시간표 범위"><button aria-pressed={scope === "mine"} onClick={() => onScopeChange("mine")} type="button">내 시간표</button><button aria-pressed={scope === "campus"} onClick={() => { setAssignmentMode(false); onScopeChange("campus"); }} type="button">전체 시간표</button></div>}
  </>;
  const context = (
    <div className={styles.context}><span>{selectedSemester ? `${selectedSemester.startDate} 시작 · ${selectedSemester.weekCount}주` : "학기 관리에서 첫 학기를 만들어 주세요."}</span><span>{!defaultSemesterId ? "현재 학기 미설정" : selectedSemesterId === defaultSemesterId ? "현재 학기" : "다른 학기 조회 중"}{!canEditViewedSemester ? " · 읽기 전용" : ""}</span>
      <div className={styles.courseTools}>
        <Link className="ghost-button" to="/curriculum"><BookOpen size={16} aria-hidden="true" />과정 관리</Link>
        {scheduleView === "board" && <CourseColors sessions={sessions} settings={settings} />}
      </div>
    </div>
  );
  const canOpenGoal = classGoals?.canOpen;
  const goalClassId = params.get("goals");
  const goalLink = useMemo(() => ({
    href: (session: ScheduleSession) => canOpenGoal && selectedSemesterId && canOpenGoal(session)
      ? `/schedule${classGoalSearch(session.classId, selectedSemesterId, params)}` : null,
    suspended: goalClassId !== null,
  }), [canOpenGoal, goalClassId, params, selectedSemesterId]);
  // 목표 화면에서 돌아오면 숨겨 두었던 시간표(보기·열린 패널·회차 상세)가 그대로 보이고 진입 링크로 초점을 돌린다.
  const returnFocus = useRef<string | null>(null);
  useEffect(() => {
    if (goalClassId !== null) { returnFocus.current = goalClassId; return; }
    const classId = returnFocus.current;
    returnFocus.current = null;
    if (classId) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-class-goal-link="${CSS.escape(classId)}"]`)?.focus());
  }, [goalClassId]);
  return <ClassGoalLinkContext.Provider value={goalLink}>{goalClassId !== null && <section className={styles.page}>
    <ScheduleClassGoals access={classGoals} sessions={sessions} semesters={semesters} selectedSemesterId={selectedSemesterId} />
  </section>}<div hidden={goalClassId !== null}><section className={styles.page}>
    <div className={styles.toolbar} aria-label="학기 시간표 선택 및 편집">
      {compact ? <>
        <button ref={settingsTrigger} type="button" className={`ghost-button ${styles.settingsTrigger}`} aria-haspopup="dialog" onClick={() => setSheet("settings")}>
          <SlidersHorizontal aria-hidden="true" size={17} />
          <span className={styles.semesterLabel}>
            <span><span className="sr-only">학기·보기 설정 </span>{selectedSemester?.name ?? "학기 선택"}</span>
            {semesterStatus && <small>{semesterStatus}</small>}
          </span>
        </button>
        <div className={styles.managementActions}>
          {canAddClass && !assignmentMode && <button type="button" className="primary-button" disabled={!selectedSemester || saving} onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" size={17} />수업 추가
          </button>}
          {assignmentMode && canAssign && <button ref={endAssignment} type="button" className="ghost-button" disabled={saving} onClick={toggleAssignment}>학생 배정 종료</button>}
          {(canAssign || canEditEvents) && <span hidden={assignmentMode}>
            <IconButton type="button" label="시간표 더보기" aria-haspopup="dialog" onClick={event => { moreTrigger.current = event.currentTarget; setSheet("more"); }}>
              <Ellipsis aria-hidden="true" size={18} />
            </IconButton>
          </span>}
        </div>
      </> : semesterControls}
      <PageTabs {...tabs} className={styles.viewSwitch} ariaLabel="시간표 화면 방식" onChange={switchView} />
      {!compact && <div className={styles.managementActions} aria-label="시간표 관리">
        {canEditEvents && !assignmentMode && <IconButton label="일정 등록" type="button" disabled={!selectedSemester || saving}
          onClick={registerEvent}><CalendarPlus aria-hidden="true" size={17} /></IconButton>}
        {canAssign && <><IconButton label={assignmentMode ? "학생 배정 종료" : "학생 배정"} aria-pressed={assignmentMode} disabled={assignmentClasses.length === 0 || saving} onClick={toggleAssignment} type="button"><UserRoundPlus size={17} /></IconButton>{canAddClass && <button className="primary-button" disabled={!selectedSemester || saving} onClick={() => setCreateOpen(true)} type="button"><Plus aria-hidden="true" size={17} /> 수업 추가</button>}</>}
      </div>}
    </div>
    {feedback.notice}
    {!compact && context}
    {sheet === "settings" && <Modal title="학기·보기 설정" placement="bottom" onClose={() => setSheet(null)}>
      <div className={styles.sheet}>
        {semesterControls}
        <div className={styles.boardTools} ref={setBoardTools} />
        {context}
      </div>
    </Modal>}
    {sheet === "more" && <Modal title="시간표 더보기" placement="bottom" onClose={() => setSheet(null)}>
      <div className={styles.sheet}>
        {canEditEvents && <button type="button" className="ghost-button" disabled={!selectedSemester || saving} onClick={registerEvent}><CalendarPlus size={17} aria-hidden="true" />일정 등록</button>}
        {canAssign && <button type="button" className="ghost-button" disabled={!assignmentClasses.length || saving} onClick={toggleAssignment}><UserRoundPlus size={17} aria-hidden="true" />학생 배정</button>}
      </div>
    </Modal>}
    {settingsOpen && <SemesterSettingsModal semester={selectedSemester} canSetDefault={canSetDefault} isDefault={selectedSemesterId === defaultSemesterId} isPending={commands.updateSemester.isPending || commands.setDefaultSemester.isPending} onClose={() => setSettingsOpen(false)} onCreate={() => { setSettingsOpen(false); setCreateSemesterOpen(true); }} onDuplicate={() => { setSettingsOpen(false); setDuplicateOpen(true); }} onSave={commands.updateSemester.execute} onDelete={canSetDefault && selectedSemester ? () => { setSettingsOpen(false); setDeletingSemester(selectedSemester); } : undefined} onSetDefault={commands.setDefaultSemester.execute} />}
    {deletingSemester && <SemesterDeleteModal semester={deletingSemester} onClose={() => setDeletingSemester(null)} onLoad={commands.loadSemesterDeletionPreview.execute} onDelete={commands.deleteSemester.execute} isPending={commands.deleteSemester.isPending} />}
    <PageTabPanels {...tabs} className={styles.panel}>
    {isLoading ? <LoadingSkeleton label="시간표를 불러오는 중" rows={6} variant="table" />
      : error ? <div className={styles.queryError} role="alert"><div><strong>시간표를 불러오지 못했습니다.</strong><span>{error.message}</span></div><button className="ghost-button" onClick={onRetry} type="button">다시 시도</button></div>
        : scheduleView === "today"
          ? <ScheduleToday onRename={canEditClasses ? rename : undefined} key={selectedSemesterId + scope} sessions={sessions} events={entries.filter((entry) => entry.date === today)} onEditEvent={canEditEvents ? (entry) => editEvent(entry.date, entry) : undefined} assignment={canAssign ? commands : undefined}
              rosterVisible={mode !== "teacher" || scope === "mine"} instructorId={mode === "teacher" ? account.id : undefined} onSave={canEditClasses ? commands.editTodaySession.execute : undefined} pending={saving} onReload={onRetry} />
          : scheduleView === "month"
          ? <ScheduleMonthCalendar onRename={canEditClasses ? rename : undefined} mode={mode} selectedDate={calendarDate} onSelectDate={selectDate} entries={entries} onEditEvent={canEditEvents ? editEvent : undefined} onAssignClass={canAssign ? setAssignmentClassId : undefined} onEditSession={canEditViewedSemester ? (session) => { void feedback.run(() => commands.loadClass.execute(session.classId).then(setEditingClass)); } : undefined} scope={scope} sessions={sessions} />
          : <ScheduleBoard onViewToggle={() => setSheet(null)} settingsTarget={compact ? boardTools : undefined} key={selectedSemesterId} initialView={boardView} onViewChange={setBoardView} highlightNow={today >= window.from && today <= window.to}
              assignmentCommands={commands} rosterRevision={rosterRevision} assignmentMode={assignmentMode} courseAccents={settings.accents}
              currentInstructor={mode === "teacher" ? account : null} mode={mode} scope={scope} sessions={sessions}
              grouping={boardGrouping} onGroupingChange={setBoardGrouping}
              instructors={instructors.map((instructor) => ({ id: instructor.id, name: instructor.displayName }))}
              onAssignClass={canAssign ? setAssignmentClassId : undefined}
              editor={canEditClasses && selectedSemester ? {
                changeException: commands.changeException.execute, reload: onRetry,
                semesterId: selectedSemester.id, semesterStart: selectedSemester.startDate, courses, programs, pending: saving, onAdvanced: setEditingClass, onRename: rename,
                instructors: instructors.map((instructor) => ({ id: instructor.id, name: instructor.displayName })),
                loadClass: commands.loadClass.execute, updateClass: commands.updateClass.execute, createClass: commands.createClass.execute,
                closure: { load: commands.loadClassClosure.execute, close: commands.closeClass.execute },
              } : undefined} />}
    </PageTabPanels>
    {eventEditor && <ScheduleDateEvent semester={eventEditor.semester} initialDate={eventEditor.date} entry={eventEditor.entry}
      pending={commands.updateSemester.isPending} onSave={commands.updateSemester.execute} onClose={() => setEventEditor(undefined)}
      onSaved={(date) => { selectDate(date); setEventEditor(undefined); if (scheduleView !== "today" || date !== today) requestAnimationFrame(() => setScheduleView("month")); }} />}
    {canEditClasses && (createOpen || (initialCourse && selectedSemester && !isLoading)) && <ScheduleClassCreateModal initialCourseId={initialCourse?.id} courses={courses} instructors={instructors} isPending={commands.createClass.isPending} onClose={closeCreate} onSave={commands.createClass.execute} programs={programs} selectedSemesterId={selectedSemesterId} semesters={semesters} />}
    {createSemesterOpen && <ScheduleSemesterCreateModal isPending={commands.createSemester.isPending} onClose={() => setCreateSemesterOpen(false)} onSave={commands.createSemester.execute} />}
    {duplicateOpen && <ScheduleDuplicateModal isPending={commands.duplicateSemester.isPending} onClose={() => setDuplicateOpen(false)} onSave={commands.duplicateSemester.execute} selectedSemesterId={selectedSemesterId} semesters={semesters} />}
    {canEditClasses && renaming && renaming.semesterId === selectedSemesterId && <ClassNameDialog current={renaming}
      pending={saving} onSave={commands.updateClass.execute} onClose={() => setRenaming(null)} />}
    {editingClass && <ScheduleClassEditModal courses={courses} instructors={instructors} closure={{ load: commands.loadClassClosure.execute, close: commands.closeClass.execute }} isPending={commands.updateClass.isPending} onClose={() => setEditingClass(null)} onSave={commands.updateClass.execute} programs={programs} scheduleClass={editingClass} semesters={semesters} />}
    {assignmentClassId && <StudentAssignmentDrawer onChange={() => setRosterRevision((value) => value + 1)} classes={assignmentClasses} commands={commands} initialClassId={assignmentClassId} onClose={() => setAssignmentClassId(null)} />}
  </section></div></ClassGoalLinkContext.Provider>;
}
