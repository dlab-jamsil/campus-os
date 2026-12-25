import { useEffect, useRef, useState } from "react";
import { reportRequestError } from "../../../entities/portal-report/block-content";
import { portalReportPhaseLabels } from "../../../entities/portal-report/models";
import type { ReportReviewAccess, ReviewPolicy } from "../../../entities/portal-report/review-models";
import { AsyncStateNotice } from "../../../shared/ui/AsyncStateNotice";
import { LoadingSkeleton } from "../../../shared/ui/LoadingSkeleton";
import { useUnsavedChanges } from "../../../shared/ui/useUnsavedChanges";
import styles from "./ReviewPolicyPanel.module.css";

type Props = { access: Pick<ReportReviewAccess, "policy" | "savePolicy"> };
type Message = { tone: "status" | "alert"; text: string };

const descriptions = { BEGINNING: "수업 소개와 학기 목표처럼 수업 공통 내용이 많아요.", MIDDLE: "목표 도달과 학습 지표가 처음 보호자에게 공개돼요.", ENDING: "학기 성과와 평가를 정리해 보호자에게 공개해요." } as const;
const changedAt = (value: string) => new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });

/** 캠퍼스의 유형별 검토 필수 설정(관리자 전용). 켠 유형은 관리자가 승인한 뒤에만 공개된다. */
export function ReviewPolicyPanel({ access }: Props) {
  const [saved, setSaved] = useState<ReviewPolicy | null>(null);
  const [phases, setPhases] = useState<ReviewPolicy["phases"]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState<Message | null>(null);
  // After a 409 whose reload also failed, the version on screen is known to be old; saving would only conflict again.
  const [stale, setStale] = useState(false);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const dirty = !!saved && JSON.stringify(phases) !== JSON.stringify(saved.phases);
  const { rememberField } = useUnsavedChanges(dirty);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    access.policy().then(policy => { if (active) { setSaved(policy); setPhases(policy.phases); setStale(false); setLoading(false); } })
      .catch((cause: unknown) => { if (active) { setError(cause instanceof Error ? cause : new Error("검토 설정을 불러오지 못했어요.")); setLoading(false); if (reload) setMessage({ tone: "alert", text: "최신 설정을 아직 불러오지 못했어요. 잠시 뒤 다시 불러와 주세요." }); } });
    return () => { active = false; };
  }, [access, reload]);
  useEffect(() => { if (message) messageRef.current?.focus({ preventScroll: true }); }, [message]);

  const save = async () => {
    if (!saved) return;
    setSaving(true); setMessage(null);
    try {
      const next = await access.savePolicy(saved.version, phases);
      setSaved(next); setPhases(next.phases);
      setMessage({ tone: "status", text: "검토 설정을 저장했어요. 이미 공개한 리포트는 그대로예요." });
    } catch (cause) {
      const failure = reportRequestError(cause);
      if (failure.status === 409) {
        try {
          const latest = await access.policy(); setSaved(latest); setPhases(latest.phases);
          setMessage({ tone: "alert", text: "다른 관리자가 먼저 바꾼 설정이 있어 저장하지 않았어요. 최신 설정을 불러왔어요. 확인한 뒤 다시 저장해 주세요." });
        } catch {
          setStale(true);
          setMessage({ tone: "alert", text: "다른 관리자가 먼저 바꾼 설정이 있어 저장하지 않았어요. 최신 설정도 불러오지 못했어요. 화면의 설정은 최신이 아니니 다시 불러온 뒤 확인해 주세요." });
        }
      } else setMessage({ tone: "alert", text: failure.status === 403 ? "검토 설정은 관리자만 바꿀 수 있어요." : "검토 설정을 저장하지 못했어요. 바꾼 내용은 그대로 있어요. 잠시 뒤 다시 저장해 주세요." });
    } finally { setSaving(false); }
  };

  if (loading && !saved) return <LoadingSkeleton label="리포트 검토 설정을 불러오는 중" rows={3} />;
  if (error && !saved) return <AsyncStateNotice error={error} isLoading={false} isPending={false} message="리포트 검토 설정을 불러오지 못했어요." onRetry={() => setReload(value => value + 1)} />;
  return <section className={`section-panel ${styles.panel}`} aria-labelledby="review-policy-title" onFocusCapture={rememberField}>
    <div className={styles.heading}>
      <h2 id="review-policy-title">리포트 유형별 관리자 승인</h2>
      <p className={styles.meta}>켠 유형은 강사가 검토를 요청하고 관리자가 승인한 뒤에만 보호자에게 공개돼요. 끈 유형은 작성한 강사가 바로 공개할 수 있어요.</p>
    </div>
    <fieldset className={styles.options} disabled={saving || stale}>
      <legend className={styles.legend}>승인 후 공개할 리포트 유형</legend>
      {phases.map(item => <label key={item.phase} className={styles.option}>
        <input type="checkbox" checked={item.reviewRequired} onChange={event => { const checked = event.target.checked; setMessage(null); setPhases(list => list.map(row => row.phase === item.phase ? { ...row, reviewRequired: checked } : row)); }} />
        <span className={styles.text}><strong>{portalReportPhaseLabels[item.phase]} 리포트</strong><small>{descriptions[item.phase]}</small></span>
        <span className={styles.state} aria-hidden="true">{item.reviewRequired ? "승인 필요" : "바로 공개"}</span>
      </label>)}
    </fieldset>
    {message && <p ref={messageRef} tabIndex={-1} className={styles.message} data-tone={message.tone} role={message.tone}>{message.text}</p>}
    <div className={styles.footer}>
      {stale ? <button className="primary-button" type="button" disabled={loading} onClick={() => { setMessage(null); setReload(value => value + 1); }}>최신 설정 다시 불러오기</button>
        : <button className="primary-button" type="button" disabled={!dirty || saving} onClick={() => void save()}>검토 설정 저장</button>}
      {saved?.updatedAt && <small className={styles.meta}>마지막 변경 {saved.updatedByName ?? "관리자"} · {changedAt(saved.updatedAt)}</small>}
    </div>
  </section>;
}
