import { History, Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useRef, useState } from "react";
import { OperationConflictError, type OperationEditInput, type OperationHistoryPage } from "../../entities/operation/api/operation-log-edit";
import type { OperationLog } from "../../entities/operation/api/operation-log-mapper";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { Pagination } from "../../shared/ui/Pagination";
import styles from "./OperationRecordBody.module.css";

export type OperationRecordActions = {
  onEditOperationLog: (input: OperationEditInput) => Promise<OperationLog>;
  onLoadOperationHistory: (id: string, page: number) => Promise<OperationHistoryPage>;
  isAdmin: boolean;
};
export function OperationRecordBody({ row, currentAccountId, onEditOperationLog, onLoadOperationHistory, isAdmin }: OperationRecordActions & { row: OperationLog; currentAccountId: string }) {
  const feedback = useActionFeedback();
  const [draft, setDraft] = useState<string | null>(null);
  const [version, setVersion] = useState(row.version);
  const [conflict, setConflict] = useState<OperationLog | null>(null);
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<OperationHistoryPage | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyPage, setHistoryPage] = useState(0);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!historyOpen) return;
    let active = true; setHistory(null); setHistoryError(false);
    void onLoadOperationHistory(row.id, historyPage).then((result) => { if (active) setHistory(result); }).catch(() => { if (active) setHistoryError(true); });
    return () => { active = false; };
  }, [historyOpen, historyPage, retry, row.id, row.version, onLoadOperationHistory]);
  const save = async () => {
    if (saving.current || draft === null || !draft.trim() || conflict || !row.canEdit) return;
    saving.current = true; setPending(true);
    const saved = await feedback.run(async () => {
      try { await onEditOperationLog({ id: row.id, content: draft, expectedVersion: version }); }
      catch (cause) { if (cause instanceof OperationConflictError) setConflict(cause.current); throw cause; }
    });
    saving.current = false; setPending(false); if (saved) setDraft(null);
  };
  return <div className={styles.body}>
    {draft === null ? <p>{row.content}</p> : <>
      <label htmlFor={`operation-edit-${row.id}`}>본문 수정</label>
      <textarea id={`operation-edit-${row.id}`} autoFocus maxLength={2000} rows={4} value={draft} disabled={pending} onChange={(event) => setDraft(event.target.value)} />
      {feedback.notice}
      {conflict && <section className={styles.comparison} aria-label="최신 운영기록"><strong>최신 본문</strong><p>{conflict.content}</p>
        {conflict.canEdit ? <button className="ghost-button" type="button" onClick={() => { setVersion(conflict.version); setConflict(null); feedback.clear(); }}>최신 내용 확인 후 수정 계속</button> : <p>확인된 기록은 수정할 수 없습니다. 작성 내용을 복사한 뒤 닫아 주세요.</p>}
      </section>}
      <div className={styles.actions}><button className="primary-button" type="button" disabled={pending || !draft.trim() || !!conflict || !row.canEdit} onClick={() => void save()}>{pending ? "저장 중…" : "본문 저장"}</button><button className="ghost-button" type="button" disabled={pending} onClick={() => { setDraft(null); setConflict(null); feedback.clear(); }}>취소</button></div>
    </>}
    <div className={styles.actions}>
      {draft === null && row.canEdit && <IconButton label="본문 수정" type="button" onClick={() => { setDraft(row.content); setVersion(row.version); feedback.clear(); }}><Pencil aria-hidden="true" size={18} /></IconButton>}
      {(isAdmin || row.author.id === currentAccountId) && <IconButton label="수정 이력" type="button" aria-expanded={historyOpen} onClick={() => setHistoryOpen((open) => !open)}><History aria-hidden="true" size={18} /></IconButton>}
    </div>
    {historyOpen && <section className={styles.history} aria-label="수정 이력">
      <h4>수정 이력</h4>
      {historyError ? <><p role="alert">수정 이력을 불러오지 못했습니다.</p><button className="ghost-button" type="button" onClick={() => setRetry((value) => value + 1)}>이력 다시 불러오기</button></> : !history ? <p role="status">수정 이력을 불러오는 중…</p> : <>
        {history.items.length === 0 && <p>수정 이력이 없습니다.</p>}
        {history.items.map((entry) => <div className={styles.entry} key={entry.id}><strong>{entry.editorName}</strong><time dateTime={entry.editedAt}>{new Date(entry.editedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</time><span>수정 전</span><p>{entry.beforeContent}</p><span>수정 후</span><p>{entry.afterContent}</p></div>)}
        <Pagination label="수정 이력 페이지" page={history.page} totalPages={history.totalPages} onPageChange={setHistoryPage} summary={`${history.totalElements}건`} />
      </>}
    </section>}
  </div>;
}
