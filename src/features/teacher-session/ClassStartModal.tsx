import { RefreshCw, Save } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { studentLabels } from "../../entities/student/student-label";
import { absenceConfirmation } from "../../entities/attendance/absence-confirmation";
import { attendanceInputSourceLabel } from "../../entities/attendance/input-source";
import type { ClassMessageCommands } from "../../entities/messages/teacher-class-message-models";
import { useEffect, useRef, useState } from "react";
import type { AttendanceSelection, AttendanceSaveResult, SessionAttendance, SessionContext, TeacherSession } from "../../entities/class-log/models";
import { Modal } from "../../shared/ui/Modal";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { ClassMessageBoundary } from "./ClassMessageBoundary";
import styles from "./ClassStartModal.module.css";

type Props = {
  session: TeacherSession;
  messages: ClassMessageCommands;
  scope: string;
  onLoad: (context: SessionContext) => Promise<SessionAttendance>;
  onSave: (input: { context: SessionContext; selections: AttendanceSelection[] }) => Promise<AttendanceSaveResult>;
  onClose: () => void;
};

export function ClassStartModal({ session, messages, scope, onLoad, onSave, onClose }: Props) {
  const [messageState, setMessageState] = useState({ dirty: false, pending: false });
  const [attendance, setAttendance] = useState<SessionAttendance | null>(null);
  const [draft, setDraft] = useState<Record<string, AttendanceSelection["status"]>>({});
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const resultRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!pending && (notice || error)) resultRef.current?.focus();
  }, [notice, error, pending]);
  const alive = useRef(true); const busy = useRef(false);
  const feedback = useCommandFeedback();
  const confirm = useConfirmation();
  const { confirmDiscard } = useUnsavedChanges(Object.keys(draft).length > 0 || pending || messageState.dirty || messageState.pending);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = async () => {
    setLoading(true); setError(""); setNotice("");
    try {
      const result = await onLoad(session);
      if (!alive.current) return;
      setAttendance(result);
      setDraft(current => Object.fromEntries(Object.entries(current).filter(([id]) => result.rows.some(row => row.enrollmentId === id && row.status === "미도착"))));
    } catch (cause) { feedback?.handled(cause); if (alive.current) setError("출결을 불러오지 못했습니다. 다시 불러온 뒤 확인해 주세요."); }
    finally { if (alive.current) setLoading(false); }
  };
  useEffect(() => { void load(); }, [session.id]);
  const save = async () => {
    if (busy.current || Object.keys(draft).length === 0) return;
    const selections = Object.entries(draft).map(([enrollmentId, status]) => ({ enrollmentId, status }));
    const absent = rows.filter(row => row.enrollmentId && draft[row.enrollmentId] === "결석");
    if (absent.length) {
      const options = absenceConfirmation(absent, session.date, roster);
      const otherCount = selections.length - absent.length;
      const description = [
        options.description,
        otherCount ? `출석·지각 변경 ${otherCount}건도 함께 저장됩니다.` : "",
        "출결 저장으로 문자가 발송되지는 않습니다.",
      ].filter(Boolean).join("\n");
      if (!await confirm({ ...options, confirmLabel: "출결 저장", description })) return;
    }
    busy.current = true; setPending(true); setError(""); setNotice("");
    try {
      const result = await onSave({ context: session, selections });
      if (!alive.current) return;
      setAttendance(result.attendance); setDraft({});
      setNotice(result.changedElsewhere ? "편집 중 출결이 변경됐습니다. 최신 상태를 확인하고 미확인 학생만 다시 선택해 주세요." : `출결 ${result.savedCount}건을 저장했습니다. 문자 발송과는 별도입니다.`);
    } catch (cause) {
      feedback?.handled(cause);
      if (alive.current) {
        // Groups may have committed before a later group or the refresh failed.
        await load();
        setError("일부 출결이 저장됐을 수 있습니다. 최신 상태를 다시 불러온 뒤 남은 미확인만 저장해 주세요.");
      }
    } finally { busy.current = false; if (alive.current) setPending(false); }
  };
  const close = () => { if (!pending && !messageState.pending) confirmDiscard(onClose); };
  const rows = attendance?.rows ?? [];
  const roster = [...(attendance?.dayRoster ?? rows), ...session.roster];
  const labelStudent = studentLabels(roster);
  const changes = Object.keys(draft).length;
  const counts = { 출석: 0, 지각: 0, 결석: 0, 미도착: 0 };
  for (const row of rows) counts[row.status]++;
  const refresh = <IconButton plain label="출결 다시 불러오기" disabled={loading || pending} onClick={() => void load()}>
    <RefreshCw aria-hidden="true" size={17} />
  </IconButton>;
  return <Modal headerAction={refresh} className={styles.modal} title={`${session.course} 출결 확인`} onClose={close} dismissible={!pending && !messageState.pending}>
    <div className={styles.content}>
      <div className={styles.scroll}>
        <p className={styles.context}>{session.date} · {session.time} · {session.room}<br />미확인 학생만 선택해 주세요.</p>
        {error && <p ref={resultRef} tabIndex={-1} role="alert">{error}</p>}
        {notice && <p ref={resultRef} tabIndex={-1} role="status">{notice}</p>}
        {loading ? <LoadingSkeleton label="수업 출결을 불러오는 중" rows={3} /> : attendance && <>
          <ul aria-label="수업 출결" className={styles.roster}>
            {rows.map(row => <li key={row.enrollmentId}>
              <div className={styles.identity}><strong>{row.student}</strong><span>{labelStudent(row).detail}</span><span>{row.status === "미도착" ? "미확인" : row.checkedAt !== "-" ? `확인 ${row.checkedAt}` : "확인 시각 없음"}</span>{row.status !== "미도착" && row.inputSource && row.inputSource !== "UNKNOWN" && <span>{attendanceInputSourceLabel(row.inputSource)}</span>}</div>
              {row.status === "미도착" && row.enrollmentId ? <div className={styles.statuses} role="group" aria-label={`${labelStudent(row).text} 출결`}>
                {(["출석", "지각", "결석"] as const).map(status => <button aria-pressed={draft[row.enrollmentId!] === status} disabled={pending} key={status} onClick={() => setDraft(current => {
                  const next = { ...current }; if (next[row.enrollmentId!] === status) delete next[row.enrollmentId!]; else next[row.enrollmentId!] = status; return next;
                })} type="button">{status}</button>)}
              </div> : <StatusBadge status={row.status} />}
            </li>)}
          </ul>
          {rows.length === 0 && <p role="status">이 회차의 출결 대상이 없습니다.</p>}
          {(attendance.excluded.length > 0 || attendance.exclusionError) && <section className={styles.excluded} aria-label="출결 대상 아님">
            <h3>출결 대상 아님</h3>
            {attendance.excluded.map(item => <p key={item.studentId}><strong>{item.name}</strong> <span>{item.reason}</span></p>)}
            {attendance.exclusionError && <p role="status">휴원·대상 제외 사유를 모두 불러오지 못했습니다. 출결 명단은 서버에서 확인한 대상입니다.</p>}
          </section>}
        </>}
      </div>
      <div className={styles.footer}>
        {attendance && <span>출석 {counts.출석} · 지각 {counts.지각} · 결석 {counts.결석} · 미확인 {counts.미도착} / {rows.length}명</span>}
        {changes > 0 && <span>저장 안 한 변경 {changes}건</span>}
        <button className="ghost-button" disabled={pending || messageState.pending} onClick={close} type="button">나중에</button>
        <button className={`primary-button ${styles.primaryAction}`} disabled={loading || pending || !changes} onClick={() => void save()} type="button">
          <Save aria-hidden="true" size={17} />{pending ? "저장 중…" : "출결 저장"}
        </button>
      </div>
      <ClassMessageBoundary key={`${scope}:${session.id}`} sessionId={session.id} scope={scope} rows={rows} commands={messages} onState={setMessageState} />
    </div>
  </Modal>;
}
