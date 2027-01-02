import type { SendStudentChange } from "../../entities/student/api/student-grid-repository";
import { StudentGrid } from "../../features/students/StudentGrid";
import { gradeOptions, schoolGrade } from "../../entities/student/school-year";
import type { StudentLabeler } from "../../entities/student/student-label";
import { List, Table2, UserPlus } from "lucide-react";
import { StudentAssessmentSummary, type StudentAssessmentQuery } from "../../features/students/StudentAssessmentSummary";
import { AttendanceCounts, OperationFailure, StudentOperationSummary } from "../../features/students/StudentOperationSummary";
import type { OperationQuery, OperationSummaries } from "../../entities/student/api/student-operation-repository";
import { StudentFullProfile } from "../../features/students/StudentFullProfile";
import { studentEnrollmentHistory } from "../../entities/student/student-enrollment-history";
import { StudentEnrollmentHistory } from "../../features/students/StudentEnrollmentHistory";
import { ParentLinksPanel } from "../../features/parent-links/ParentLinksPanel";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { StudentParentLinkSummary, type StudentParentLinkQuery } from "../../features/students/StudentParentLinkSummary";
import { StudentProfileRecords, type StudentProfileRecordsQuery } from "../../features/students/StudentProfileRecords";
import { StudentPortfolioTab, type StudentPortfolioState } from "./StudentPortfolioTab";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { StudentAccountHandoffPanel, type StudentAccountHandoff } from "../../features/accounts/StudentAccountHandoffPanel";
import type { StudentStatusDto } from "../../entities/student/api/student-directory-dto";
import type { FeedbackContact, FeedbackContactChannel, FeedbackDelivery, FeedbackDeliveryHistory, FeedbackDeliveryState, FeedbackPhase, FeedbackSemester, FeedbackTarget, TermFeedback } from "../../entities/feedback/api/feedback-mapper";
import type { StudentDetail, StudentDirectoryItem, StudentOperation } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentOnboardingInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import type { CourseDefinition, LearningProgram, RoadmapGroup } from "../../entities/models";
import { StudentLifecyclePanel, type StudentLifecycleControl } from "../../features/students/StudentLifecyclePanel";
import { StudentDirectoryDetail } from "../../features/students/StudentDirectoryDetail";
import type { GuardianConsentControl } from "../../features/students/GuardianContactList";
import { StudentOperationHistory } from "../../features/students/StudentOperationHistory";
import { StudentRegistrationModal } from "../../features/students/StudentRegistrationModal";
import { StudentCurriculumPosition, type StudentCurriculumPositionSource } from "../../features/students/StudentCurriculumPosition";
import { StudentSpreadsheetView } from "../../features/students/StudentSpreadsheetView";
import type { PortalReportAccess } from "../../entities/portal-report/models";
import { StudentFeedbackSection } from "../../features/feedback/StudentFeedbackSection";
import { StudentContestRecordPanel } from "../../features/students/StudentContestRecordPanel";
import type { StudentContestRecord, StudentContestRecordInput } from "../../entities/student/api/student-contest-record-repository";
import { StudentCertificationPanel } from "../../features/students/StudentCertificationPanel";
import { StudentExternalAccountPanel } from "../../features/students/StudentExternalAccountPanel";
import type { StudentExternalAccount } from "../../entities/student/api/student-external-account-mapper";
import type { StudentExternalAccountInput } from "../../entities/student/api/student-external-account-repository";
import type { CertificationMaster, StudentCertification } from "../../entities/student/api/student-certification-mapper";
import type { StudentCertificationInput } from "../../entities/student/api/student-certification-repository";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { Pagination } from "../../shared/ui/Pagination";
import type { PlannedAbsence } from "../../entities/attendance/planned-absence";
import styles from "./StudentDirectoryPage.module.css";

type Props = {
  assessment: StudentAssessmentQuery; stageNames: Record<string, string>;
  operationSummary: { list: OperationQuery<OperationSummaries>; detail: OperationQuery<OperationSummaries>; plannedAbsences?: OperationQuery<PlannedAbsence[]>; semesterId: string };
  instructors: { id: string; displayName: string }[];
  /** 배치 권한이 있을 때만 전달한다. 학습 위치는 커리큘럼 학생 배치에서만 바꾼다. */
  curriculumPosition?: StudentCurriculumPositionSource;
  lifecycle: StudentLifecycleControl;
  parentLinks: ParentLinksWorkspace;
  profileParentLink: StudentParentLinkQuery; profileAttendance: StudentProfileRecordsQuery; profileMakeups: StudentProfileRecordsQuery; profileNotes: StudentProfileRecordsQuery;
  portfolio: StudentPortfolioState; canUsePortfolio: boolean; canReadLearning: boolean;
  accountHandoff: StudentAccountHandoff;
  canManage: boolean;
  canWriteFeedback: boolean;
  /** 관리자와 피드백 작성 권한이 있는 강사에게만 주는 학기 리포트 상태 조회·이동. */
  feedbackReports?: { access: Pick<PortalReportAccess, "load">; open: (search: string) => void };
  canManageCertifications: boolean;
  certifications: {
    query: { data: { records: StudentCertification[]; masters: CertificationMaster[] }; isLoading: boolean; error: Error | null; retry: () => void };
    commands: {
      createRecord: { execute: (input: StudentCertificationInput) => Promise<void>; isPending: boolean; error: Error | null };
      updateRecord: { execute: (input: { recordId: string; version: number; input: Omit<StudentCertificationInput, "certificationId"> }) => Promise<void>; isPending: boolean; error: Error | null };
      deleteRecord: { execute: (input: { recordId: string; version: number }) => Promise<void>; isPending: boolean; error: Error | null };
    };
  };
  contestRecords?: {
    query: { data: { records: StudentContestRecord[]; contests: { id: string; name: string; organizer: string }[] }; isLoading: boolean; error: Error | null; retry: () => void };
    commands: {
      create: { execute: (input: StudentContestRecordInput) => Promise<void>; isPending: boolean };
      update: { execute: (input: { recordId: string; version: number; input: StudentContestRecordInput }) => Promise<void>; isPending: boolean };
      remove: { execute: (input: { recordId: string; version: number }) => Promise<void>; isPending: boolean };
    };
  };
  externalAccounts: {
    query: { data: { items: StudentExternalAccount[] }; isLoading: boolean; error: Error | null; retry: () => void };
    commands: {
      create: { execute: (input: StudentExternalAccountInput) => Promise<void>; isPending: boolean; error: Error | null };
      update: { execute: (input: { accountId: string; version: number; input: StudentExternalAccountInput & { active: boolean } }) => Promise<void>; isPending: boolean; error: Error | null };
      deactivate: { execute: (input: { accountId: string; version: number }) => Promise<void>; isPending: boolean; error: Error | null };
    };
  };
  curriculum: {
    query: { data: { courses: CourseDefinition[]; programs: LearningProgram[]; roadmapGroups: RoadmapGroup[]; selectedCourseId: string | null }; setSelectedCourseId: (courseId: string) => void };
  };
  feedback: { query: { data: { deliveries: Record<string, FeedbackDeliveryState>; entries: TermFeedback[]; semesters: FeedbackSemester[]; targets: FeedbackTarget[] }; isLoading: boolean; error: Error | null; retry: () => void }; commands: { saveDraft: { execute: (input: { target: FeedbackTarget; phase: FeedbackPhase; body: string; version: number | null }) => Promise<TermFeedback>; isPending: boolean }; send: { execute: (input: TermFeedback | { entry: TermFeedback; guardianRelationId?: string }) => Promise<{ feedback: TermFeedback; delivery: FeedbackDelivery }>; isPending: boolean }; recordContact: { execute: (input: { target: FeedbackTarget; phase: FeedbackPhase; channel: FeedbackContactChannel; guardianRelationId?: string; contactedAt: string; note: string; idempotencyKey: string }) => Promise<FeedbackContact>; isPending: boolean } } };
  registrationSessions: ScheduleSession[];
  query: {
    data: { labelStudent: StudentLabeler; items: StudentDirectoryItem[]; page: number; totalElements: number; totalPages: number; detail: StudentDetail | null; selectedId: string | null; filters: { keyword: string; grade: string; status?: StudentStatusDto } };
    isInitialLoading: boolean; isLoading: boolean; detailLoading: boolean; error: Error | null; retry: () => void; select: (id: string | null) => void;
    setKeyword: (value: string) => void; setGrade: (value: string) => void; setStatus: (value?: StudentStatusDto) => void; setPage: (value: number) => void;
    spreadsheet: { data: { items: StudentDirectoryItem[] }; isLoading: boolean; error: Error | null; load: (filters: { keyword: string; grade: string; status?: StudentStatusDto }) => Promise<void> };
    operations: { data: { items: StudentOperation[]; totalElements: number }; isLoading: boolean; error: Error | null; retry: () => void }; messageHistory: FeedbackDeliveryHistory[]; contactHistory: FeedbackContact[];
  };
  commands: {
    grid: { execute: SendStudentChange };
    addClass: { execute: (input: { studentId: string; classId: string; effectiveDate: string; idempotencyKey: string }) => Promise<void>; isPending: boolean };
    create: { execute: (input: StudentOnboardingInput) => Promise<string>; isPending: boolean; error: Error | null };
    updateProfile: { execute: (input: StudentProfileInput) => Promise<void>; isPending: boolean };
    replaceGuardians: { execute: (input: { studentId: string; guardians: GuardianRelationInput[] }) => Promise<void>; isPending: boolean };
    changeSmsConsent: { execute: GuardianConsentControl["onChange"]; isPending: boolean };
  };
  /** ADMIN·STAFF may change a guardian's text message opt-out; other roles read it. */
  canChangeSmsConsent: boolean;
};

export function StudentDirectoryPage({ canReadLearning, feedbackReports, assessment, stageNames, operationSummary, instructors, curriculumPosition, lifecycle: lifecycleControl, parentLinks, profileParentLink, profileAttendance, profileMakeups, profileNotes, portfolio, canUsePortfolio, accountHandoff, query, commands, canManage, canChangeSmsConsent, canWriteFeedback, canManageCertifications, certifications, contestRecords, curriculum, externalAccounts, feedback, registrationSessions }: Props) {
  const lifecycle = { ...lifecycleControl, semesterSummary: <StudentOperationSummary weeksOnly query={operationSummary.detail} /> };
  const { labelStudent, items, totalElements, totalPages, page, detail, selectedId, filters } = query.data;
  const [searchParams, setSearchParams] = useSearchParams();
  const isProfile = searchParams.get("view") === "profile";
  const Detail = isProfile ? StudentFullProfile : StudentDirectoryDetail;
  const requestedStudentId = searchParams.get("student");
  const focusGuardianId = searchParams.get("guardian");
  // URL changes drive selection; registration already selects its newly created student.
  useEffect(() => { if (selectedId !== requestedStudentId) query.select(requestedStudentId); }, [requestedStudentId, query.select]);
  const selectStudent = (id: string | null) => { const next = new URLSearchParams(searchParams); next.delete("view"); next.delete("tab"); next.delete("guardian"); if (id) next.set("student", id); else next.delete("student"); setSearchParams(next); };
  const registrationSelection = useRef(false);
  useEffect(() => { if (registrationSelection.current && selectedId) { registrationSelection.current = false; const next = new URLSearchParams(searchParams); next.set("student", selectedId); setSearchParams(next, { replace: true }); } }, [selectedId, searchParams, setSearchParams]);
  const [registeredId, setRegisteredId] = useState<string | null>(null);
  const [grid, setGrid] = useState<"create" | StudentDirectoryItem[] | null>(null);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "spreadsheet">(canManage ? "spreadsheet" : "list");
  const registrationClasses = useMemo(() => [...new Map([...registrationSessions].sort((a, b) => a.date.localeCompare(b.date)).map((session) => [session.classId, { lastSessionDate: session.date, id: session.classId, name: session.className, courseId: session.courseId, courseName: session.courseName }])).values()], [registrationSessions]);
  const registrationStages = useMemo(() => curriculum.query.data.roadmapGroups.flatMap((group) => group.items.map((stage) => ({ id: stage.id, courseId: stage.courseId, label: `${group.label} · ${stage.courseName}` }))), [curriculum.query.data.roadmapGroups]);
  useEffect(() => {
    if (isProfile || viewMode !== "spreadsheet") return;
    const timeoutId = window.setTimeout(() => void query.spreadsheet.load(filters), 200);
    return () => window.clearTimeout(timeoutId);
  }, [filters.grade, filters.keyword, filters.status, query.spreadsheet.load, viewMode, isProfile]);
  const positionPanel = selectedId ? <StudentCurriculumPosition studentId={selectedId} source={curriculumPosition} legacyStageLabel={detail?.progresses.map(item => item.stage?.name).filter(Boolean).join(" · ") || null} /> : null;
  const learningLink = canReadLearning && detail && <Link className="ghost-button" to={`/students/${detail.id}/learning${isProfile ? "?from=profile" : ""}`}>학습 현황 자세히 보기</Link>;
  const selectedPanel = selectedId ? <Detail summaryPanel={<StudentOperationSummary query={operationSummary.detail} plannedAbsences={operationSummary.plannedAbsences} />} editControl={{ position: positionPanel, classes: registrationClasses, onAddClass: commands.addClass.execute, onReload: () => { query.retry(); lifecycle.query.retry(); } }} lifecycleActions={isProfile ? <StudentLifecyclePanel actionsOnly control={lifecycle} name={detail?.name ?? "학생"} classes={registrationClasses} /> : undefined} historyPanel={<StudentEnrollmentHistory entries={studentEnrollmentHistory(lifecycle.query.data)} isLoading={lifecycle.query.isLoading} error={lifecycle.query.error} onRetry={lifecycle.query.retry} />} prominentAccount={registeredId === selectedId} canManageStatus={lifecycle.canManage} lifecyclePanel={<StudentLifecyclePanel hideActions={isProfile} control={lifecycle} name={detail?.name ?? "학생"} classes={registrationClasses} />} key={selectedId} parentLinkPanel={<StudentParentLinkSummary query={profileParentLink}><ParentLinksPanel key={selectedId} workspace={parentLinks} studentId={selectedId} onRefresh={profileParentLink.retry} /></StudentParentLinkSummary>} attendancePanel={<><StudentOperationSummary query={operationSummary.detail} plannedAbsences={operationSummary.plannedAbsences} /><StudentProfileRecords title="출결 기록" query={profileAttendance} /><StudentProfileRecords title="보강 기록" query={profileMakeups} /></>} notesPanel={<StudentProfileRecords title="수업노트" query={profileNotes} />} portfolioPanel={canUsePortfolio && detail ? <StudentPortfolioTab key={detail.id} studentId={detail.id} studentName={detail.name} courses={detail.enrollments.map(item => ({ id: item.courseId, name: item.courseName }))} portfolio={portfolio} /> : <p>작품은 관리자와 담당 강사가 확인할 수 있습니다.</p>} accountPanel={<StudentAccountHandoffPanel key={selectedId} student={{ id: selectedId, name: detail?.name ?? "학생" }} handoff={accountHandoff} newlyRegistered={registeredId === selectedId} />} canManage={canManage} contestPanel={contestRecords && <StudentContestRecordPanel canManage={canManageCertifications} contests={contestRecords.query.data.contests} error={contestRecords.query.error} isLoading={contestRecords.query.isLoading} isPending={Object.values(contestRecords.commands).some((command) => command.isPending)} onCreate={contestRecords.commands.create.execute} onDelete={contestRecords.commands.remove.execute} onRetry={contestRecords.query.retry} onUpdate={contestRecords.commands.update.execute} records={contestRecords.query.data.records} />} certificationPanel={<StudentCertificationPanel canManage={canManageCertifications} error={certifications.query.error} isLoading={certifications.query.isLoading} isPending={Object.values(certifications.commands).some((command) => command.isPending)} masters={certifications.query.data.masters} onCreate={certifications.commands.createRecord.execute} onDelete={certifications.commands.deleteRecord.execute} onRetry={certifications.query.retry} onUpdate={certifications.commands.updateRecord.execute} records={certifications.query.data.records} />} error={query.error} externalAccountPanel={<StudentExternalAccountPanel accounts={externalAccounts.query.data.items} canManage={canManage} error={externalAccounts.query.error} isLoading={externalAccounts.query.isLoading} isPending={Object.values(externalAccounts.commands).some((command) => command.isPending)} onCreate={externalAccounts.commands.create.execute} onDeactivate={externalAccounts.commands.deactivate.execute} onRetry={externalAccounts.query.retry} onUpdate={externalAccounts.commands.update.execute} />} feedbackPanel={<StudentFeedbackSection canWrite={canWriteFeedback} contactHistory={query.contactHistory} entries={feedback.query.data.entries} error={feedback.query.error} guardians={detail?.guardians ?? []} isLoading={feedback.query.isLoading} isRecordingContact={feedback.commands.recordContact.isPending} messageHistory={query.messageHistory} onRecordContact={feedback.commands.recordContact.execute} onRetry={feedback.query.retry} semesters={feedback.query.data.semesters} studentId={selectedId} targets={feedback.query.data.targets} reportAccess={feedbackReports?.access} onOpenReport={feedbackReports?.open} />} guardianConsent={{ canChange: canChangeSmsConsent, isPending: commands.changeSmsConsent.isPending, onChange: commands.changeSmsConsent.execute }} focusGuardianId={focusGuardianId} guardiansPending={commands.replaceGuardians.isPending} isLoading={query.detailLoading} onBack={() => selectStudent(isProfile ? selectedId : null)} onRetry={query.retry} onSaveGuardians={commands.replaceGuardians.execute} onSaveProfile={async (input) => { await commands.updateProfile.execute(input); lifecycle.query.retry(); }} operationPanel={<StudentOperationHistory error={query.operations.error} isLoading={query.operations.isLoading} onRetry={query.operations.retry} operations={query.operations.data.items} totalElements={query.operations.data.totalElements} />} profilePending={commands.updateProfile.isPending} progressPanel={detail ? <>{learningLink}<StudentAssessmentSummary query={assessment} stageNames={stageNames} />{positionPanel}</> : null} student={detail} /> : null;
  if (isProfile && selectedId) return selectedPanel;

  return <section className={styles.page} data-selected={Boolean(selectedId)}>
    <article className={`section-panel ${styles.panel}`}>
      <div className={styles.directoryActions}>
        <div className={styles.viewSwitch} role="group" aria-label="학생 목록 보기 방식">
          <button aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")} type="button"><List aria-hidden="true" size={16} /> 목록</button>
          <button aria-pressed={viewMode === "spreadsheet"} onClick={() => setViewMode("spreadsheet")} type="button"><Table2 aria-hidden="true" size={16} /> 전체 정보</button>
        </div>
        {canManage && <button className="primary-button" onClick={() => setRegistrationOpen(true)} type="button"><UserPlus aria-hidden="true" size={18} /> 학생 등록</button>}
      </div>
      <div className={styles.toolbar}>
        <label><span>검색</span><input aria-label="학생 검색" onChange={(event) => query.setKeyword(event.target.value)} placeholder="학생명, 보호자, 과정 검색" value={filters.keyword} /></label>
        <div className={styles.filters}><label><span>학년</span><select aria-label="학년 필터" onChange={(event) => query.setGrade(event.target.value)} value={filters.grade}><option value="">전체</option>{["초등", "중등", "고등", ...gradeOptions.filter(grade => grade.startsWith("대"))].map(grade => <option key={grade} value={grade}>{grade === schoolGrade(grade, "active") ? grade : `${grade} (${schoolGrade(grade, "active")})`}</option>)}</select></label>
        <label><span>상태</span><select aria-label="학생 상태 필터" onChange={(event) => query.setStatus((event.target.value || undefined) as StudentStatusDto | undefined)} value={filters.status ?? ""}><option value="">전체 상태</option><option value="TEMPORARY">임시 원생</option><option value="ACTIVE">재원</option><option value="WAITING">대기</option><option value="PAUSED">휴원</option><option value="WITHDRAWN">퇴원</option></select></label></div>
      </div>
    </article>
    <div className={styles.workspace}><article className={`section-panel ${styles.panel}`}>
      <AsyncStateNotice error={query.error} isLoading={query.isInitialLoading} isPending={false} onRetry={query.retry} />
      <p className={styles.resultsSummary} role="status">{query.isLoading ? "검색 중" : `${totalElements}명`}{operationSummary.list.data?.scope === "ASSIGNED" && " · 담당 학생 기준"}</p>
      {operationSummary.list.error && <OperationFailure error={operationSummary.list.error} onRetry={operationSummary.list.retry} />}
      {!query.isLoading && items.length === 0 ? <div className="empty-state">권한 범위와 조건에 맞는 학생이 없습니다.</div> : viewMode === "spreadsheet" ? <StudentSpreadsheetView onEdit={canManage && !query.isLoading ? setGrid : undefined} error={query.spreadsheet.error} isLoading={query.spreadsheet.isLoading} onRetry={() => query.spreadsheet.load(filters)} onSelect={selectStudent} rows={query.spreadsheet.data.items} /> : <div className={styles.table} role="table" aria-label="학생 목록">
        <div className={styles.head} role="row"><span>학생</span><span>보호자</span><span>수강 과정</span><span>단계</span><span>상태</span><span>최근 4주 출결{operationSummary.list.data?.items[0] && <small>{operationSummary.list.data.items[0].attendanceSummary.from} ~ {operationSummary.list.data.items[0].attendanceSummary.to}</small>}</span><span>미작성 피드백</span></div>
        {items.map((student) => {
          const { data, error, isLoading } = operationSummary.list;
          const summary = data?.items.find(item => item.studentId === student.id);
          const unavailable = error ? "요약 오류" : isLoading ? "요약 불러오는 중" : !data ? "현재 학기 미설정" : null;
          const summaryState = unavailable ?? (student.enrollments.length ? "학기 정보 확인 필요" : "해당 학기 수강 없음");
          const fallback = unavailable ?? <span role="img" aria-label="기록 없음">—</span>;
          return <button className={styles.row} aria-selected={selectedId === student.id} key={student.id} onClick={() => selectStudent(student.id)} role="row" type="button">
          <strong>{student.name}<small>{labelStudent(student, schoolGrade(student.grade, student.status)).detail}</small></strong>
          <span>{student.primaryGuardian ? <>{student.primaryGuardian.relationshipLabel ?? "보호자"}<span className={styles.phone}>{student.primaryGuardian.phone}</span></> : "보호자 미연결"}</span>
          <span>{student.enrollments.map((item) => item.courseName).join(", ") || (summary ? "과정 확인 필요" : "—")}<small className={styles.instructors}>{summary ? summary.instructorIds.map(id => instructors.find(item => item.id === id)?.displayName ?? items.flatMap(item => item.enrollments).find(item => item.instructor?.id === id)?.instructor?.name ?? "강사 이름 확인 필요").join(", ") || "담당 강사 미배정" : summaryState}</small></span>
          <span>{student.progresses.map((item) => item.stage?.name ?? "진단 전").join(", ") || "단계 미등록"}</span>
          <StatusBadge status={student.statusLabel} />
          <span className={styles.summaryCell} data-missing={!summary}>{summary ? <AttendanceCounts value={summary.attendanceSummary} /> : fallback}</span>
          <span className={styles.summaryCell} data-missing={!summary}>{summary ? `미작성 ${summary.unwrittenFeedbackCount}건` : fallback}</span>
        </button>; })}
      </div>}
      {viewMode === "list" && <Pagination className={styles.pagination} label="학생 목록 페이지" onPageChange={query.setPage} page={page} totalPages={totalPages} />}
    </article>
    {selectedPanel && <aside className={styles.detail} aria-label="학생 읽기 패널">{selectedPanel}</aside>}</div>
    {grid && canManage && <StudentGrid students={grid === "create" ? undefined : grid}
      classes={registrationClasses} stages={registrationStages} seatHolds={lifecycle.canManage ? lifecycle.seatHolds : undefined}
      send={commands.grid.execute} onClose={refresh => {
        setGrid(null);
        if (refresh) query.retry();
      }} />}
    {registrationOpen && <StudentRegistrationModal onMultiple={() => { setRegistrationOpen(false); setGrid("create"); }} sessions={registrationSessions} seatHolds={lifecycle.canManage ? lifecycle.seatHolds : undefined} classes={registrationClasses} error={commands.create.error} isPending={commands.create.isPending} onClose={() => setRegistrationOpen(false)} onSubmit={async (input) => { registrationSelection.current = true; try { const id = await commands.create.execute(input); setRegisteredId(id); setRegistrationOpen(false); } catch (error) { registrationSelection.current = false; throw error; } }} stages={registrationStages} />}
  </section>;
}
