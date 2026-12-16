import { IconButton } from "../../shared/ui/IconButton";
import { Link } from "react-router-dom";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Settings, CalendarCheck2 } from "lucide-react";
import type { AttendanceRow, ClassStudentMemo, ClassStudentMemoInput } from "../../entities/models";
import { feedbackDeliveryKey, type FeedbackDelivery, type FeedbackDeliveryState, type FeedbackPhase, type FeedbackSemester, type FeedbackTarget, type TermFeedback } from "../../entities/feedback/api/feedback-mapper";
import type { OperationLog } from "../../entities/operation/api/operation-log-mapper";
import { TeacherClassJournalModal, type TeacherClassItem } from "../../features/dashboard/attendance/TeacherClassJournalModal";
import { TeacherFeedbackModal } from "../../features/feedback/TeacherFeedbackModal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { FormField, SelectControl } from "../../shared/ui/FormControls";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./TeacherDashboardPage.module.css";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import type { TeacherHomeWorkflow, TeacherWorksContext } from "../../entities/class-log/models";
import { ClassStartModal } from "../../features/teacher-session/ClassStartModal";
import { ClassEndModal } from "../../features/teacher-session/ClassEndModal";
import { MissingClassLogsPanel } from "../../features/teacher-session/MissingClassLogsPanel";
import { useSessionPrompts } from "../../features/teacher-session/useSessionPrompts";
import { sessionStage } from "../../features/teacher-session/session-reminders";
import { TeacherHandoffsPanel } from "../../features/teacher-session/TeacherHandoffsPanel";

import { SemesterLine } from "../../features/dashboard/SemesterLine";
import type { AcademicSemester } from "../../entities/schedule/api/schedule-repository";
import { nextTeachingDate, teacherAgendaDates } from "../../entities/schedule/teacher-agenda";
import { previousClassSessions } from "../../entities/class-log/previous-sessions";

export type { TeacherClassItem } from "../../features/dashboard/attendance/TeacherClassJournalModal";

type TeacherDashboardPageProps = {
  secondaryPanel: ReactNode;
  announcementPanel: ReactNode;
  dashboardError: ReactNode;
  currentSemester: AcademicSemester | undefined;
  scheduleLoading: boolean;
  scheduleError: Error | null;
  onRetrySchedule: () => void;
  attendanceRows: AttendanceRow[];
  attendanceError: Error | null;
  attendanceLoading: boolean;
  attendancePendingKeys: string[];
  canManageAttendance: boolean;
  canWriteFeedback: boolean;
  canReadStudents: boolean;
  classStudentMemos: ClassStudentMemo[];
  feedbackEntries: TermFeedback[];
  feedbackDeliveries: Record<string, FeedbackDeliveryState>;
  feedbackError: Error | null;
  feedbackIsLoading: boolean;
  feedbackIsSaving: boolean;
  feedbackIsSending: boolean;
  feedbackSemesters: FeedbackSemester[];
  feedbackTargets: FeedbackTarget[];
  operationPanel: ReactNode;
  operationRows: OperationLog[];
  onAddClassStudentMemo: (memo: ClassStudentMemoInput) => Promise<void>;
  onLoadClassStudentMemos: (context: Pick<ClassStudentMemo, "classKey" | "term" | "student" | "grade" | "course" | "teacher" | "date"> & { enrollmentId: string }) => Promise<void>;
  onAttendanceDateChange: (date: string) => void;
  onNotify: (message: string) => void;
  onRetryAttendance: () => void;
  onRetryFeedback: () => void;
  onSaveFeedback: (input: { target: FeedbackTarget; phase: FeedbackPhase; body: string; version: number | null }) => Promise<TermFeedback>;
  onSendFeedback: (entry: TermFeedback) => Promise<{ feedback: TermFeedback; delivery: FeedbackDelivery }>;
  onSetClassAttendance: (row: AttendanceRow, status: AttendanceRow["status"]) => Promise<void>;
  teacherName: string;
  teacherAccountId: string;
  teacherClasses: TeacherClassItem[];
  workflow: TeacherHomeWorkflow;
  worksReview?: (context: TeacherWorksContext) => ReactNode;
  onConfirmOperationLog: (row: OperationLog) => Promise<void>;
  operationPending: boolean;
  operationState: { isLoading: boolean; error: Error | null; retry: () => void };
};

const feedbackPhaseOptions: { value: FeedbackPhase; label: string }[] = [{ value: "beginning", label: "학기 초" }, { value: "middle", label: "학기 중" }, { value: "ending", label: "학기 마무리" }];

export function TeacherDashboardPage({ announcementPanel, secondaryPanel, dashboardError, currentSemester, scheduleLoading, scheduleError, onRetrySchedule, attendanceError, attendanceLoading, attendancePendingKeys, attendanceRows, canManageAttendance, canWriteFeedback, canReadStudents, classStudentMemos, feedbackDeliveries, feedbackEntries, feedbackError, feedbackIsLoading, feedbackIsSaving, feedbackIsSending, feedbackSemesters, feedbackTargets, onAttendanceDateChange, operationPanel, operationRows, onAddClassStudentMemo, onLoadClassStudentMemos, onNotify, onRetryAttendance, onRetryFeedback, onSaveFeedback, onSendFeedback, onSetClassAttendance, teacherAccountId, teacherClasses, teacherName, workflow, worksReview, onConfirmOperationLog, operationPending, operationState }: TeacherDashboardPageProps) {
  const [selectedTaskView, setTaskView] = useState<"records" | "feedback" | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [journalClassIndex, setJournalClassIndex] = useState<number | null>(null);
  const [feedbackPhase, setFeedbackPhase] = useState<FeedbackPhase>("beginning");
  const [feedbackTarget, setFeedbackTarget] = useState<FeedbackTarget | null>(null);
  const [feedbackSemesterId, setFeedbackSemesterId] = useState("");
  const prompts = useSessionPrompts(teacherClasses, workflow, !scheduleLoading && !scheduleError && Boolean(currentSemester), onRetrySchedule);
  useEffect(() => { workflow.query.setRange(currentSemester?.startDate ?? ""); }, [currentSemester?.startDate, workflow.query.setRange]);

  const taskTabRefs = useRef<Record<"records" | "feedback", HTMLButtonElement | null>>({ records: null, feedback: null });
  const teacherRecords = operationRows.filter((row) => row.canConfirm && row.mentions.some((account) => account.id === teacherAccountId));
  const today = getKoreaDateTimeParts().date;
  const termWeeks = useMemo(() => teacherAgendaDates(currentSemester, teacherClasses), [currentSemester, teacherClasses]);
  const defaultDate = nextTeachingDate(termWeeks, today);
  const selectedWeek = termWeeks.find((week) => week.iso === selectedDate)
    ?? termWeeks.find((week) => week.iso === defaultDate)
    ?? { iso: today, date: today, week: "수업일", breakWeek: false };
  const visibleTeacherClasses = teacherClasses.filter((item) => item.date === selectedWeek.iso);
  const semesters = feedbackSemesters;
  const visibleFeedbackTargets = feedbackTargets.filter((target) => target.semester.id === feedbackSemesterId
    && (target.enrollmentStatus === "enrolled" || target.enrollmentStatus === "paused")
    && target.phases.some(phase => phase.phase === feedbackPhase && phase.eligible));
  const phaseFeedback = feedbackEntries.filter((entry) => entry.semester.id === feedbackSemesterId && entry.phase === feedbackPhase);
  const teacherFeedbackDone = visibleFeedbackTargets.filter((target) => phaseFeedback.some((entry) => entry.enrollmentId === target.enrollmentId && entry.status === "sent")).length;
  const teacherFeedbackRate = visibleFeedbackTargets.length ? Math.round((teacherFeedbackDone / visibleFeedbackTargets.length) * 100) : 0;
  const feedbackPendingCount = Math.max(0, visibleFeedbackTargets.length - teacherFeedbackDone);
  const taskView = selectedTaskView ?? (teacherRecords.length || operationState.error ? "records" : "feedback");
  useEffect(() => { if (semesters.length > 0 && !semesters.some((semester) => semester.id === feedbackSemesterId)) setFeedbackSemesterId((semesters.find((semester) => semester.status === "current") ?? semesters[0]).id); }, [feedbackSemesterId, semesters]);

  useEffect(() => { setSelectedDate(null); setJournalClassIndex(null); }, [currentSemester?.id]);
  useEffect(() => { onAttendanceDateChange(selectedWeek.iso); }, [onAttendanceDateChange, selectedWeek.iso]);

  const handleTaskTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const currentView = event.target === taskTabRefs.current.records ? "records" : "feedback";
    const nextView = currentView === "records" ? "feedback" : "records";
    setTaskView(nextView);
    taskTabRefs.current[nextView]?.focus();
  };

  return (
    <section className={styles.home}>
      {currentSemester && <div className={styles.overview}><SemesterLine semester={currentSemester} today={today} /></div>}
      <div className={styles.primaryColumn}>
        <article className={`section-panel ${styles.agendaPanel}`}>
          <div className={styles.agendaHeading}>
            <div className={styles.agendaTitle}><h2>내 수업</h2></div>
            {termWeeks.length > 0 && <div className={styles.dateControls}>
              {selectedWeek.iso !== defaultDate && <button className={styles.todayButton} onClick={() => { setSelectedDate(defaultDate); setJournalClassIndex(null); }} type="button">오늘·다음 수업</button>}
              <select aria-label="내 수업 날짜" value={selectedWeek.iso} onChange={(event) => { setSelectedDate(event.target.value); setJournalClassIndex(null); }}>
                {termWeeks.map((week) => <option key={week.iso} value={week.iso}>{week.date} {week.week}{week.iso === today ? " · 오늘" : ""}</option>)}
              </select>
            </div>}
          </div>
          {dashboardError}
          {scheduleLoading ? <LoadingSkeleton label="현재 학기 수업을 불러오는 중" rows={2} /> : scheduleError ? <div className={styles.noClass} role="alert"><strong>현재 학기 수업을 불러오지 못했습니다.</strong><button className="ghost-button" onClick={onRetrySchedule} type="button">다시 불러오기</button></div> : !currentSemester ? <div className={styles.noClass} role="status"><strong>캠퍼스 현재 학기가 지정되지 않았습니다.</strong><span>관리자에게 시간표의 현재 학기 지정을 요청해 주세요.</span></div> : visibleTeacherClasses.length === 0 ? <div className={styles.noClass} role="status"><CalendarCheck2 size={18} /><strong>{selectedWeek.breakWeek ? "휴강일입니다." : "현재 학기에 배정된 수업이 없습니다."}</strong></div> : (
            <ol aria-label={`${selectedWeek.date} ${selectedWeek.week} 수업`} className={styles.classList}>
              {visibleTeacherClasses.map((item, index) => {
                const [start, end] = item.time.split("~").map((part) => part.trim());
                const stage = sessionStage(item, prompts.now);
                return (
                  <li className={styles.classCard} key={item.id} data-stage={stage}>
                    <time className={styles.classTime}><strong>{start}</strong>{end && <span> ~ {end}</span>}</time>
                    <div className={styles.classBody}>
                      <div className={styles.classTitle}><b>{item.course}</b>{item.room && <em>{item.room}</em>}<StatusBadge status={stage === "running" ? "진행 중" : stage === "ended" ? "수업 종료" : "예정"} /></div>
                      {item.roster.length === 0 ? <span className={styles.rosterEmpty}>배정된 학생이 없습니다.</span> : (
                        <ul aria-label={`${item.course} 학생 ${item.roster.length}명`} className={styles.roster}>
                          {item.roster.map((student) => <li key={student.id}>{canReadStudents ? <Link to={`/students?student=${encodeURIComponent(student.id)}&view=profile`}>{student.name}</Link> : student.name}<span>({student.grade})</span></li>)}
                        </ul>
                      )}
                    </div>
                    <div className={styles.classActions}>
                      {workflow.available.attendance && <button className={`primary-button ${styles.primaryAction}`} onClick={() => prompts.open(item, "start")} type="button">출결 확인</button>}
                      {workflow.available.records && stage === "ended" && <button className="ghost-button" onClick={() => prompts.open(item, "end")} type="button">수업 기록 쓰기</button>}
                      <IconButton label="수업 관리" disabled={!canManageAttendance} onClick={() => { onAttendanceDateChange(item.date); setJournalClassIndex(index); }} type="button"><Settings aria-hidden="true" size={17} /></IconButton>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </article>

        {operationPanel && <div className={styles.sharedArea}>{operationPanel}</div>}
        <div className={styles.missingArea}><MissingClassLogsPanel workflow={workflow} onOpen={session => prompts.open(session, "end")} /></div>
        {worksReview && <div className={styles.works}>{worksReview({ accountId: teacherAccountId, sessionIds: teacherClasses.map(item => item.id) })}</div>}
      </div>
      <aside aria-label="내 업무와 공지" className={styles.rail}>
        {announcementPanel}
        <article className={`section-panel ${styles.tasksPanel}`}>
          <div className={styles.taskTabs} onKeyDown={handleTaskTabKeyDown} role="tablist" aria-label="내 업무">
            <button aria-controls="teacher-records-panel" aria-selected={taskView === "records"} className={taskView === "records" ? styles.active : ""} id="teacher-records-tab" onClick={() => setTaskView("records")} ref={(node) => { taskTabRefs.current.records = node; }} role="tab" tabIndex={taskView === "records" ? 0 : -1} type="button">확인할 기록 <span>{teacherRecords.length}</span></button>
            <button aria-controls="teacher-feedback-panel" aria-selected={taskView === "feedback"} className={taskView === "feedback" ? styles.active : ""} id="teacher-feedback-tab" onClick={() => setTaskView("feedback")} ref={(node) => { taskTabRefs.current.feedback = node; }} role="tab" tabIndex={taskView === "feedback" ? 0 : -1} type="button">담당 학생 피드백 <span>{feedbackPendingCount}</span></button>
          </div>
          {taskView === "records" ? (
            <div aria-labelledby="teacher-records-tab" className={styles.mentionList} id="teacher-records-panel" role="tabpanel">
              <TeacherHandoffsPanel rows={teacherRecords} onConfirm={onConfirmOperationLog} pending={operationPending} state={operationState} />
            </div>
          ) : (
            <div aria-labelledby="teacher-feedback-tab" className={styles.feedbackView} id="teacher-feedback-panel" role="tabpanel">
              <div className={styles.feedbackControls}>
                <FormField className={styles.feedbackSemester} label="학기">
                  <SelectControl aria-label="피드백 학기" disabled={semesters.length === 0} onChange={(event) => setFeedbackSemesterId(event.target.value)} value={feedbackSemesterId}>
                    {semesters.length === 0 && <option value="">등록된 학기 없음</option>}
                    {semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name} · {semester.statusLabel}</option>)}
                  </SelectControl>
                </FormField>
                <div className={styles.feedbackPhase}>
                  <span>피드백 시기</span>
                  <SegmentedControl ariaLabel="피드백 시기" onChange={setFeedbackPhase} options={feedbackPhaseOptions} value={feedbackPhase} />
                </div>
              </div>
              <div className={styles.feedbackRate}>
                <div><strong>{teacherFeedbackRate}%</strong><span>{teacherFeedbackDone}/{visibleFeedbackTargets.length}건 전송 완료</span></div>
                <div aria-label={`피드백 ${teacherFeedbackRate}% 전송 완료`} aria-valuemax={100} aria-valuemin={0} aria-valuenow={teacherFeedbackRate} className={styles.feedbackProgress} role="progressbar"><span style={{ width: `${teacherFeedbackRate}%` }} /></div>
              </div>
              <div aria-label="담당 학생 피드백 대상" className={styles.feedbackList}>
                {feedbackIsLoading ? <LoadingSkeleton label="피드백 대상을 불러오는 중" rows={4} /> : feedbackError ? <div className={styles.feedbackState} role="alert"><strong>피드백을 불러오지 못했습니다.</strong><button className="ghost-button" onClick={onRetryFeedback} type="button">다시 불러오기</button></div> : visibleFeedbackTargets.length === 0 ? <div className={styles.feedbackState} role="status">이 학기에 작성할 피드백이 없습니다.</div> : visibleFeedbackTargets.map((target) => {
                  const status = phaseFeedback.find((entry) => entry.enrollmentId === target.enrollmentId)?.statusLabel ?? "작성 필요";
                  return <button className={styles.feedbackRow} disabled={!canWriteFeedback} key={`${target.enrollmentId}-${target.semester.id}`} onClick={() => setFeedbackTarget(target)} type="button"><span className={styles.feedbackIdentity}><strong>{target.student.name}</strong><span>{target.course.name} · {target.instructor?.name ?? "강사 미배정"}</span></span><StatusBadge status={status} /></button>;
                })}
              </div>
            </div>
          )}
        </article>
        {secondaryPanel}
      </aside>
      {workflow.available.attendance && prompts.selection?.kind === "start" && <ClassStartModal messages={workflow.messages} scope={workflow.scopeKey ?? ""} key={prompts.selection.session.id} session={prompts.selection.session} onLoad={workflow.commands.loadAttendance.execute} onSave={workflow.commands.saveAttendance.execute} onClose={prompts.close} />}
      {workflow.available.records && prompts.selection?.kind === "end" && <ClassEndModal key={prompts.selection.session.id} session={prompts.selection.session} accountId={teacherAccountId} scopeKey={workflow.scopeKey ?? teacherAccountId} canReadAttendance={workflow.available.attendance} onLoadAttendance={workflow.commands.loadAttendance.execute} onLoad={workflow.commands.loadLog.execute} onLoadNote={workflow.commands.loadNote.execute} previousSessions={previousClassSessions(teacherClasses, prompts.selection.session)} onLoadProgressPlan={workflow.commands.loadProgressPlan.execute} onSave={workflow.commands.saveLog.execute} onClose={prompts.close} onRecovered={workflow.refreshAfterSave} onContinueFeedback={canWriteFeedback ? () => { prompts.close(); setTaskView("feedback"); requestAnimationFrame(() => taskTabRefs.current.feedback?.focus()); } : undefined} />}
      {journalClassIndex !== null && (
        <TeacherClassJournalModal
          attendanceError={attendanceError}
          attendanceLoading={attendanceLoading}
          attendancePendingKeys={attendancePendingKeys}
          classItem={visibleTeacherClasses[journalClassIndex]}
          classStudentMemos={classStudentMemos}
          date={selectedWeek.iso}
          onAddClassStudentMemo={onAddClassStudentMemo}
          onLoadClassStudentMemos={onLoadClassStudentMemos}
          onClose={() => setJournalClassIndex(null)}
          onNotify={onNotify}
          onRetryAttendance={onRetryAttendance}
          attendanceRows={attendanceRows}
          canManageAttendance={canManageAttendance}
          onSetClassAttendance={onSetClassAttendance}
          teacher={teacherName}
          weekLabel={`${selectedWeek.week} · ${selectedWeek.date}`}
        />
      )}
      {feedbackTarget && (() => { const entry = phaseFeedback.find((item) => item.enrollmentId === feedbackTarget.enrollmentId); return <TeacherFeedbackModal delivery={entry ? feedbackDeliveries[feedbackDeliveryKey(entry.id, entry.version)] : undefined} entry={entry} isSaving={feedbackIsSaving} isSending={feedbackIsSending} onClose={() => setFeedbackTarget(null)} onSaveDraft={onSaveFeedback} onSend={onSendFeedback} phase={feedbackPhase} target={feedbackTarget} />; })()}
    </section>
  );
}
