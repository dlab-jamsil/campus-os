import { useEffect, useState } from "react";
import type { ObjectiveOwner, ObjectiveRevision, ObjectiveRevisionPage } from "../../entities/objective/model/objective";
import { formatKoreaShortDateTime } from "../../shared/lib/korea-date";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { Modal } from "../../shared/ui/Modal";
import type { LessonObjectiveAccess } from "./lesson-objective-draft";
import { LessonObjectiveView } from "./LessonObjectiveView";
import styles from "./LessonObjectiveView.module.css";

type Props = { access: LessonObjectiveAccess; owner: ObjectiveOwner; chapters: { id: string; title: string }[]; onClose: () => void };
const pageSize = 20;

/** 최신순 저장 이력과 선택한 저장 시점의 전체 지표를 보여 줍니다. 읽기 전용입니다. */
export function LessonObjectiveHistory({ access, owner, chapters, onClose }: Props) {
  const [rows, setRows] = useState<ObjectiveRevisionPage["content"]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [listState, setListState] = useState<{ loading: boolean; error: Error | null }>({ loading: true, error: null });
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<ObjectiveRevision | null>(null);
  const [detailState, setDetailState] = useState<{ loading: boolean; error: Error | null }>({ loading: false, error: null });
  const [detailRetry, setDetailRetry] = useState(0);
  const { revisions, revision, error } = access;
  const failure = (cause: unknown) => new Error(error(cause).message);
  // owner는 부모가 교안마다 한 번 만든 값이라 의존성에 그대로 둡니다.

  useEffect(() => {
    const controller = new AbortController();
    setListState({ loading: true, error: null });
    revisions(owner, page, pageSize, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setRows(current => page === 0 ? result.content : [...current, ...result.content]);
      setTotal(result.totalElements); setListState({ loading: false, error: null });
      if (page === 0 && result.content[0]) setSelected(current => current ?? result.content[0].revision);
    }).catch(cause => { if (!controller.signal.aborted) setListState({ loading: false, error: failure(cause) }); });
    return () => controller.abort();
  }, [revisions, owner, page, retry]);

  useEffect(() => {
    if (selected === null) return;
    const controller = new AbortController();
    setDetail(null); setDetailState({ loading: true, error: null });
    revision(owner, selected, controller.signal).then(result => {
      if (!controller.signal.aborted) { setDetail(result); setDetailState({ loading: false, error: null }); }
    }).catch(cause => { if (!controller.signal.aborted) setDetailState({ loading: false, error: failure(cause) }); });
    return () => controller.abort();
  }, [revision, owner, selected, detailRetry]);

  return <Modal title="평가지표 저장 이력" className={styles.dialog} onClose={onClose}>
    <div className={styles.history}>
      <div className={styles.revisions}>
        {!listState.loading && !listState.error && !rows.length && <p className={styles.empty}>아직 저장한 적이 없어요.</p>}
        {rows.length > 0 && <ul aria-label="저장 시점">
          {rows.map(row => <li key={row.revision}>
            <button type="button" aria-current={row.revision === selected ? "true" : undefined} onClick={() => setSelected(row.revision)}>
              <strong>{formatKoreaShortDateTime(row.changedAt) ?? "시각 확인 필요"}</strong>
              <span>{row.changedByName} · 지표 {row.itemCount}개</span>
            </button>
          </li>)}
        </ul>}
        <AsyncStateNotice error={listState.error} isLoading={listState.loading && page === 0} isPending={false} onRetry={() => setRetry(value => value + 1)} />
        {rows.length < total && !listState.error && <button className="ghost-button" type="button" disabled={listState.loading} onClick={() => setPage(value => value + 1)}>{listState.loading ? "불러오는 중…" : "이전 이력 더 보기"}</button>}
      </div>
      <div className={styles.detail}>
        <AsyncStateNotice error={detailState.error} isLoading={detailState.loading} isPending={false} onRetry={() => setDetailRetry(value => value + 1)} />
        {detail && <LessonObjectiveView items={detail.items} chapters={chapters} label={`${formatKoreaShortDateTime(detail.changedAt) ?? ""} 저장 내용`} />}
      </div>
    </div>
  </Modal>;
}
