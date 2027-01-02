import { StudentSearchSelect } from "../../shared/ui/StudentSearchSelect";
import { useEffect, useRef, useState } from "react";
import type { ClassLog, ClassLogNoteLink, CreateClassLog, SessionAttendance, SessionContext, TeacherSession } from "../../entities/class-log/models";
import type { ClassStudentNote } from "../../entities/schedule/api/class-student-note-repository";
import { Modal } from "../../shared/ui/Modal";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { isApiError } from "../../shared/api/api-error";
import { submissionId } from "./session-reminders";
import { SavedClassNote } from "./SavedClassNote";
import { ClassProgressField, type ProgressPlanState } from "./ClassProgressField";
import { findProgressOption, nextProgressOption, suggestProgress, type ProgressPlan } from "../../entities/class-log/progress-plan";
import styles from "./ClassEndModal.module.css";

type Props = {
  session: TeacherSession;
  accountId: string;
  scopeKey: string;
  canReadAttendance: boolean;
  onLoadAttendance: (context: SessionContext) => Promise<SessionAttendance>;
  onLoad: (sessionId: string) => Promise<ClassLog | null>;
  onLoadNote: (link: ClassLogNoteLink) => Promise<ClassStudentNote>;
  /** 같은 반의 이전 회차(최근 순). 직전 기록의 다음 챕터를 기본 진도로 채운다. */
  previousSessions: Array<{ id: string; date: string }>;
  onLoadProgressPlan: (input: { classId: string; previousSessions: Array<{ id: string; date: string }> }) => Promise<ProgressPlan>;
  onSave: (input: { sessionId: string; create: CreateClassLog } | { sessionId: string; update: Pick<ClassLog, "version" | "progress" | "body"> }) => Promise<ClassLog>;
  onClose: () => void;
  onContinueFeedback?: () => void;
  onRecovered: () => void;
};

export function ClassEndModal({ session, accountId, scopeKey, canReadAttendance, onLoadAttendance, onLoad, onLoadNote, previousSessions, onLoadProgressPlan, onSave, onClose, onContinueFeedback, onRecovered }: Props) {
  const [saved, setSaved] = useState<ClassLog | null>(null);
  const [remote, setRemote] = useState<ClassLog | null>(null);
  const [progress, setProgress] = useState("");
  const [customProgress, setCustomProgress] = useState(false);
  const [plan, setPlan] = useState<ProgressPlanState>({ status: "loading" });
  const [prefill, setPrefill] = useState("");
  const prefillChecked = useRef(false);
  const [body, setBody] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [selectedStudent, setSelectedStudent] = useState("");
  const [handoff, setHandoff] = useState(false);
  const [deskBody, setDeskBody] = useState("");
  const [attendance, setAttendance] = useState<SessionAttendance | null>(null);
  const [attendanceError, setAttendanceError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [clientSubmissionId] = useState(() => submissionId(scopeKey, session.id));
  const alive = useRef(true); const busy = useRef(false);
  const feedback = useCommandFeedback();
  const dirty = progress !== (saved?.progress ?? prefill) || body !== (saved?.body ?? "") || (!saved && (Object.values(notes).some(Boolean) || handoff || Boolean(deskBody)));
  const { confirmDiscard } = useUnsavedChanges(dirty || pending);
  const options = plan.status === "ready" ? plan.plan.options : [];
  const suggestion = plan.status === "ready" ? suggestProgress(plan.plan) : null;
  const applySaved = (log: ClassLog) => {
    setSaved(log); setProgress(log.progress); setCustomProgress(!findProgressOption(options, log.progress)); setBody(log.body); setNotes({}); setDeskBody(""); setHandoff(false); setRemote(null); setUncertain(false);
  };
  const load = async () => {
    setLoading(true); setLoadFailed(false); setError("");
    try { const log = await onLoad(session.id); if (alive.current && log) applySaved(log); }
    catch (cause) { feedback?.handled(cause); if (alive.current) { setLoadFailed(true); setError("저장된 기록을 확인하지 못했습니다. 다시 불러온 뒤 작성해 주세요."); } }
    finally { if (alive.current) setLoading(false); }
  };
  const loadPlan = async () => {
    setPlan({ status: "loading" });
    try { const result = await onLoadProgressPlan({ classId: session.classId, previousSessions }); if (alive.current) setPlan({ status: "ready", plan: result }); }
    catch (cause) { feedback?.handled(cause); if (alive.current) setPlan({ status: "error" }); }
  };
  // 교안 순서와 저장된 기록을 모두 확인한 뒤 한 번만 기본값을 채운다. 강사가 먼저 적은 진도는 덮어쓰지 않는다.
  useEffect(() => {
    if (plan.status !== "ready" || loading || loadFailed || prefillChecked.current) return;
    prefillChecked.current = true;
    if (saved) { setCustomProgress(!findProgressOption(plan.plan.options, saved.progress)); return; }
    if (plan.plan.options.length === 0) { setCustomProgress(true); return; }
    if (progress.trim()) { setCustomProgress(!findProgressOption(plan.plan.options, progress)); return; }
    const next = suggestion && (suggestion.kind === "next" || suggestion.kind === "first") ? suggestion.option : null;
    if (next) { setProgress(next.label); setPrefill(next.label); setCustomProgress(false); }
  }, [plan, loading, loadFailed, saved]);
  useEffect(() => {
    alive.current = true; void load(); void loadPlan();
    if (canReadAttendance) onLoadAttendance(session).then(result => { if (alive.current) setAttendance(result); }).catch(cause => { feedback?.handled(cause); if (alive.current) setAttendanceError(true); });
    return () => { alive.current = false; };
  }, [session.id]);
  const save = async () => {
    if (busy.current || uncertain || remote || loadFailed) return;
    busy.current = true; setPending(true); setError(""); setNotice("");
    try {
      const result = await onSave(saved ? { sessionId: session.id, update: { progress: progress.trim(), body: body.trim(), version: saved.version } } : {
        sessionId: session.id, create: { clientSubmissionId, progress: progress.trim(), body: body.trim(), studentNotes: Object.entries(notes).filter(([, text]) => text.trim()).map(([enrollmentId, text]) => ({ enrollmentId, body: text.trim() })), deskHandoff: handoff ? deskBody.trim() : null },
      });
      if (alive.current) {
        applySaved(result);
        const following = nextProgressOption(options, result.progress);
        setNotice(`수업 기록을 저장했습니다. 선택한 학생 메모와 데스크 전달도 함께 저장됐습니다.${following ? ` 다음 수업 기본 진도: ${following.label}` : ""}`);
      }
    } catch (cause) {
      feedback?.handled(cause);
      if (!alive.current) return;
      const definite = isApiError(cause) && cause.status !== undefined && cause.status >= 400 && cause.status < 500 && cause.status !== 409;
      setUncertain(!definite);
      setError(definite ? "기록을 저장하지 못했습니다. 입력과 작성 권한을 확인한 뒤 다시 저장해 주세요. 작성 내용은 유지됩니다." : "저장 여부를 확인해야 합니다. 작성 내용은 유지됩니다. 저장 결과를 먼저 확인해 주세요.");
    } finally { busy.current = false; if (alive.current) setPending(false); }
  };
  const recheck = async () => {
    if (busy.current) return;
    busy.current = true; setPending(true); setError("");
    try {
      const log = await onLoad(session.id);
      if (!alive.current) return;
      const recoveredCreate = !saved && log?.clientSubmissionId === clientSubmissionId && log.authorAccountId === accountId;
      const matchingUpdate = saved && log && log.version > saved.version && log.progress === progress.trim() && log.body === body.trim();
      if (log && (recoveredCreate || matchingUpdate)) {
        applySaved(log); onRecovered(); setNotice("서버에서 저장된 기록을 확인했습니다.");
      } else if (log && (!saved || log.version !== saved.version)) {
        setRemote(log); setError("다른 저장 내용이 있습니다. 작성 내용은 유지됩니다. 서버 기록을 확인한 뒤 불러오세요.");
      } else {
        setUncertain(false); setNotice("새로 저장된 기록이 없습니다. 작성 내용을 확인한 뒤 다시 저장할 수 있습니다.");
      }
    } catch (cause) { feedback?.handled(cause); if (alive.current) setError("저장 결과를 확인하지 못했습니다. 중복 저장하지 말고 다시 확인해 주세요."); }
    finally { busy.current = false; if (alive.current) setPending(false); }
  };
  const close = () => { if (!pending) confirmDiscard(onClose); };
  const invalid = !progress.trim() || !body.trim() || (handoff && !deskBody.trim());
  const rows = attendance?.rows ?? [];
  return <Modal className={styles.modal} title={`${session.course} 수업 기록`} onClose={close} dismissible={!pending}>
    <div className={styles.content}>
      <p className={styles.context}>{session.date} · {session.time} · {session.room}</p>
      {loading ? <LoadingSkeleton label="수업 기록을 불러오는 중" rows={3} /> : <>
        {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
        {loadFailed ? <button className="ghost-button" onClick={() => void load()} type="button">기록 다시 불러오기</button> : <>
          {uncertain && <button className="ghost-button" disabled={pending} onClick={() => void recheck()} type="button">저장 결과 확인</button>}
          {remote && <section className={styles.conflict} aria-label="서버에 저장된 수업 기록"><h3>서버 기록</h3><p>{remote.progress}</p><p>{remote.body}</p><button className="ghost-button" disabled={pending} onClick={() => confirmDiscard(() => applySaved(remote))} type="button">서버 기록 불러오기</button></section>}
          <form onSubmit={event => { event.preventDefault(); void save(); }} className={styles.form}>
            <fieldset disabled={pending || uncertain || Boolean(remote)}>
              <ClassProgressField state={plan} suggestion={suggestion} value={progress} custom={customProgress} editingSaved={Boolean(saved)} onChange={(value, custom) => { setProgress(value); setCustomProgress(custom); }} onRetry={() => void loadPlan()} />
              <label>수업 기록<textarea maxLength={5000} required rows={4} value={body} onChange={event => setBody(event.target.value)} placeholder="오늘 수업에서 남길 내용" /></label>
              {!saved && <>
                <section className={styles.notes} aria-label="학생별 메모">
                  <h3>학생별 메모 <span>(선택)</span></h3>
                  {!canReadAttendance || attendanceError ? <p>수강 정보를 확인할 수 없어 학생 메모를 추가할 수 없습니다. 수업 기록은 저장할 수 있습니다.</p> : <>
                    <label>메모할 학생<StudentSearchSelect ariaLabel="메모할 학생" listPlacement="inline" students={rows.flatMap(row => row.enrollmentId ? [{ id: row.enrollmentId, name: row.student, studentNumber: row.studentId }] : [])} clearLabel="선택 해제" value={selectedStudent} onChange={setSelectedStudent} /></label>
                    {selectedStudent && <label>{rows.find(row => row.enrollmentId === selectedStudent)?.student} 메모<textarea maxLength={2000} rows={3} value={notes[selectedStudent] ?? ""} onChange={event => setNotes(current => ({ ...current, [selectedStudent]: event.target.value }))} /></label>}
                    {Object.entries(notes).filter(([, text]) => text.trim()).map(([id, text]) => <div className={styles.note} key={id}><strong>{rows.find(row => row.enrollmentId === id)?.student}</strong><p>{text}</p><button className="ghost-button" onClick={() => { setNotes(current => { const next = { ...current }; delete next[id]; return next; }); }} type="button">메모 제외</button></div>)}
                  </>}
                </section>
                <label className={styles.toggle}><input checked={handoff} onChange={event => setHandoff(event.target.checked)} type="checkbox" />데스크에 전달</label>
                {handoff && <label>데스크 전달 내용<textarea maxLength={2000} required rows={3} value={deskBody} onChange={event => setDeskBody(event.target.value)} /></label>}
              </>}
              {saved && <p className={styles.receipt}>저장된 학생 메모 {saved.studentNotes.length}건 · 데스크 전달 {saved.operationLogId ? "저장됨" : "없음"}. 수정 저장은 진도와 수업 기록만 바꿉니다.</p>}
              {attendance && <p className={styles.context}>확인된 출결: 출석 {rows.filter(row => row.status === "출석").length}, 지각 {rows.filter(row => row.status === "지각").length}, 결석 {rows.filter(row => row.status === "결석").length}, 미확인 {rows.filter(row => row.status === "미도착").length}. 문자 발송 결과와는 별도입니다.</p>}
            </fieldset>
            <div className={styles.footer}><button className="ghost-button" disabled={pending} onClick={close} type="button">나중에 쓰기</button><button className={`primary-button ${styles.primaryAction}`} disabled={invalid || pending || uncertain || Boolean(remote) || !dirty} type="submit">{pending ? "저장 중…" : saved ? "기록 수정 저장" : "기록 저장"}</button></div>
          </form>
          {saved && saved.studentNotes.length > 0 && <section className={styles.notes} aria-label="저장된 학생 메모">
            <h3>저장된 학생 메모</h3>
            {saved.studentNotes.map((link, index) => <SavedClassNote key={link.noteId} link={{ ...link, sessionId: saved.sessionId }} studentName={rows.find(row => row.enrollmentId === link.enrollmentId)?.student} index={index} onLoad={onLoadNote} />)}
          </section>}
          {onContinueFeedback && <button className="ghost-button" disabled={pending} onClick={() => confirmDiscard(onContinueFeedback)} type="button">학기 피드백 이어쓰기</button>}
        </>}
      </>}
    </div>
  </Modal>;
}
