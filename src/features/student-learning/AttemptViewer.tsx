import { useEffect, useState } from "react";
import type { LearningAttempt, LearningBlock, LearningPage, StudentLearningAccess } from "../../entities/lesson/student-learning";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { Modal } from "../../shared/ui/Modal";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import { verdict, when } from "./display";
import styles from "./LearningSummary.module.css";

type Props = {
  access: StudentLearningAccess; studentId: number; page: LearningPage;
  block: LearningBlock; label: string; onClose: () => void;
};

export function AttemptViewer({ access, studentId, page, block, label, onClose }: Props) {
  const [items, setItems] = useState<LearningAttempt[]>([]);
  const [before, setBefore] = useState<number | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void access.attempts(studentId, page.unitId, before, controller.signal)
      .then(({ items: batch, hasMore }) => {
        if (controller.signal.aborted) return;
        setItems(current => [...current, ...batch.filter(a => a.blockId === block.blockId && a.kind === block.kind)]);
        setNext(hasMore ? batch[batch.length - 1]?.id ?? null : null);
      })
      .catch(error => { if (!controller.signal.aborted) setError(error); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [access, studentId, page.unitId, block, before, retry]);
  const current = items[index];
  const previous = items[index + 1];
  return <Modal className={styles.viewer} onClose={onClose} title={page.pageTitle} eyebrow={label}>
    <div className={styles.content}>
      <small>이 페이지의 해설 {page.explanationCount}회 열람 {page.lastExplanationAt && `(최근 ${when(page.lastExplanationAt)})`}</small>
      {current && <>
        <SegmentedControl ariaLabel="제출한 답안" value={String(index)} onChange={v => setIndex(Number(v))}
          options={items.map((_, i) => ({ value: String(i), label: i === 0 ? "최근 제출" : `${i}회 전` }))} />
        <div className={styles.compare}>
          <Answer item={current} title="선택한 답안" compare={previous} />
          {previous && <Answer item={previous} title="직전 답안" compare={current} />}
        </div>
      </>}
      <AsyncStateNotice isLoading={loading} isPending={false} error={error} onRetry={() => setRetry(n => n + 1)} />
      {!loading && !error && !current && <p>{next ? "최근 기록에 이 문제의 답안이 없습니다." : "저장된 답안이 없습니다."}</p>}
      {!loading && !error && next !== null && <button className="ghost-button" type="button" onClick={() => setBefore(next)}>이전 제출 더 보기</button>}
    </div>
  </Modal>;
}

function Answer({ item, title, compare }: { item: LearningAttempt; title: string; compare?: LearningAttempt }) {
  const lines = item.kind === "code" ? compare?.answer?.split("\n") : undefined;
  return <section>
    <strong>{title} · {verdict[item.status]}</strong>
    <small>{when(item.submittedAt)}</small>
    {item.answer === null ? <p>답안 원문이 없습니다.</p> : item.answer === "" ? <p>빈 답안입니다.</p> :
      <pre tabIndex={0} aria-label={title}>{item.answer.split("\n").map((line, i) =>
        <span key={i} data-changed={lines && line !== lines[i]}>{line || "\n"}</span>)}</pre>}
    {item.feedback && <p>{item.feedback}</p>}
  </section>;
}
