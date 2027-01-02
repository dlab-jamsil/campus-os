import { useOpsAssistant } from "./useOpsAssistant";
import { studentLearningAccess } from "../../entities/lesson/api/student-learning-repository";
import { useCallback, useMemo } from "react";
import { useCurriculumQuery } from "./useCurriculumQuery";
import { getPublishedCourseMap } from "../../entities/curriculum/api/curriculum-repository";
import { useMessageNotifications } from "./useMessageNotifications";
import { useStudentAssessmentSummary } from "./useStudentAssessmentSummary";
import { useReportNoticeState } from "./useReportNoticeState";
import { usePortalReportState } from "./usePortalReportState";
import { useReportReviewState } from "./useReportReviewState";
import { useCourseLessonLinks } from "./useCourseLessonLinks";
import { useObjectives, type ObjectiveAccess } from "./useObjectives";
import { useClassGoalPlanState, type ClassGoalPlanAccess } from "./useClassGoalPlanState";
import { useStudentOperationState, useReturnAlerts } from "./useStudentOperationState";
import { useParentLinksState } from "./useParentLinksState";
import { useStudentParentLink } from "./useStudentParentLink";
import { useStudentProfileRecords } from "./useStudentProfileRecords";
import { usePortfolioState, type PortfolioAccess } from "./usePortfolioState";
import { useAttendanceState } from "./useAttendanceState";
import { useCounselingState } from "./useCounselingState";
import { useCurriculumState } from "./useCurriculumState";
import { useFeedbackState } from "./useFeedbackState";
import { useLessonRuntimeState } from "./useLessonRuntimeState";
import { useLessonState } from "./useLessonState";
import { useOperationState } from "./useOperationState";
import { useScheduleState } from "./useScheduleState";
import { useManagedAccountState } from "./useManagedAccountState";
import { useStudentAccountState } from "./useStudentAccountState";
import { useAccountHistory } from "./useAccountHistory";
import { useStudentAccountHandoff } from "./useStudentAccountHandoff";
import { useTeacherState } from "./useTeacherState";
import { useTestingState } from "./useTestingState";
import { useStudentDirectoryState } from "./useStudentDirectoryState";
import { useStudentLifecycleState } from "./useStudentLifecycleState";
import type { UserRole } from "../../entities/models";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import type { AttendanceRequester } from "../../entities/attendance/api/attendance-repository";
import type { StudentAccountRequester } from "../../entities/account/api/student-account-repository";
import type { CampusSettingsRequester } from "../../entities/campus-settings/api/campus-settings-repository";
import { useCampusSettingsState } from "./useCampusSettingsState";
import { useReportTemplateState } from "./useReportTemplateState";
import { useDashboardState } from "./useDashboardState";
import type { AssessmentAccess } from "./useTestingState";
import { useStudentContestRecordState } from "./useStudentContestRecordState";
import { useStudentCertificationState } from "./useStudentCertificationState";
import { useMessageState } from "./useMessageState";
import { useMessageTargetRoster } from "./useMessageTargetRoster";
import { useAiAssist } from "./useAiAssist";
import { useContestState } from "./useContestState";
import { useStudentExternalAccountState } from "./useStudentExternalAccountState";
import { useTeacherHomeState, type TeacherHomeAccess } from "./useTeacherHomeState";
import { useCurriculumBoardState, type CurriculumBoardAccess } from "./useCurriculumBoardState";

import { useAsyncCommand } from "./async-command";
import { permanentlyDelete, type PermanentDeletionInput, type DeletionRequester } from "../../entities/deletion/api/permanent-deletion-repository";

/** Composes domain-owned query and command boundaries for the application shell. */
export function useLmsData(
  onNotify: (message: string) => void,
  access: {
    permanentDeletionRequester: DeletionRequester | null;
    portfolio?: PortfolioAccess | null;
    profilePortfolio?: Omit<PortfolioAccess, "studentId"> | null;
    accountRequester: StudentAccountRequester | null;
    creationRequester: StudentAccountRequester | null;
    handoffRequester: StudentAccountRequester | null;
    accountScopeKey: string | null;
    assessment: AssessmentAccess;
    attendanceRequester: AttendanceRequester | null;
    campusSettings: { requester: CampusSettingsRequester; scopeKey: string } | null;
    certification: { requester: AuthenticatedRequester; role: UserRole; canReadMasters: boolean } | null;
    contest: { requester: AuthenticatedRequester; scopeKey: string; canReview: boolean; canReadRegistrations: boolean; canManageRegistrations: boolean } | null;
    counselingRequester: AuthenticatedRequester | null;
    curriculum: { requester: AuthenticatedRequester; scopeKey: string; includeInactive: boolean; canEdit: boolean; canEditLinks: boolean; isStudent: boolean; canUpdateProgress: boolean } | null;
    showCourseMap: boolean;
    curriculumBoard: CurriculumBoardAccess | null;
    dashboard: { includeAnnouncements: boolean; pageRequester: AuthenticatedRequester | null; notificationRequester: AuthenticatedRequester | null; scopeKey: string | null };
    isStudentDirectoryPage: boolean;
    directoryRequester: AuthenticatedRequester | null;
    learningRequester: AuthenticatedRequester | null;
    studentSummaryRequester: AuthenticatedRequester | null;
    /** 학생 화면에서 결석 예정을 읽는다. 출결 변경 권한이 있을 때만 전달한다. */
    plannedAbsenceRequester?: AuthenticatedRequester | null;
    returnAlertRequester: AuthenticatedRequester | null;
    canManageStudentLifecycle: boolean;
    externalAccounts: { requester: AuthenticatedRequester; canManage: boolean } | null;
    feedbackRequester: AuthenticatedRequester | null;
    lessonRuntime: { requester: AuthenticatedRequester; scopeKey: string; active: boolean } | null;
    objective: ObjectiveAccess | null;
    /** 관리자와 강사에게만 전달한다. 서버가 담당 반 여부를 다시 검증한다. */
    classGoalPlan?: ClassGoalPlanAccess | null;
    lesson: { isStudent: boolean; requester: AuthenticatedRequester; scopeKey: string; canEdit: boolean } | null;
    messageSummary: { requester: AuthenticatedRequester; scopeKey: string } | null;
    message: { requester: AuthenticatedRequester; scopeKey: string; canManageBindings: boolean } | null;
    opsAssistant?: { requester: AuthenticatedRequester; scopeKey: string } | null;
    /** 리포트 초안 도우미. 피드백 화면의 ADMIN·피드백 작성 강사에게만 전달한다. 서버가 담당 범위를 다시 확인한다. */
    reportAssist?: { requester: AuthenticatedRequester; scopeKey: string } | null;
    operationRequester: AuthenticatedRequester | null;
    schedule: { requester: AuthenticatedRequester; role: UserRole; canEdit: boolean } | null;
    teacherRequester: AuthenticatedRequester | null;
    teacherHome: TeacherHomeAccess;
  },
) {
  const { accountRequester, assessment, attendanceRequester, campusSettings, certification, contest,
    counselingRequester, curriculum: curriculumSession, dashboard, directoryRequester,
    externalAccounts, feedbackRequester, lesson: lessonSession, message: messageSession,
    operationRequester, schedule, teacherRequester } = access;
  const attendanceState = useAttendanceState(onNotify, attendanceRequester);
  const dashboardState = useDashboardState(dashboard, attendanceRequester);
  const studentDirectory = useStudentDirectoryState(onNotify, directoryRequester, access.isStudentDirectoryPage);
  const feedbackState = useFeedbackState(onNotify, feedbackRequester);
  const scheduleState = useScheduleState(onNotify, schedule?.requester ?? null, schedule?.role ?? "admin", schedule?.canEdit ?? false, () => {
    studentDirectory.query.retry();
    attendanceState.query.retry();
    dashboardState.query.retry();
  });
  const studentOperation = useStudentOperationState(access.studentSummaryRequester, scheduleState.query.data.defaultSemesterId, studentDirectory.query.data.items.map(item => item.id), studentDirectory.query.data.selectedId, !studentDirectory.query.isLoading && !studentDirectory.query.error, access.plannedAbsenceRequester ?? null);
  const returnAlerts = useReturnAlerts(access.returnAlertRequester);
  const studentLifecycle = useStudentLifecycleState(directoryRequester, studentDirectory.query.data.selectedId, access.canManageStudentLifecycle, () => {
    studentDirectory.query.retry();
    attendanceState.query.retry();
    feedbackState.query.retry();
    studentOperation.list.retry();
    studentOperation.detail.retry();
    returnAlerts.retry();
    scheduleState.query.retry();
    dashboardState.query.retry();
  });
  const studentCertifications = useStudentCertificationState(onNotify, certification?.requester ?? null, {
    studentId: studentDirectory.query.data.selectedId,
    includeInactive: certification?.role === "admin" || certification?.role === "staff",
    role: certification?.role ?? "admin",
    canReadMasters: certification?.canReadMasters ?? false,
  });
  const studentContestRecords = useStudentContestRecordState(onNotify, certification && certification.role !== "student" ? certification.requester : null, studentDirectory.query.data.selectedId);
  const studentExternalAccounts = useStudentExternalAccountState(onNotify, externalAccounts?.requester ?? null, {
    studentId: studentDirectory.query.data.selectedId,
    canManage: externalAccounts?.canManage ?? false,
  });
  const progressStudentId = null;
  const mapRequester = access.showCourseMap && !curriculumSession?.isStudent ? curriculumSession?.requester : undefined;
  const courseMap = useCurriculumQuery(mapRequester ? curriculumSession!.scopeKey : null,
    useCallback((signal: AbortSignal) => getPublishedCourseMap(mapRequester!, signal), [mapRequester]));
  const curriculum = useCurriculumState(curriculumSession?.requester ?? null, {
    scopeKey: curriculumSession?.scopeKey ?? null,
    includeInactive: curriculumSession?.includeInactive ?? false,
    canEdit: curriculumSession?.canEdit ?? false,
    canReadPrograms: !curriculumSession?.isStudent,
    progressStudentId,
    canUpdateProgress: curriculumSession?.canUpdateProgress ?? false,
  });
  const runtimeQuery = useLessonRuntimeState(access.lessonRuntime);
  const teachers = useTeacherState(onNotify, teacherRequester);
  const studentAccountHandoff = useStudentAccountHandoff(access.handoffRequester, access.creationRequester, studentDirectory.query.data.selectedId, access.accountScopeKey, () => studentAccounts.query.retry());
  const studentAccounts = useStudentAccountState(onNotify, accountRequester, studentAccountHandoff.query.retry, access.handoffRequester);
  const operations = useOperationState(onNotify, operationRequester);
  const opsAssistant = useOpsAssistant(access.opsAssistant ?? null, () => {
    attendanceState.query.retry();
    dashboardState.query.retry();
    studentDirectory.query.retry();
    studentOperation.plannedAbsences.retry();
  });
  const data = {
    studentAssessment: useStudentAssessmentSummary(access.studentSummaryRequester, studentDirectory.query.data.selectedId),
    studentLearning: useMemo(() => access.learningRequester && studentLearningAccess(access.learningRequester), [access.learningRequester]),
    studentOperation,
    returnAlerts,
    portfolio: usePortfolioState(access.portfolio ?? null),
    profileParentLink: useStudentParentLink(access.handoffRequester, studentDirectory.query.data.selectedId),
    profilePortfolio: usePortfolioState(access.profilePortfolio && studentDirectory.query.data.detail?.id === studentDirectory.query.data.selectedId ? { ...access.profilePortfolio, studentId: studentDirectory.query.data.selectedId } : null),
    profileAttendance: useStudentProfileRecords(directoryRequester, studentDirectory.query.data.selectedId, "attendance"),
    profileMakeups: useStudentProfileRecords(directoryRequester, studentDirectory.query.data.selectedId, "makeups"),
    profileNotes: useStudentProfileRecords(directoryRequester, studentDirectory.query.data.selectedId, "class-notes"),
    attendance: attendanceState,
    counseling: useCounselingState(onNotify, counselingRequester),
    contests: useContestState(onNotify, contest?.requester ?? null, contest?.scopeKey ?? null, contest?.canReview ?? false, contest?.canReadRegistrations ?? false, contest?.canManageRegistrations ?? false),
    campusSettings: useCampusSettingsState(onNotify, campusSettings?.requester ?? null, campusSettings?.scopeKey ?? null, opsAssistant?.status.retry),
    // 리포트 템플릿은 캠퍼스 설정과 같은 관리자 전용 설정 화면에서만 연결한다.
    reportTemplates: useReportTemplateState(onNotify, campusSettings?.requester ?? null, campusSettings?.scopeKey ?? null),
    curriculum,
    objectives: useObjectives(access.objective),
    classGoalPlans: useClassGoalPlanState(access.classGoalPlan ?? null),
    courseLessonLinks: useCourseLessonLinks(!curriculumSession?.isStudent ? curriculumSession?.requester ?? null : null, curriculumSession?.scopeKey ?? null, curriculumSession?.canEditLinks ?? false,
      [...new Map(scheduleState.query.data.defaultSessions.map(item => [item.classId, { id: item.classId, courseId: item.courseId, name: item.className, studentCount: item.roster.length, canOpen: Boolean(curriculumSession?.canEditLinks || schedule?.role === "teacher") }])).values()]),
    courseMap,
    curriculumBoard: useCurriculumBoardState(access.curriculumBoard),
    dashboard: dashboardState,
    feedback: feedbackState,
    portalReports: usePortalReportState(feedbackRequester),
    reportNotices: useReportNoticeState(feedbackRequester),
    // 검토 설정은 관리자 설정 화면에서도 읽고 저장한다. 서버가 관리자 권한을 다시 확인한다.
    reportReview: useReportReviewState(feedbackRequester ?? campusSettings?.requester ?? null),
    lessons: { ...useLessonState({ isStudent: lessonSession?.isStudent ?? false, requester: lessonSession?.requester ?? null, scopeKey: lessonSession?.scopeKey ?? null, canEdit: lessonSession?.canEdit ?? false }, curriculum.query.data.courses, curriculum.query.retry), runtimeQuery },
    messageNotifications: useMessageNotifications(access.messageSummary?.requester ?? null, access.messageSummary?.scopeKey ?? null, messageSession?.canManageBindings ? messageSession.requester : null),
    messages: useMessageState(onNotify, messageSession?.requester ?? null, messageSession?.scopeKey ?? null, messageSession?.canManageBindings ?? false),
    messageTargets: useMessageTargetRoster(messageSession?.requester ?? null, messageSession?.scopeKey ?? null),
    // 작성 도우미는 문자 화면(ADMIN·STAFF)에서만 상태를 읽는다. 서버가 역할·캠퍼스 설정을 다시 확인한다.
    messageAssist: useAiAssist(messageSession?.requester ?? null, messageSession?.scopeKey ?? null),
    opsAssistant,
    reportAssist: useAiAssist(access.reportAssist?.requester ?? null, access.reportAssist?.scopeKey ?? null),
    operations,
    schedule: scheduleState,
    studentAccounts,
    studentAccountHandoff: {
      ...studentAccountHandoff,
      management: {
        isPending: Object.values(studentAccounts.commands).some(command => command.isPending),
        onSave: studentAccounts.commands.update.execute,
        onDelete: studentAccounts.commands.remove.execute,
        onReissueTemporaryPassword: studentAccounts.commands.reissueTemporaryPassword.execute,
      },
    },
    parentLinks: useParentLinksState(access.handoffRequester, access.accountScopeKey, studentDirectory.query.data.selectedId),
    accountHistory: useAccountHistory(accountRequester, access.accountScopeKey),
    managedAccounts: useManagedAccountState(onNotify, accountRequester, access.accountScopeKey, teachers.query.retry),
    studentDirectory,
    studentLifecycle,
    studentExternalAccounts,
    studentCertifications,
    studentContestRecords,
    teachers,
    teacherHome: useTeacherHomeState(access.teacherHome, () => { attendanceState.query.retry(); dashboardState.query.retry(); operations.query.retry(); studentDirectory.query.retry(); }),
    testing: useTestingState(onNotify, assessment),
  };
  const permanentDeletion = useAsyncCommand(async (input: PermanentDeletionInput) => {
    if (!access.permanentDeletionRequester) throw new Error("삭제는 관리자만 할 수 있습니다.");
    await permanentlyDelete(access.permanentDeletionRequester, input);
    switch (input.target) {
      case "course": data.curriculum.query.retry(); break;
      case "certification": data.studentCertifications.query.retry(); break;
      case "messageTemplate": data.messages.query.retry(); break;
      case "assessment": data.testing.query.retry(); break;
      case "consultationLead": data.counseling.query.retry(); break;
      case "announcement": data.dashboard.query.retryAnnouncements(); break;
      case "externalAccount": data.studentExternalAccounts.query.retry(); break;
      case "student": data.studentDirectory.query.select(null); data.studentDirectory.query.retry(); break;
      case "semester": case "academicClass": data.schedule.query.retry(); break;
    }
    onNotify("삭제했습니다.");
  });
  return { ...data, permanentDeletion };
}

export type LmsData = ReturnType<typeof useLmsData>;
