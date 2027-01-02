import { WireContractError } from "../shared/api/wire-contract";
import { isExceptionalApiError } from "../shared/api/api-error";
import { useCommandFeedback } from "../shared/lib/command-feedback";
import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { PageId, UserRole } from "../entities/models";
import { getAttendanceRoute, getAvailablePages, getPageFromPath, pagePaths, pageTitles, roleConfig } from "./navigation";
import { canRequestFeedback, canRequestOperationLogs, canRequestSchedule, canRequestStudentDirectory, emptyAccountPermissions, getAccountPermissions } from "../entities/session/accounts";
import { SessionRestoreGate } from "../features/auth/SessionRestoreGate";
import { useSession } from "../features/auth/useSession";
import { ManagedAccountSecretModal } from "../features/accounts/ManagedAccountSecretModal";
import { StudentAccountSecretModal } from "../features/accounts/StudentAccountSecretModal";
import { NotificationDrawer } from "../features/notifications/NotificationDrawer";
import { LoginPage } from "../pages/auth/LoginPage";
import { PasswordChangePage } from "../pages/auth/PasswordChangePage";
import { AssessmentExamPage } from "../pages/testing/AssessmentExamPage";
import { AssessmentResultPage } from "../pages/testing/AssessmentResultPage";
import { useLmsData } from "./state/useLmsData";
import { useModalOpen } from "../shared/ui/Modal";
import { PageLoadSuccess } from "./PageErrorBoundary";
import { AuthenticatedPage } from "./AuthenticatedPage";
import { activateKioskMode } from "./kiosk-mode";
import { getDataRequirements } from "./data-requirements";
import { usePageArrival } from "./usePageArrival";
import { ToastNotice, useToastNotice } from "../shared/ui/ToastNotice";
import { CampusNavigation } from "./CampusNavigation";
import { SkipToContent } from "../shared/ui/SkipToContent";
import styles from "./App.module.css";
export function App() {
  const location = useLocation(); const navigate = useNavigate();
  const pageHeading = usePageArrival();
  const { account: session, changePassword, login, logout, notice: sessionNotice, phase: sessionPhase, service } = useSession();
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [wideSchedule, setWideSchedule] = useState(false);
  const [wideStudents, setWideStudents] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const { notify, toast: notice, dismiss } = useToastNotice(session ? `${session.campusId}:${session.id}` : "");
  const role = previewRole ?? session?.role ?? "admin";
  const requestedPage = getPageFromPath(location.pathname);
  const activePage = requestedPage ?? roleConfig[role].defaultPage;
  const accountPermissions = useMemo(() => session ? getAccountPermissions(session) : emptyAccountPermissions, [session]);
  const requirements = useMemo(() => getDataRequirements(activePage, role, accountPermissions), [accountPermissions, activePage, role]);
  const authenticated = sessionPhase === "authenticated" && session ? session : null;
  const profileParams = activePage === "students" ? new URLSearchParams(location.search) : null;
  const profileId = profileParams?.get("view") === "profile" && (profileParams.get("tab") ?? "overview") === "overview" ? profileParams.get("student") : null;
  const scheduleSession = authenticated && requirements.schedule && canRequestSchedule(authenticated) ? { requester: service, role: authenticated.role, canEdit: accountPermissions.scheduleEdit } : null;
  const attendanceRequester = authenticated && requirements.attendance && authenticated.role !== "student" && accountPermissions.attendanceManage ? service : null;
  const directoryRequester = authenticated && requirements.directory && canRequestStudentDirectory(authenticated) ? service : null;
  const operationRequester = authenticated && requirements.operations && canRequestOperationLogs(authenticated) ? service : null;
  const feedbackRequester = authenticated && requirements.feedback && canRequestFeedback(authenticated) ? service : null;
  const accountRequester = authenticated?.role === "admin" && requirements.accounts ? service : null;
  const curriculumSession = useMemo(() => { const canEdit = session?.role === "admin" && accountPermissions.scheduleEdit; return authenticated && requirements.curriculum ? { requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}`, includeInactive: canEdit, canEdit, canEditLinks: authenticated.role === "admin" || (authenticated.role === "staff" && accountPermissions.scheduleEdit), isStudent: authenticated.role === "student", canUpdateProgress: authenticated.role === "admin" || ((authenticated.role === "teacher" || authenticated.role === "staff") && accountPermissions.studentRecords) } : null; }, [accountPermissions.scheduleEdit, accountPermissions.studentRecords, authenticated, requirements.curriculum, service]);
  const lessonSession = useMemo(() => sessionPhase === "authenticated" && session && requirements.lessons ? { requester: service, scopeKey: `${session.id}:${session.campusId}`, canEdit: role !== "student" && (session.role === "admin" || (session.role !== "student" && accountPermissions.materialsEdit)) } : null, [accountPermissions.materialsEdit, requirements.lessons, role, service, session, sessionPhase]);
  const assessmentAccess = useMemo(() => { const enabled = sessionPhase === "authenticated" && session && activePage === "testing" && (session.role === "admin" || session.role === "student" || accountPermissions.materialsEdit); return { requester: enabled ? service : null, scopeKey: enabled ? `${session!.id}:${session!.campusId}` : null, mode: session?.role === "student" ? "student" as const : "author" as const }; }, [accountPermissions.materialsEdit, requirements.lessons, service, session, sessionPhase]);
  const settingsRequester = sessionPhase === "authenticated" && session?.role === "admin" && activePage === "settings" ? service : null; const messageSession = sessionPhase === "authenticated" && session && activePage === "messages" && (session.role === "admin" || session.role === "staff") ? { requester: service, scopeKey: `${session.id}:${session.campusId}`, canManageBindings: session.role === "admin" } : null;
  const contestSession = sessionPhase === "authenticated" && session && activePage === "contests" ? { requester: service, scopeKey: `${session.id}:${session.role}:${session.campusId}`, canReview: session.role === "admin", canReadRegistrations: session.role === "admin" || session.role === "staff" || (session.role === "teacher" && accountPermissions.studentRecords), canManageRegistrations: session.role === "admin" || session.role === "staff" } : null;
  const data = useLmsData(notify, {
    opsAssistant: authenticated && role === authenticated.role && (role === "admin" || (role === "staff" && accountPermissions.attendanceManage))
      ? { requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}:${role}` } : null,
    permanentDeletionRequester: authenticated?.role === "admin" ? service : null,
    profilePortfolio: authenticated && directoryRequester && (authenticated.role === "admin" || authenticated.role === "teacher") ? { requester: directoryRequester, scopeKey: `${authenticated.id}:${authenticated.campusId}`, canReview: authenticated.role === "admin" || authenticated.role === "teacher" } : null,
    portfolio: authenticated && requirements.portfolio && authenticated.role === "student" && authenticated.studentId ? { requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}`, studentId: authenticated.studentId, canReview: false } : authenticated && requirements.portfolio && (authenticated.role === "admin" || (authenticated.role === "teacher" && accountPermissions.studentRecords)) ? { requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}`, studentId: null, canReview: true } : null,
    accountRequester,
    creationRequester: accountPermissions.studentAccountCreate ? directoryRequester : null,
    handoffRequester: authenticated?.role === "admin" ? (accountRequester ?? directoryRequester) : null,
    accountScopeKey: authenticated && (authenticated.role === "admin" || accountPermissions.studentAccountCreate) ? `${authenticated.id}:${authenticated.campusId}` : null,
    assessment: assessmentAccess,
    attendanceRequester,
    campusSettings: settingsRequester && session ? { requester: settingsRequester, scopeKey: `${session.id}:${session.campusId}` } : null,
    certification: authenticated && requirements.certifications ? { requester: service, role: authenticated.role, canReadMasters: authenticated.role === "admin" || authenticated.role === "staff" || accountPermissions.studentRecords } : null,
    contest: contestSession,
    counselingRequester: authenticated && requirements.counseling ? service : null,
    curriculum: curriculumSession,
    showCourseMap: activePage === "curriculum" || activePage === "progress" || activePage === "schedule",
    // 학생 관리는 배치 권한이 있을 때만 게시본과 학생 위치를 읽는다(학습 위치 읽기 전용 표시). 초안·이력은 읽지 않는다.
    curriculumBoard: authenticated && (activePage === "curriculum" || activePage === "progress" || (activePage === "dashboard" && authenticated.role === "student") || (activePage === "students" && (authenticated.role === "admin" || (authenticated.role === "teacher" && accountPermissions.studentRecords)))) && getAvailablePages(authenticated.role, accountPermissions).includes(activePage) ? {
      requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}:${authenticated.role}:${accountPermissions.studentRecords}`,
      campusId: authenticated.campusId, canEdit: authenticated.role === "admin" && activePage !== "students",
      canPlace: authenticated.role === "admin" || (authenticated.role === "teacher" && accountPermissions.studentRecords),
      ownStudentId: authenticated.role === "student" ? authenticated.studentId : null,
    } : null,
    dashboard: {
      pageRequester: authenticated && requirements.dashboard ? service : null,
      includeAnnouncements: activePage === "dashboard",
      notificationRequester: authenticated && authenticated.role !== "student" ? service : null,
      scopeKey: authenticated ? `${authenticated.id}:${authenticated.role}:${authenticated.campusId}` : null,
    },
    directoryRequester,
    isStudentDirectoryPage: activePage === "students",
    practiceScope: import.meta.env.VITE_PYTHON_PRACTICE_SUMMARY === "true" && authenticated && role === authenticated.role &&
      ((activePage === "dashboard" && authenticated.role === "student" && authenticated.studentId) ||
        (profileId && directoryRequester && (role === "admin" || role === "staff" || (role === "teacher" && accountPermissions.studentRecords))))
      ? { requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}:${role}`, ownId: authenticated.role === "student" ? authenticated.studentId ?? null : null, profileId } : null,
    studentSummaryRequester: activePage === "students" ? directoryRequester : null,
    plannedAbsenceRequester: activePage === "students" && directoryRequester && accountPermissions.attendanceManage ? directoryRequester : null,
    returnAlertRequester: authenticated && activePage === "dashboard" && canRequestStudentDirectory(authenticated) ? service : null,
    canManageStudentLifecycle: authenticated?.role === "admin" || (authenticated?.role === "staff" && accountPermissions.studentRecords && accountPermissions.scheduleEdit),
    externalAccounts: authenticated && requirements.externalAccounts ? { requester: service, canManage: authenticated.role === "admin" || authenticated.role === "staff" } : null,
    feedbackRequester,
    lesson: lessonSession,
    objective: authenticated && authenticated.role !== "student" && role !== "student" ? {
      requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}`,
      editCollection: authenticated.role === "admin" || accountPermissions.materialsEdit,
      editCourse: authenticated.role === "admin" || (authenticated.role === "staff" && accountPermissions.scheduleEdit),
    } : null,
    classGoalPlan: authenticated && activePage === "schedule" && (authenticated.role === "admin" || authenticated.role === "teacher") && role === authenticated.role
      ? { requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}` } : null,
    lessonRuntime: authenticated && (authenticated.role === "admin" || authenticated.role === "teacher" || authenticated.role === "student" || accountPermissions.materialsEdit)
      ? { requester: service, scopeKey: `${authenticated.id}:${authenticated.campusId}`, active: activePage === "lessons" } : null,
    messageSummary: sessionPhase === "authenticated" && session && (session.role === "admin" || session.role === "staff") ? { requester: service, scopeKey: `${session.id}:${session.campusId}` } : null,
    message: messageSession,
    // 미리보기 역할로는 읽지 않는다(실제 계정 역할로만 서버가 허용한다).
    reportAssist: feedbackRequester && authenticated && activePage === "feedback" && role === authenticated.role ? { requester: feedbackRequester, scopeKey: `${authenticated.id}:${authenticated.campusId}` } : null,
    operationRequester,
    schedule: scheduleSession,
    teacherRequester: authenticated?.role === "admin" && requirements.teachers ? service : null,
    teacherHome: authenticated?.role === "teacher" && activePage === "dashboard" ? { requester: service, scopeKey: `${authenticated.campusId}:${authenticated.id}`, accountId: authenticated.id, attendance: accountPermissions.attendanceManage, records: accountPermissions.studentRecords } : null,
  });
  const notificationPage = data.dashboard.query.notifications;
  const resetDirectory = data.studentDirectory.query.setKeyword;
  const resetAccounts = data.studentAccounts.query.setKeyword;
  const resetCandidates = data.operations.studentCandidates.search;
  const resetFilterSearch = data.operations.filterStudents.setQuery;
  const resetOperations = data.operations.query.updateFilters;
  const menuKey = activePage === "accounts" ? location.pathname : activePage;
  useEffect(() => () => {
    resetDirectory("");
    resetAccounts("");
    resetCandidates("");
    resetFilterSearch("");
    resetOperations({ keyword: undefined, studentId: undefined });
  }, [menuKey, resetDirectory, resetAccounts, resetCandidates, resetFilterSearch, resetOperations]);
  const commandErrorsByPage: Partial<Record<PageId, Array<Error | null>>> = {
    accounts: Object.values(data.studentAccounts.commands).map((command) => command.error),
    // 결석 예정 등록·취소 실패는 행 상세에서 입력과 함께 안내하므로 전역 안내에서 빼 같은 문구가 겹치지 않게 한다.
    attendance: Object.entries(data.attendance.commands).filter(([name]) => name !== "planAbsence" && name !== "cancelAbsencePlan").map(([, command]) => command.error),
    certifications: Object.values(data.studentCertifications.commands).map((command) => command.error),
    contests: Object.values(data.contests.commands).map((command) => "error" in command ? command.error : null),
    counseling: Object.values(data.counseling.commands).map((command) => command.error),
    curriculum: Object.values(data.curriculum.commands).map((command) => command.error),
    instructors: Object.values(data.teachers.commands).map((command) => command.error),
    lessons: Object.values(data.lessons.commands).map((command) => command.error),
    messages: Object.values(data.messages.commands).map((command) => command.error),
    operations: Object.values(data.operations.commands).map((command) => command.error),
    schedule: Object.values(data.schedule.commands).map((command) => command.error),
    students: [
      ...Object.values(data.studentDirectory.commands),
      ...Object.values(data.studentCertifications.commands),
      ...Object.values(data.studentExternalAccounts.commands),
      ...Object.values(data.feedback.commands),
      ...Object.values(data.curriculum.commands),
    ].map((command) => command.error),
    testing: Object.values(data.testing.commands).map((command) => command.error),
    settings: Object.values(data.reportTemplates.commands).map((command) => command.error),
  };
  const commandFeedback = useCommandFeedback();
  const activeCommandError = commandErrorsByPage[activePage]?.find((error): error is Error => isExceptionalApiError(error) || error instanceof WireContractError) ?? null;
  const modalOpen = useModalOpen();
  useEffect(() => { if (activeCommandError || modalOpen) dismiss(); }, [activeCommandError, modalOpen, dismiss]);
  const toast = activeCommandError && !modalOpen ? <ToastNotice persistent message={activeCommandError.message} onClose={() => commandFeedback?.clear()} /> : notice;
  const activeTeacherPermissions = accountPermissions;
  const currentTitle = role === "student" && activePage === "dashboard"
      ? "내 수업"
    : role === "student" && activePage === "lessons"
      ? "학습하기"
    : role !== "student" && activePage === "certifications"
      ? "자격증·대회"
    : role === "teacher" && activePage === "dashboard"
      ? "강사 홈"
    : role === "teacher" && activePage === "schedule"
      ? "내 시간표"
      : pageTitles[activePage];
  const availablePages = useMemo(
    () => getAvailablePages(role, activeTeacherPermissions),
    [activeTeacherPermissions, role],
  );
  const goToPage = (page: PageId, options?: { replace?: boolean; search?: string }) => {
    navigate({ pathname: pagePaths[page], search: options?.search }, { replace: options?.replace });
  };
  const attendanceRoute = getAttendanceRoute(location.search);
  const activeExam = role === "student" && activePage === "testing" && data.testing.query.data.activeDetail && data.testing.query.data.activeAttempt
    ? { detail: data.testing.query.data.activeDetail, attempt: data.testing.query.data.activeAttempt }
    : null;
  const activeExamCompleted = Boolean(activeExam && activeExam.attempt.status !== "IN_PROGRESS");
  const lessonSearch = new URLSearchParams(location.search);
  const lessonView = lessonSearch.get("view") ?? "";
  const lessonManagement = data.lessons.canEditStudio && role !== "student" && ["", "classroom", "manage", "learning"].includes(lessonView);
  const lessonFocus = activePage === "lessons" && (lessonSearch.has("lesson") || lessonSearch.has("chapter") || lessonSearch.has("external") || (lessonSearch.has("collection") && !lessonManagement && (role === "student" || !["learning", "import", "export"].includes(lessonView))));

  useEffect(() => {
    if (activeExam) {
      const target = activeExamCompleted ? `/testing/results/${activeExam.attempt.id}` : `/testing/exam/${activeExam.attempt.id}`;
      if (location.pathname !== target) navigate(target);
    } else if (!activeExam && (location.pathname.startsWith("/testing/exam/") || location.pathname.startsWith("/testing/results/"))) {
      navigate("/testing", { replace: true });
    }
  }, [activeExam, activeExamCompleted, location.pathname, navigate]);

  useEffect(() => {
    if (sessionPhase === "anonymous" && location.pathname === "/change-password") {
      navigate("/login", { replace: true });
    }
  }, [location.pathname, navigate, sessionPhase]);

  useEffect(() => {
    if (!session) return;
    if (sessionPhase === "password-change-required" || location.pathname === "/change-password") return;
    const canOpenPage = availablePages.includes(activePage) || (role === "admin" && activePage === "settings");
    if (!requestedPage || !canOpenPage) {
      if (requestedPage && !canOpenPage) notify("이 계정에는 해당 화면을 볼 권한이 없습니다.");
      navigate(pagePaths[roleConfig[role].defaultPage], { replace: true });
    }
  }, [activePage, availablePages, location.pathname, location.search, navigate, notify, requestedPage, role, session, sessionPhase]);

  useEffect(() => {
    if (session?.role !== "admin") setPreviewRole(null);
  }, [session]);

  const changeRole = (nextRole: UserRole) => {
    if (!import.meta.env.DEV || session?.role !== "admin") return;
    setPreviewRole(nextRole === session.role ? null : nextRole);
    const nextConfig = roleConfig[nextRole];
    if (!nextConfig.pages.includes(activePage)) {
      goToPage(nextConfig.defaultPage);
    }
  };

  const secretModal = <>{data.studentAccountHandoff.secretDialog.data && <StudentAccountSecretModal delegated={accountPermissions.studentAccountCreate} onClose={data.studentAccountHandoff.secretDialog.dismiss} secret={data.studentAccountHandoff.secretDialog.data} />}{data.studentAccounts.secretDialog.data && <StudentAccountSecretModal onClose={data.studentAccounts.secretDialog.dismiss} secret={data.studentAccounts.secretDialog.data} />}{data.managedAccounts.secretDialog.data && <ManagedAccountSecretModal onClose={data.managedAccounts.secretDialog.dismiss} secret={data.managedAccounts.secretDialog.data} />}</>;
  if (sessionPhase === "restoring") return <><SessionRestoreGate />{secretModal}</>;
  if (sessionPhase === "password-change-required" && session) {
    return <><PasswordChangePage displayName={session.displayName} onChangePassword={changePassword} onLogout={logout} />{secretModal}</>;
  }
  if (!session) return <><PageLoadSuccess /><LoginPage notice={sessionNotice} onLogin={login} />{secretModal}</>;
  if (location.pathname === "/change-password") return <PasswordChangePage displayName={session.displayName} required={false} onCancel={() => navigate(pagePaths[roleConfig[role].defaultPage])} onChangePassword={changePassword} onLogout={logout} />;
  if (activeExam) return <>{activeExamCompleted ? <AssessmentResultPage attempt={activeExam.attempt} detail={activeExam.detail} onExit={data.testing.query.closeAttempt} /> : <AssessmentExamPage attempt={activeExam.attempt} detail={activeExam.detail} error={data.testing.query.error ?? data.testing.commands.submit.error} isSubmitting={data.testing.commands.submit.isPending} onExit={data.testing.query.closeAttempt} onRefresh={data.testing.query.refreshAttempt} onSaveAnswer={data.testing.commands.saveAnswer.execute} onSubmit={data.testing.commands.submit.execute} />}{toast}{secretModal}</>;
  const widePage = activePage === "students" ? wideStudents : wideSchedule;
  const toggleWidth = () => activePage === "students" ? setWideStudents(!wideStudents) : setWideSchedule(!wideSchedule);
  return (
    <><div data-wide-schedule={(activePage === "students" || activePage === "schedule") && widePage || undefined} className={`${styles.appShell} ${lessonFocus ? styles.lessonFocus : ""}`}>
      {!lessonFocus && <SkipToContent target="campus-content" />}
      {!lessonFocus && <CampusNavigation
        assistant={data.opsAssistant}
        messageSummary={data.messageNotifications.summary}
        activePage={activePage}
        availablePages={availablePages}
        role={role}
        session={session}
        onChangeRole={import.meta.env.DEV && session.role === "admin" ? changeRole : undefined}
        onLogout={() => void logout().finally(() => navigate("/login", { replace: true }))}
      />}

      <main className={styles.workspace} data-lesson-management={activePage === "lessons" && lessonManagement && lessonSearch.has("collection") && !lessonFocus || undefined} id="campus-content" tabIndex={-1}>
        {!lessonFocus && <header className={styles.topbar}>
          <div className={styles.pageTitle}>
            {(activePage === "students" || activePage === "schedule") && <button className={`icon-button ${styles.toggleSidebar}`} type="button"
              aria-label={widePage ? "왼쪽 메뉴 펼치기" : "왼쪽 메뉴 접기"} aria-expanded={!widePage}
              title={widePage ? "왼쪽 메뉴 펼치기" : "왼쪽 메뉴 접기"} aria-controls="primary-navigation"
              onClick={() => toggleWidth()}>
              {widePage ? <PanelLeftOpen aria-hidden="true" size={19} /> : <PanelLeftClose aria-hidden="true" size={19} />}
            </button>}
            <h1 ref={pageHeading} tabIndex={-1}>{currentTitle}</h1>
          </div>
          <div className={styles.topbarActions}>
            {role !== "student" && <button className={`icon-button ${styles.notificationButton}`} onClick={() => setNotificationOpen(true)} type="button" aria-label="알림">
              <Bell size={18} />
              {notificationPage.unreadCount > 0 && <span aria-hidden="true">{notificationPage.unreadCount}</span>}
            </button>}
          </div>
        </header>}

        {(availablePages.includes(activePage) || (role === "admin" && activePage === "settings")) && (
          <AuthenticatedPage
            activePage={activePage}
            attendanceRoute={attendanceRoute}
            canEditCurriculum={curriculumSession?.canEdit ?? false}
            data={data}
            onNavigate={goToPage}
            onOwnLoginIdChanged={() => { void logout("아이디를 변경했습니다. 변경한 아이디로 다시 로그인해 주세요.").finally(() => navigate("/login", { replace: true })); }}
            onNotify={notify}
            onOpenKiosk={() => {
              activateKioskMode();
              navigate("/kiosk", { replace: true });
            }}
            permissions={activeTeacherPermissions}
            query=""
            role={role}
            session={session}
          />
        )}
      </main>

      {notificationOpen && role !== "student" && <NotificationDrawer error={data.dashboard.query.notificationError} isLoading={false} items={notificationPage.items} onClose={() => setNotificationOpen(false)} onMarkRead={data.dashboard.commands.markRead.execute} onUnreadOnlyChange={data.dashboard.query.setUnreadOnly} pendingId={data.dashboard.commands.markRead.pendingId} unreadOnly={data.dashboard.query.unreadOnly} />}
      {toast}
    </div>{secretModal}</>
  );
}
