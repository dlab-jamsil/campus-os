import { useEffect, useState } from "react";
import type { LearningEvidence } from "../../entities/feedback/api/learning-evidence";
import type { PortalReportAccess, ReportScope } from "../../entities/portal-report/models";
import { isApiError } from "../../shared/api/api-error";
import { Modal } from "../../shared/ui/Modal";
import styles from "./ReportEvidence.module.css";

type Props = {
  load: PortalReportAccess["learningEvidence"];
  scope: ReportScope;
  label: string;
  text: string;
  limit: number;
  disabled: boolean;
  onChange: (text: string) => void;
};

export function ReportEvidence(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button className={`ghost-button ${styles.trigger}`} type="button" aria-haspopup="dialog" disabled={props.disabled} onClick={() => setOpen(true)}>역량 평가 불러오기</button>
    {open && <EvidenceDialog {...props} key={`${props.scope.enrollmentId}:${props.scope.semesterId}:${props.scope.phase}`} close={() => setOpen(false)} />}
  </>;
}

// 교사가 확인할 내부 메모나 수업 식별자는 공개 가능한 본문에 넣지 않는다.
const phrase = (item: LearningEvidence) => `${item.title} — ${item.label}`;
const date = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });

function EvidenceDialog({ load, scope: { enrollmentId, semesterId }, label, text, limit, disabled, onChange, close }: Props & { close: () => void }) {
  const [items, setItems] = useState<LearningEvidence[] | null>(null);
  const [error, setError] = useState<"access" | "failed" | null>(null);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    setSelected([]); setItems(null); setError(null);
    load(enrollmentId, semesterId, controller.signal)
      .then(result => { if (!controller.signal.aborted) setItems(result); })
      .catch(cause => {
        if (!controller.signal.aborted) setError(isApiError(cause) && [401, 403, 404].includes(cause.status ?? 0) ? "access" : "failed");
      });
    return () => controller.abort();
  }, [load, enrollmentId, semesterId, retry]);
  const lines = items?.filter((_, index) => selected.includes(index)).map(phrase) ?? [];
  const next = (text ? [text, ...lines] : lines).join("\n");
  const excess = next.length - limit;
  return <Modal title="확정한 역량 평가" onClose={close}>
    <div className={styles.content}>
      {error === "access" ? <p role="alert">이 수강의 평가를 볼 수 없습니다.</p>
        : error ? <><p role="alert">평가를 불러오지 못했습니다.</p><button className="ghost-button" type="button" onClick={() => { setError(null); setRetry(value => value + 1); }}>다시 불러오기</button></>
        : !items ? <p role="status">평가를 불러오는 중입니다.</p>
        : !items.length ? <p role="status">이번 학기에 확정한 역량 평가가 없습니다.</p>
        : <>
          <p>선택한 문구를 ‘{label}’ 끝에 추가합니다. 교사용 메모는 제외됩니다.</p>
          <div className={styles.list} role="group" aria-label="추가할 평가">
            {items.map((item, index) => <label className={styles.item} key={index}>
              <input type="checkbox" checked={selected.includes(index)} onChange={() => setSelected(current => current.includes(index) ? current.filter(id => id !== index) : [...current, index])} />
              <span><small>{item.collectionTitle} ({date.format(new Date(item.confirmedAt))} 확정)</small>
                <strong>{phrase(item)}</strong>
                {item.note && <small>교사용 메모　{item.note}</small>}
              </span>
            </label>)}
          </div>
          {excess > 0 && <p role="alert">글자 수 제한을 {excess}자 넘었습니다. 선택을 줄이거나 본문을 편집해 주세요.</p>}
          <div className={styles.actions}>
            <button type="button" className="ghost-button" onClick={close}>취소</button>
            <button type="button" className="primary-button" disabled={!lines.length || excess > 0 || disabled} onClick={() => { onChange(next); close(); }}>초안에 추가{lines.length ? ` (${lines.length})` : ""}</button>
          </div>
        </>}
    </div>
  </Modal>;
}
