import { useTeacherClassMessages } from "./useTeacherClassMessages";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import type { AttendanceSelection, ClassLog, ClassLogNoteLink, CreateClassLog, MissingClassLogPage, SessionContext } from "../../entities/class-log/models";
import { createClassLog, getClassLog, getClassLogStudentNote, getMissingClassLogs, updateClassLog } from "../../entities/class-log/api/class-log-repository";
import { getSessionAttendance, saveSessionAttendance } from "../../entities/class-log/api/session-attendance-repository";
import { loadProgressPlan as fetchProgressPlan, type ProgressPlanInput } from "../../entities/class-log/api/progress-plan-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useAsyncCommand } from "./async-command";

export type TeacherHomeAccess = { requester: AuthenticatedRequester; scopeKey: string; accountId: string; attendance: boolean; records: boolean } | null;
const emptyPage: MissingClassLogPage = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };

export function useTeacherHomeState(access: TeacherHomeAccess, onChanged: () => void) {
  const messages = useTeacherClassMessages(access);
  const requester = access?.requester ?? null;
  const scope = access?.scopeKey ?? null;
  const canReadRecords = access?.records ?? false;
  const [missing, setMissing] = useState(emptyPage);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [page, setPage] = useState(0);
  const [from, setFrom] = useState("");
  const [revision, setRevision] = useState(0);
  const scopeRef = useRef(scope); scopeRef.current = scope;
  const changedRef = useRef(onChanged); changedRef.current = onChanged;
  const retry = useCallback(() => setRevision(value => value + 1), []);
  const refreshAfterSave = useCallback(() => { retry(); changedRef.current(); }, [retry]);
  const setRange = useCallback((start: string) => { setFrom(start); setPage(0); }, []);
  useEffect(() => {
    setMissing(emptyPage); setError(null);
    if (!requester || !canReadRecords || !from) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    const today = getKoreaDateTimeParts().date;
    const earliest = new Date(Date.parse(`${today}T00:00:00Z`) - 365 * 86400000).toISOString().slice(0, 10);
    if (from > today) { setLoading(false); return; }
    getMissingClassLogs(requester, { from: from < earliest ? earliest : from, to: today, page }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setMissing(result); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("미작성 수업을 불러오지 못했습니다.")); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [requester, scope, canReadRecords, from, page, revision]);

  const loadAttendance = useAsyncCommand(async (context: SessionContext) => {
    if (!requester || !access?.attendance) throw new Error("출결을 조회할 권한이 없습니다.");
    return getSessionAttendance(requester, context, canReadRecords);
  });
  const saveAttendance = useAsyncCommand(async (input: { context: SessionContext; selections: AttendanceSelection[] }) => {
    if (!requester || !access?.attendance) throw new Error("출결을 저장할 권한이 없습니다.");
    try { return await saveSessionAttendance(requester, input.context, input.selections, canReadRecords); }
    finally { if (scopeRef.current === scope) refreshAfterSave(); }
  });
  const loadLog = useAsyncCommand(async (sessionId: string) => {
    if (!requester || !canReadRecords) throw new Error("수업 기록을 조회할 권한이 없습니다.");
    return getClassLog(requester, sessionId);
  });
  const loadNote = useAsyncCommand(async (link: ClassLogNoteLink) => {
    if (!requester || !canReadRecords) throw new Error("학생 메모를 조회할 권한이 없습니다.");
    return getClassLogStudentNote(requester, link);
  });
  const loadProgressPlan = useAsyncCommand(async (input: ProgressPlanInput) => {
    if (!requester || !canReadRecords) throw new Error("교안 순서를 조회할 권한이 없습니다.");
    return fetchProgressPlan(requester, input);
  });
  const saveLog = useAsyncCommand(async (input: { sessionId: string; create: CreateClassLog } | { sessionId: string; update: Pick<ClassLog, "version" | "progress" | "body"> }) => {
    if (!requester || !canReadRecords) throw new Error("수업 기록을 저장할 권한이 없습니다.");
    const saved = "create" in input ? await createClassLog(requester, input.sessionId, input.create) : await updateClassLog(requester, input.sessionId, input.update);
    if (scopeRef.current === scope) refreshAfterSave();
    return saved;
  });
  return { messages, query: { data: missing, isLoading, error, retry, setRange, setPage }, commands: { loadAttendance, saveAttendance, loadLog, loadNote, loadProgressPlan, saveLog }, available: { attendance: access?.attendance ?? false, records: canReadRecords }, scopeKey: scope, refreshAfterSave };
}
