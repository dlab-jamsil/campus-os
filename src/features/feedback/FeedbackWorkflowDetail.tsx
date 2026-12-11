import { useEffect, useRef, useState, type ComponentProps } from "react";
import { WorkflowConflictError, type WorkflowMutation, type WorkflowSnapshot, type WorkflowTarget } from "../../entities/feedback/api/feedback-workflow";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { FeedbackEditor } from "./FeedbackEditor";
import styles from "./FeedbackWorkflowDetail.module.css";

export type FeedbackWorkflowActions = {
  isAdmin: boolean;
  onReadWorkflow: (input: WorkflowTarget) => Promise<WorkflowSnapshot>;
  onMutateWorkflow: (input: WorkflowMutation) => Promise<WorkflowSnapshot>;
};
type Props = ComponentProps<typeof FeedbackEditor> & FeedbackWorkflowActions;
const timestamp = (value: string | null) => value ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

export function FeedbackWorkflowDetail(props: Props) {
  const commandFeedback = useCommandFeedback();
  const { target, phase, onReadWorkflow, onMutateWorkflow, isAdmin } = props;
  const [snapshot, setSnapshot] = useState<WorkflowSnapshot | null>(null);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [reason, setReason] = useState("");
  const [skipping, setSkipping] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);
  useUnsavedChanges(skipping && !!reason.trim());
  const busy = useRef(false);
  const targetRef = useRef(target); targetRef.current = target;
  useEffect(() => {
    let active = true;
    setSnapshot(null); setError("");
    void onReadWorkflow({ target: targetRef.current, phase }).then((result) => { if (active) setSnapshot(result); }).catch(() => { if (active) setError("피드백 상태를 불러오지 못했습니다. 다시 불러와 주세요."); });
    return () => { active = false; };
  }, [target.enrollmentId, target.semester.id, phase, onReadWorkflow, reload]);

  const mutate = async (action: WorkflowMutation["action"]) => {
    if (!snapshot || busy.current || conflict) return;
    busy.current = true; setPending(true); setError("");
    try {
      setSnapshot(await onMutateWorkflow({ target, phase, action, expectedVersion: snapshot.workflow.version, reason }));
      setSkipping(false); setReason("");
    } catch (cause) {
      commandFeedback?.handled(cause);
      if (cause instanceof WorkflowConflictError) { setSnapshot(cause.snapshot); setConflict(true); }
      else setSnapshot(null); // Unknown mutation outcome requires a fresh read before retrying.
      setError(cause instanceof Error ? cause.message : "피드백 상태를 변경하지 못했습니다.");
    } finally { busy.current = false; setPending(false); }
  };
  if (!snapshot) return <section className="section-panel" aria-label="피드백 상태"><p role={error ? "alert" : "status"}>{error || "피드백 상태를 불러오는 중…"}</p>{error && <button className="ghost-button" type="button" onClick={() => setReload((value) => value + 1)}>상태 다시 불러오기</button>}</section>;
  const { workflow } = snapshot;
  const entry = props.entry ?? snapshot.entry;
  const skipped = workflow.skipReason !== null;
  const slot = snapshot.target.phases.find((item) => item.phase === phase);
  const scheduleSkipped = slot?.status === "skipped" && !skipped;
  const deliveryLocked = props.delivery && ["pending", "unknown", "sent"].includes(props.delivery.status);
  const locked = pending || editing || props.isSaving || props.isSending || conflict;
  const reviewMatches = entry?.status === "draft" && workflow.feedbackVersion === entry.version;
  return <div className={styles.detail}>
    {skipped || scheduleSkipped ? <article className="section-panel"><h2>{target.student.name} · {slot?.phaseLabel}</h2><p>{target.semester.name} · {target.course.name}</p><p>{skipped ? "이 단계의 피드백을 제외했습니다." : "일정·수강 조건에 따라 작성 대상에서 제외된 단계입니다."}</p>{entry && <><p>작성 강사 {entry.author.name}</p><p className={styles.body}>{entry.body}</p></>}</article> : <FeedbackEditor {...props} entry={entry ?? undefined} onEditingChange={setEditing} onSend={async (entry) => { const result = await props.onSend(entry); setSnapshot((current) => current ? { ...current, entry: result.feedback } : current); return result; }} isSaving={props.isSaving || pending} onSaveDraft={async (input) => {
      const saved = await props.onSaveDraft(input);
      try { setSnapshot(await onReadWorkflow({ target, phase })); }
      catch { setSnapshot(null); setError("본문은 저장됐지만 검토 상태를 확인하지 못했습니다. 상태를 다시 불러와 주세요."); }
      return saved;
    }} />}
    <section className={`section-panel ${styles.workflow}`} aria-label="제외와 검토">
      <h3>제외와 검토</h3>
      {error && <p role="alert">{error}</p>}
      {conflict && <div><p>최신 본문과 상태를 표시했습니다. 입력한 제외 사유는 유지했습니다.</p><button className="ghost-button" type="button" onClick={() => { setConflict(false); setError(""); }}>최신 상태 확인</button></div>}
      {skipped ? <><p className={styles.body}>제외 사유: {workflow.skipReason}</p><p>제외 시각 {timestamp(workflow.skippedAt)}</p><button className="ghost-button" type="button" disabled={locked} onClick={() => void mutate("restore")}>제외 복원</button></> : <>
        <p>{workflow.reviewStatus === "REVIEWED" ? `검토 완료 ${timestamp(workflow.reviewedAt)}` : "검토 전"}</p>
        <p>검토는 내부 확인 기록이며 보호자 전송과 별개입니다. 본문을 수정하면 다시 검토해야 합니다.</p>
        <div className={styles.actions}>{isAdmin && entry?.status === "draft" && !scheduleSkipped && <button className="ghost-button" disabled={locked || !reviewMatches || workflow.reviewStatus === "REVIEWED"} type="button" onClick={() => void mutate("review")}>검토 완료</button>}
          {!scheduleSkipped && slot?.status !== "sent" && entry?.status !== "sent" && !deliveryLocked && <button className="ghost-button" disabled={locked} type="button" onClick={() => setSkipping(true)}>피드백 제외</button>}
        </div>
        {isAdmin && entry?.status === "draft" && !reviewMatches && <p role="status">본문이 변경되었습니다. 상태를 다시 불러온 뒤 검토해 주세요.</p>}
        {skipping && <div className={styles.skip}><label htmlFor="feedback-skip-reason">제외 사유</label><textarea id="feedback-skip-reason" maxLength={500} rows={3} value={reason} disabled={pending} onChange={(event) => setReason(event.target.value)} /><div className={styles.actions}><button className="primary-button" disabled={locked || !reason.trim()} type="button" onClick={() => void mutate("skip")}>제외 저장</button><button className="ghost-button" disabled={pending} type="button" onClick={() => setSkipping(false)}>제외 취소</button></div></div>}
      </>}
      <button className="ghost-button" type="button" disabled={locked} onClick={() => setReload((value) => value + 1)}>상태 다시 불러오기</button>
    </section>
  </div>;
}
