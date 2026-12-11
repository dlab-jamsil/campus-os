import { useState } from "react";
import { contactTaskFailureMessages, newContactIdempotencyKey, type ContactCompletionResult, type ContactTaskCompletionInput } from "../../../entities/contact-task/api/contact-task-repository";
import type { ContactTask } from "../../../entities/contact-task/contact-task";
import styles from "./FollowUpPanels.module.css";

export type CompleteContact = (input: ContactTaskCompletionInput) => Promise<ContactCompletionResult>;

// 한 대상의 저장 시도. 결과를 확인하지 못한 시도는 같은 키·버전으로 다시 보내 서버가 첫 결과를 돌려주게 한다.
export type ContactAttempt = { student: string } & (
  | { phase: "saving"; key: string; version: number; note: string }
  | { phase: "unconfirmed"; key: string; version: number; note: string; message: string }
  | { phase: "failed"; message: string }
  | { phase: "stale"; message: string });

const timeFormat = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });
export const completedSummary = (task: ContactTask) =>
  [task.completedAt ? timeFormat.format(new Date(task.completedAt)) : null, task.completedBy?.name].filter(Boolean).join(" · ");

export function useContactCompletion(onComplete: CompleteContact | undefined) {
  const [attempts, setAttempts] = useState<Record<string, ContactAttempt>>({});
  const set = (id: string, attempt: ContactAttempt | null) => setAttempts((current) => {
    const next = { ...current };
    if (attempt) next[id] = attempt; else delete next[id];
    return next;
  });
  // 결과 미확인 뒤 다시 보낼 때는 같은 키·버전·메모를 그대로 쓴다. 메모를 바꾸면 서버가 다른 요청으로 보고 거절하기 때문이다.
  // 반환값: 저장이 서버에서 확인됐는지. 실패하면 호출한 쪽은 입력한 메모를 지우지 않는다.
  const submit = async (task: ContactTask, student: string, note?: string): Promise<boolean> => {
    if (!onComplete) return false;
    const previous = attempts[task.id];
    if (previous?.phase === "saving") return false;
    const retry = previous?.phase === "unconfirmed" && (note === undefined || note.trim() === previous.note) ? previous : null;
    const key = retry?.key ?? newContactIdempotencyKey();
    const version = retry?.version ?? task.version;
    const memo = retry?.note ?? (note ?? "").trim();
    set(task.id, { phase: "saving", student, key, version, note: memo });
    let result: ContactCompletionResult;
    try {
      result = await onComplete({ taskId: task.id, expectedVersion: version, idempotencyKey: key, note: memo || null });
    } catch {
      result = { ok: false, failure: "unknown", refreshed: false };
    }
    if (result.ok) set(task.id, result.refreshed ? null : { phase: "stale", student, message: "연락 완료를 저장했지만 최신 명단을 다시 불러오지 못했습니다." });
    else if (result.failure === "unknown") set(task.id, { phase: "unconfirmed", student, key, version, note: memo, message: contactTaskFailureMessages.unknown });
    else {
      const changed = result.failure === "conflict" || result.failure === "not-target";
      const suffix = !changed ? "" : result.refreshed ? " 최신 명단을 다시 불러왔습니다." : " 최신 명단을 다시 불러오지 못했습니다.";
      set(task.id, { phase: "failed", student, message: `${contactTaskFailureMessages[result.failure]}${suffix}` });
    }
    return result.ok;
  };
  return { attempts, submit, dismiss: (id: string) => set(id, null) };
}

type ContactActionProps = {
  attempt?: ContactAttempt;
  canComplete: boolean;
  canReadHistory: boolean;
  detailId: string;
  expanded: boolean;
  onRetry: (task: ContactTask, student: string) => void;
  onRetryList: () => void;
  onToggle: () => void;
  student: string;
  task: ContactTask | null | undefined;
};

// 연락 완료는 행 아래 메모 영역을 열고, 완료한 대상은 같은 자리에서 이력과 메모를 연다.
export function ContactAction({ attempt, canComplete, canReadHistory, detailId, expanded, onRetry, onRetryList, onToggle, student, task }: ContactActionProps) {
  if (!task) return <span className={styles.action} />;
  const completed = task.status === "COMPLETED";
  const saving = attempt?.phase === "saving";
  const unconfirmed = attempt?.phase === "unconfirmed";
  return (
    <>
      <span className={styles.action}>
        {completed
          ? <span className={styles.done}><b>연락 완료</b><small>{completedSummary(task)}</small>{(canReadHistory || canComplete) && <button aria-controls={expanded ? detailId : undefined} aria-expanded={expanded} aria-label={`${student} 연락 이력과 메모`} className={styles.more} onClick={onToggle} type="button">이력·메모</button>}</span>
          : canComplete && (unconfirmed
            ? <button aria-label={`${student} 연락 완료 다시 시도`} className={styles.reveal} onClick={() => onRetry(task, student)} type="button">다시 시도</button>
            : <button aria-controls={expanded ? detailId : undefined} aria-expanded={expanded} aria-label={`${student} 연락 완료 기록`} className={styles.reveal} disabled={saving} onClick={onToggle} type="button">{saving ? "저장 중" : "연락 완료"}</button>)}
      </span>
      {attempt && attempt.phase !== "saving" && <span className={styles.attempt} data-tone={attempt.phase === "stale" ? "info" : "error"} role={attempt.phase === "stale" ? "status" : "alert"}>
        {attempt.message}
        {attempt.phase === "stale" && <button className={styles.more} onClick={onRetryList} type="button">명단 다시 불러오기</button>}
      </span>}
    </>
  );
}
