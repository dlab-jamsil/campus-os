import { useEffect, useId, useState } from "react";
import { CONTACT_NOTE_MAX_LENGTH, type ContactTask, type ContactTaskHistory } from "../../../entities/contact-task/contact-task";
import { TextareaControl } from "../../../shared/ui/FormControls";
import styles from "./ContactDetail.module.css";

export type LoadContactHistory = (taskId: string, signal?: AbortSignal) => Promise<ContactTaskHistory>;

type HistoryState = { state: "loading" } | { state: "error" } | { state: "loaded"; history: ContactTaskHistory };

const stampFormat = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });

// 완료한 대상의 이력. 버전이 바뀌면(다시 연락·다른 사람의 기록) 서버 이력을 다시 읽는다.
function ContactHistoryList({ load, task }: { load: LoadContactHistory; task: ContactTask }) {
  const [history, setHistory] = useState<HistoryState>({ state: "loading" });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setHistory({ state: "loading" });
    load(task.id, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setHistory({ state: "loaded", history: result }); })
      .catch(() => { if (!controller.signal.aborted) setHistory({ state: "error" }); });
    return () => controller.abort();
  }, [load, task.id, task.version, retry]);
  if (history.state === "loading") return <p className={styles.muted} role="status">연락 이력을 불러오는 중입니다.</p>;
  if (history.state === "error") return <p className={styles.error} role="alert">연락 이력을 불러오지 못했습니다. <button className={styles.link} onClick={() => setRetry((value) => value + 1)} type="button">이력 다시 불러오기</button></p>;
  const { items } = history.history;
  if (items.length === 0) return <p className={styles.muted}>아직 남긴 연락 기록이 없습니다.</p>;
  return (
    <ol aria-label="연락 이력" className={styles.history}>
      {items.map((item) => (
        <li key={item.version}>
          <span className={styles.meta}><time dateTime={item.completedAt}>{stampFormat.format(new Date(item.completedAt))}</time>{item.completedBy && <> · {item.completedBy.name}</>}</span>
          {item.note ? <p className={styles.note}>{item.note}</p> : <p className={styles.muted}>메모 없음</p>}
        </li>
      ))}
    </ol>
  );
}

/**
 * 행 아래에 펼치는 연락 기록 영역. 미완료면 결과 메모와 완료 저장, 완료면 이력과 다시 연락 기록을 보여 준다.
 * 저장이 실패하면 입력한 메모를 그대로 두어 최신 명단을 받은 뒤 다시 저장할 수 있게 한다.
 */
export function ContactDetail({ canWrite, id, loadHistory, onClose, onSubmit, saving, student, task }: { canWrite: boolean; id: string; loadHistory?: LoadContactHistory; onClose: () => void; onSubmit: (note: string) => Promise<boolean>; saving: boolean; student: string; task: ContactTask }) {
  const completed = task.status === "COMPLETED";
  const [writing, setWriting] = useState(canWrite && !completed);
  const [draft, setDraft] = useState("");
  const noteId = useId();
  const save = async () => {
    if (!(await onSubmit(draft))) return;
    setDraft("");
    if (completed) setWriting(false); else onClose();
  };
  return (
    <div aria-label={`${student} 연락 기록`} className={styles.detail} id={id} role="group">
      {completed && loadHistory && <ContactHistoryList load={loadHistory} task={task} />}
      {writing ? (
        <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <label className={styles.label} htmlFor={noteId}>{completed ? "다시 연락한 결과 메모" : "연락 결과 메모"} <small>선택</small></label>
          <TextareaControl className={styles.textarea} disabled={saving} id={noteId} maxLength={CONTACT_NOTE_MAX_LENGTH} onChange={(event) => setDraft(event.target.value)} placeholder="예: 어머니와 통화, 20분 늦게 도착 예정" rows={2} value={draft} />
          <div className={styles.actions}>
            <span aria-live="polite" className={styles.counter}>{draft.length}/{CONTACT_NOTE_MAX_LENGTH}</span>
            <button className="ghost-button" disabled={saving} onClick={() => { setDraft(""); if (completed) setWriting(false); else onClose(); }} type="button">취소</button>
            <button className="primary-button" disabled={saving} type="submit">{saving ? "저장 중" : completed ? "다시 연락 저장" : "연락 완료 저장"}</button>
          </div>
        </form>
      ) : (
        <div className={styles.actions}>
          <button className="ghost-button" onClick={onClose} type="button">닫기</button>
          {canWrite && <button className="primary-button" onClick={() => setWriting(true)} type="button">다시 연락 기록</button>}
        </div>
      )}
    </div>
  );
}
