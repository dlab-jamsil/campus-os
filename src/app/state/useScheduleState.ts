import { changeSessionException, type SessionExceptionInput } from "../../entities/schedule/api/session-exception-repository";
import { deleteAcademicSemester, getSemesterDeletionPreview, type DeleteSemesterInput } from "../../entities/schedule/api/semester-deletion-repository";
import { getClassRemainingSessionCount, updateTodaySession, type UpdateTodaySessionInput } from "../../entities/schedule/api/schedule-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { semesterScheduleWindow } from "../../entities/schedule/semester-window";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClassStudentMemo, ClassStudentMemoInput, UserRole } from "../../entities/models";
import { createAcademicSemester, createScheduleClass, deleteScheduleClass, duplicateSemesterSchedule, getAcademicSemesters, getDefaultSemesterId, getScheduleRange, getScheduleClass, updateAcademicSemester, updateDefaultSemesterId, updateScheduleClass, type AcademicSemester, type AuthenticatedRequester, type CreateScheduleClassInput, type CreateSemesterInput, type DuplicateScheduleInput, type ScheduleClass, type ScheduleScope, type UpdateScheduleClassInput, type UpdateSemesterInput } from "../../entities/schedule/api/schedule-repository";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { createTemporaryStudent, setSessionStudent, type CandidateSearch, type SessionStudentChange, type TemporaryStudentInput, changeEnrollments, getClassRoster, getEnrollmentCandidates, type EnrollmentChange } from "../../entities/schedule/api/student-assignment-repository";
import { createClassStudentNote, getClassStudentNotes, updateClassStudentNote, type ClassStudentNote } from "../../entities/schedule/api/class-student-note-repository";
import { useAsyncCommand } from "./async-command";

const toIsoDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const semesterWindow = (semester: AcademicSemester | undefined) => {
  if (!semester) return createScheduleWindow();
  return semesterScheduleWindow(semester);
};

export const createScheduleWindow = (now = new Date()) => {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = from.getDay();
  from.setDate(from.getDate() - (day === 0 ? 6 : day - 1));
  const to = new Date(from);
  to.setDate(to.getDate() + 92);
  return { from: toIsoDate(from), to: toIsoDate(to) };
};

const emptySessions: ScheduleSession[] = [];

function useScheduleRange(
  requester: AuthenticatedRequester | null, semesterId: string, scope: ScheduleScope,
  { from, to }: { from: string; to: string }, retryKey: number,
) {
  const query = useMemo(() => ({ requester, semesterId, scope, from, to }), [requester, semesterId, scope, from, to]);
  const [result, setResult] = useState<{ query: typeof query; sessions: ScheduleSession[]; error: Error | null } | null>(null);

  useEffect(() => {
    if (!query.requester) return;
    const controller = new AbortController();
    setResult((previous) => previous?.error ? null : previous);
    const { requester, semesterId, scope, from, to } = query;
    void getScheduleRange(requester, { semesterId: semesterId || undefined, scope, from, to, signal: controller.signal })
      .then(({ sessions }) => {
        if (!controller.signal.aborted) setResult({ query, sessions, error: null });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const error = cause instanceof Error ? cause : new Error("시간표를 불러오지 못했습니다.");
        setResult((previous) => ({ query, sessions: previous?.query === query ? previous.sessions : [], error }));
      });
    return () => controller.abort();
  }, [query, retryKey]);

  const current = result?.query === query ? result : null;
  return { sessions: current?.sessions ?? emptySessions, error: current?.error ?? null, isLoading: Boolean(requester && !current) };
}

export function useScheduleState(
  onNotify: (message: string) => void,
  requester: AuthenticatedRequester | null,
  role: UserRole,
  canEdit: boolean,
  onRosterChange?: () => void,
) {
  const [classStudentMemos, setClassStudentMemos] = useState<ClassStudentMemo[]>([]);
  const [scope, setScopeState] = useState<ScheduleScope>(role === "teacher" ? "mine" : "campus");
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [defaultSemesterId, setDefaultSemesterId] = useState("");
  const [semesterError, setSemesterError] = useState<Error | null>(null);
  const [semesterLoading, setSemesterLoading] = useState(Boolean(requester));
  const [retryKey, setRetryKey] = useState(0);
  const selectedSemester = semesters.find((semester) => semester.id === selectedSemesterId);
  const defaultSemester = semesters.find((semester) => semester.id === defaultSemesterId);
  const window = useMemo(() => semesterWindow(selectedSemester), [selectedSemester]);
  const defaultWindow = useMemo(() => semesterWindow(defaultSemester), [defaultSemester]);

  useEffect(() => {
    setScopeState(role === "teacher" ? "mine" : "campus");
  }, [role]);

  useEffect(() => {
    if (!requester) {
      setSemesters([]);
      setSelectedSemesterId("");
      setDefaultSemesterId("");
      setSemesterLoading(false);
      setSemesterError(null);
      return;
    }
    const controller = new AbortController();
    setSemesterLoading(true);
    setSemesterError(null);
    Promise.all([getAcademicSemesters(requester), getDefaultSemesterId(requester)])
      .then(([items, savedDefaultId]) => {
        if (controller.signal.aborted) return;
        const resolvedDefaultId = items.some((item) => item.id === savedDefaultId) ? savedDefaultId ?? "" : "";
        const initialViewedId = resolvedDefaultId || items[0]?.id || "";
        setSemesters(items);
        setDefaultSemesterId(resolvedDefaultId);
        setSelectedSemesterId((current) => items.some((item) => item.id === current) ? current : initialViewedId);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) { const problem = cause instanceof Error ? cause : new Error("학기 목록을 불러오지 못했습니다."); setSemesterError(problem); }
      }).finally(() => { if (!controller.signal.aborted) setSemesterLoading(false); });
    return () => controller.abort();
  }, [requester, retryKey]);

  const defaultScope = role === "teacher" ? "mine" : "campus";
  const hasDefault = Boolean(defaultSemesterId) && role !== "student";
  const viewingDefault = hasDefault && selectedSemesterId === defaultSemesterId && scope === defaultScope;
  const defaultRange = useScheduleRange(hasDefault ? requester : null, defaultSemesterId, defaultScope, defaultWindow, retryKey);
  const selectedRange = useScheduleRange(viewingDefault ? null : requester, selectedSemesterId, scope, window, retryKey);
  const visibleRange = viewingDefault ? defaultRange : selectedRange;

  const setScope = useCallback((nextScope: ScheduleScope) => setScopeState(nextScope), []);
  const setSemester = useCallback((semesterId: string) => setSelectedSemesterId(semesterId), []);
  const retry = useCallback(() => setRetryKey((key) => key + 1), []);

  const requireRequester = () => {
    if (!requester) throw new Error("시간표 API에 연결되어 있지 않습니다.");
    return requester;
  };
  type MemoContext = Pick<ClassStudentMemo, "classKey" | "term" | "student" | "grade" | "course" | "teacher" | "date"> & { enrollmentId: string };
  const toMemo = (note: ClassStudentNote, context: MemoContext): ClassStudentMemo => ({
    ...context, id: note.id, body: note.body, date: note.recordedAt.slice(0, 10), enrollmentId: note.enrollmentId,
    sessionId: note.classSessionId, teacher: note.authorName ?? "작성자 정보 없음", version: note.version,
  });
  const loadStudentMemos = useAsyncCommand(async (context: MemoContext) => {
    const notes = await getClassStudentNotes(requireRequester(), context.enrollmentId);
    setClassStudentMemos((current) => [...notes.map((note) => toMemo(note, context)), ...current.filter((memo) => memo.enrollmentId !== context.enrollmentId)]);
  });
  const addStudentMemo = useAsyncCommand(async (memo: ClassStudentMemoInput) => {
    const saved = memo.version === undefined
      ? await createClassStudentNote(requireRequester(), { enrollmentId: memo.enrollmentId, classSessionId: memo.sessionId ?? undefined, body: memo.body })
      : await updateClassStudentNote(requireRequester(), { id: memo.id, version: memo.version, body: memo.body });
    const next = toMemo(saved, memo);
    setClassStudentMemos((current) => [next, ...current.filter((item) => item.id !== next.id)]);
    onNotify(`${memo.student} 학생 기록을 저장했습니다`);
  });
  const createClass = useAsyncCommand(async (input: CreateScheduleClassInput) => {
    const saved = await createScheduleClass(requireRequester(), input);
    setRetryKey((key) => key + 1);
    onNotify(`${saved.name} 수업을 추가했습니다.`);
    return saved;
  });
  const createSemester = useAsyncCommand(async (input: CreateSemesterInput) => {
    const saved = await createAcademicSemester(requireRequester(), input);
    setSemesters((current) => [saved, ...current]);
    setSelectedSemesterId(saved.id);
    setRetryKey((key) => key + 1);
    onNotify(`${saved.name}: 새 학기를 만들었습니다.`);
    return saved;
  });
  const loadClass = useAsyncCommand(async (classId: string) => getScheduleClass(requireRequester(), classId));
  const updateClass = useAsyncCommand(async (input: UpdateScheduleClassInput) => {
    const saved = await updateScheduleClass(requireRequester(), input);
    setRetryKey((key) => key + 1);
    onNotify(`${saved.name} 수업을 수정했습니다.`);
    return saved;
  });
  const changeException = useAsyncCommand(async (input: SessionExceptionInput) => {
    if (!canEdit || (role !== "admin" && role !== "staff")) throw new Error("시간표 편집 권한이 필요합니다.");
    await changeSessionException(requireRequester(), input);
    retry();
    onRosterChange?.();
    onNotify(input.kind === "makeup" ? "보강 수업을 등록했습니다." : input.kind === "cancel" ? "회차를 휴강으로 바꿨습니다." : input.kind === "restore" ? "회차를 복원했습니다." : "수업 일정을 변경했습니다.");
  });
  const editTodaySession = useAsyncCommand(async (input: UpdateTodaySessionInput) => {
    await updateTodaySession(requireRequester(), input);
    retry();
    onNotify("오늘 회차의 수업 정보를 저장했습니다.");
  });
  const deleteClass = useAsyncCommand(async (input: Pick<ScheduleClass, "id" | "name" | "version">) => {
    await deleteScheduleClass(requireRequester(), input);
    setRetryKey((key) => key + 1);
    onNotify(`${input.name} 수업을 시간표에서 삭제했습니다.`);
  });
  // 반 폐강 확인 단계의 숫자는 화면 캐시가 아니라 서버의 최신 반·회차·명단으로 계산한다.
  const loadClassClosure = useAsyncCommand(async (classId: string) => {
    const requester = requireRequester();
    const [scheduleClass, remainingSessionCount, roster] = await Promise.all([
      getScheduleClass(requester, classId),
      getClassRemainingSessionCount(requester, classId, getKoreaDateTimeParts().date),
      getClassRoster(requester, classId),
    ]);
    return { scheduleClass, remainingSessionCount, activeStudentCount: roster.activeCount };
  });
  const closeClass = useAsyncCommand(async (input: Pick<ScheduleClass, "id" | "name" | "version">) => {
    await deleteScheduleClass(requireRequester(), input);
    setRetryKey((key) => key + 1);
    onRosterChange?.();
    onNotify(`${input.name} 반을 폐강했습니다. 지난 출결·수업 기록은 그대로 남습니다.`);
  });
  const duplicateSemester = useAsyncCommand(async (input: DuplicateScheduleInput) => {
    const result = await duplicateSemesterSchedule(requireRequester(), input);
    setSemesters((current) => [result.semester, ...current.filter((semester) => semester.id !== result.semester.id)]);
    setSelectedSemesterId(result.semester.id);
    setRetryKey((key) => key + 1);
    onRosterChange?.();
    onNotify(`${result.semester.name}: 수업 ${result.copiedClassCount}개 · 학생 ${result.copiedStudentCount}명 배정 ${result.copiedEnrollmentCount}건을 복제했습니다. 퇴원생 ${result.excludedWithdrawnStudentCount}명 제외.`);
    return result;
  });
  const updateSemester = useAsyncCommand(async (input: UpdateSemesterInput) => {
    const saved = await updateAcademicSemester(requireRequester(), input);
    setSemesters((current) => current.map((semester) => semester.id === saved.id ? saved : semester));
    setRetryKey((key) => key + 1);
    onNotify(`${saved.name} 학기 정보를 수정했습니다.`);
    return saved;
  });
  const loadSemesterDeletionPreview = useAsyncCommand(async (id: string) => getSemesterDeletionPreview(requireRequester(), id));
  const deleteSemester = useAsyncCommand(async (input: DeleteSemesterInput) => {
    await deleteAcademicSemester(requireRequester(), input);
    const remaining = semesters.filter((semester) => semester.id !== input.id);
    setSemesters(remaining);
    setSelectedSemesterId((current) => current === input.id ? remaining.find((semester) => semester.id === defaultSemesterId)?.id ?? remaining[0]?.id ?? "" : current);
    setRetryKey((key) => key + 1);
    onRosterChange?.();
    onNotify(`${input.confirmationName} 학기를 시간표에서 삭제했습니다. 기존 기록은 보존됩니다.`);
  });
  const loadRoster = useAsyncCommand(async (classId: string) => getClassRoster(requireRequester(), classId));
  const searchEnrollmentCandidates = useAsyncCommand(async (input: CandidateSearch) =>
    getEnrollmentCandidates(requireRequester(), input));
  const addTemporary = useAsyncCommand(async (input: TemporaryStudentInput) => {
    await createTemporaryStudent(requireRequester(), input);
    retry();
    onRosterChange?.();
    onNotify(`${input.name} 임시 원생을 ${input.sessionId ? "오늘 수업에" : "정규 수강생으로"} 추가했습니다.`);
  });
  const changeSessionStudent = useAsyncCommand(async (input: SessionStudentChange) => {
    await setSessionStudent(requireRequester(), input);
    retry();
    onRosterChange?.();
    onNotify(input.included ? "오늘 명단에 추가했습니다." : "오늘 명단에서 제외했습니다.");
  });
  const updateEnrollments = useAsyncCommand(async (input: EnrollmentChange) => {
    const result = await changeEnrollments(requireRequester(), input);
    onRosterChange?.();
    setRetryKey((key) => key + 1);
    onNotify(input.kind === "add" ? "학생을 수업에 배정했습니다." : input.kind === "transfer" ? "학생의 수업을 이동했습니다." : "학생을 수업에서 제외했습니다.");
    return result;
  });
  const setDefaultSemester = useAsyncCommand(async (semesterId: string) => {
    const savedId = await updateDefaultSemesterId(requireRequester(), semesterId);
    setDefaultSemesterId(savedId ?? "");
    onNotify("기본 시간표를 변경했습니다.");
    return savedId;
  });

  return {
    query: {
      data: {
        classStudentMemos,
        semesters,
        selectedSemester,
        selectedSemesterId,
        defaultSemesterId,
        defaultSemester,
        defaultSessions: defaultRange.sessions,
        mineSessions: defaultRange.sessions,
        sessions: visibleRange.sessions,
        scope,
        window,
      },
      isLoading: visibleRange.isLoading,
      defaultIsLoading: semesterLoading || defaultRange.isLoading,
      defaultError: semesterError ?? defaultRange.error,
      defaultRetry: retry,
      error: semesterError ?? visibleRange.error,
      retry,
      setScope,
      setSemester,
    },
    commands: { changeException, closeClass, deleteSemester, loadClassClosure, loadSemesterDeletionPreview, addTemporary, changeSessionStudent, addStudentMemo, createClass, createSemester, deleteClass, duplicateSemester, editTodaySession, loadClass, loadRoster, loadStudentMemos, searchEnrollmentCandidates, setDefaultSemester, updateClass, updateEnrollments, updateSemester },
  };
}
