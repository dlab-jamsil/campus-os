import { StudentSearchSelect } from "../../shared/ui/StudentSearchSelect";
import { FilterChip } from "../../shared/ui/FilterChip";
import { RefreshCw, Trash2, Undo2 } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { isCancelableCampaign, type MessageCampaign, type MessageDelivery } from "../../entities/messages/message-models";
import { formatKoreaDateTime } from "../../shared/lib/korea-date";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { studentGuardianLabel } from "../../entities/guardian/guardian-display";
import { DraftModal } from "../../shared/ui/DraftModal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import type { MessagesPageProps } from "./message-page-types";
import { campaignStatusLabels, deliveryLabels, labelOf, targetSummary } from "./message-labels";
import { ScheduledCampaigns } from "./ScheduledCampaigns";
import styles from "./MessageHistory.module.css";

const statusFilters = [["ALL", "전체"], ["UNKNOWN", "확인 필요"], ["FAILED", "실패"], ["SENT", "접수됨"]] as const;
type HistoryStatus = (typeof statusFilters)[number][0];

type DeliveryGroup = { campaign: MessageCampaign; original: MessageDelivery; final: MessageDelivery };
function recipientLabel(delivery: MessageDelivery) {
  return studentGuardianLabel(delivery.studentName, { name: delivery.guardianName, relationship: delivery.guardianRelationship });
}

function initialDeliveryTime({ original, campaign }: DeliveryGroup) {
  const sentAt = original.sentAt ?? campaign.sentAt;
  if (sentAt) return { label: "최초 발송", value: formatKoreaDateTime(sentAt) };
  if (campaign.scheduledAt) return { label: "예약 시각", value: formatKoreaDateTime(campaign.scheduledAt) };
  return { label: "발송 요청", value: formatKoreaDateTime(campaign.createdAt) };
}

export function MessageHistory(props: MessagesPageProps) {
  const { campaigns, detail, selectedId, onSelect, onRetry, isLoading, detailLoading, isPending, onRetryDelivery, onReconcile, hasOlderCampaigns, olderCampaignsLoading } = props;
  const feedback = useActionFeedback();
  const confirm = useConfirmation();
  const heading = useRef<HTMLHeadingElement>(null);
  const cancelSchedule = async (campaign: MessageCampaign) => {
    const when = campaign.scheduledAt ? `${formatKoreaDateTime(campaign.scheduledAt)} 예약` : "예약";
    const confirmed = await confirm({ title: "예약을 취소할까요?", description: `‘${campaign.title}’ ${when} · ${campaign.recipientCount.toLocaleString("ko-KR")}명\n취소하면 이 문자는 보내지 않습니다. 다시 보내려면 새로 작성해야 합니다.`, confirmLabel: "예약 취소", cancelLabel: "그대로 두기" });
    if (confirmed && await feedback.run(() => props.onCancelCampaign({ campaignId: campaign.id }))) {
      // The pressed button leaves with the canceled row; keep keyboard focus in the history instead of the page top.
      heading.current?.focus(); props.onRefreshSummary();
    }
  };
  async function retryDelivery(group: DeliveryGroup) {
    const { campaign, final } = group;
    const time = initialDeliveryTime(group);
    const confirmed = await confirm({
      title: "다시 보낼까요?",
      description: [
        `${recipientLabel(final)} · ${final.maskedPhone}`,
        campaign.title,
        `${time.label} · ${time.value}`,
        "다시 보내면 문자 비용이 발생해요.",
      ].join("\n"),
      confirmLabel: "다시 보내기",
      destructive: false,
    });
    if (confirmed) void feedback.run(() => onRetryDelivery({ campaignId: campaign.id, deliveryId: final.id }));
  }

  const [studentId, setStudentId] = useState("");
  const [reconciling, setReconciling] = useState<DeliveryGroup | null>(null);
  const hydrated = campaigns.map(item => detail?.id === item.id ? detail : item);
  const visible = selectedId ? hydrated.filter(item => item.id === selectedId) : hydrated;
  useEffect(() => {
    if (isPending || olderCampaignsLoading) return;
    window.addEventListener("focus", onRetry);
    return () => window.removeEventListener("focus", onRetry);
  }, [isPending, olderCampaignsLoading, onRetry]);

  const [announcement, setAnnouncement] = useState("");
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  useEffect(() => {
    if (focusTarget === null || isPending || detailLoading || isLoading) return;
    const actions = heading.current?.closest("section")?.querySelectorAll<HTMLButtonElement>("[data-delivery-action]");
    const target = Array.from(actions ?? []).find(button => button.dataset.deliveryAction === focusTarget);
    (target ?? heading.current)?.focus();
    setFocusTarget(null);
  }, [focusTarget, isPending, detailLoading, isLoading]);

  function toggleRemoved({ final }: DeliveryGroup, dismissed: boolean) {
    void feedback.run(async () => {
      try {
        setAnnouncement("");
        const failures = problems.filter(item => item.final.status === "FAILED");
        const index = failures.findIndex(item => item.final.id === final.id);
        const next = failures[index + 1] ?? failures[index - 1];
        await props.onSetDismissed({ deliveryId: final.id, version: final.version, dismissed });
        setAnnouncement(dismissed ? "실패 기록을 목록에서 삭제했습니다." : "실패 기록을 복원했습니다.");
        setFocusTarget(dismissed ? String(next?.final.id ?? "") : String(final.id));
      } finally {
        props.onRefreshSummary();
      }
    });
  }
  const matches = visible.flatMap(campaign => campaign.recipients.filter(item => !item.fallbackOfDeliveryId && (!studentId || item.studentId === studentId)).map(original => ({ campaign, original, final: campaign.recipients.find(item => item.id === original.fallbackDeliveryId || item.fallbackOfDeliveryId === original.id) ?? original })));
  const isRemoved = (group: DeliveryGroup) => group.final.status === "FAILED" && group.final.dismissed === true;
  const deleted = matches.filter(isRemoved);
  const groups = matches.filter(group => !isRemoved(group));
  const [status, setStatus] = useState<HistoryStatus>("ALL");
  const filtered = groups.filter(item => status === "ALL" || item.final.status === status);
  const problems = filtered.filter(item => ["UNKNOWN", "FAILED"].includes(item.final.status));
  const normal = filtered.filter(item => !["UNKNOWN", "FAILED"].includes(item.final.status));
  const renderRow = (group: DeliveryGroup) => {
    const hidden = isRemoved(group);
    const { campaign, original, final } = group;
    return <article className={styles.row} key={`${campaign.id}-${original.id}`} data-status={final.status}>
      <div className={styles.rowHeading}><div><strong>{recipientLabel(final)}</strong><span>{final.maskedPhone} · {campaign.title}</span></div><strong>{labelOf(deliveryLabels, final.status)}</strong></div>
      {original.id !== final.id && <p className={styles.chain}>알림톡 {labelOf(deliveryLabels, original.status)} → 대체 문자 {labelOf(deliveryLabels, final.status)}</p>}
      <p>{final.failureReason ?? (final.status === "UNKNOWN" ? "응답이 없어 결과를 확인하지 못했어요." : final.content)}</p>
      {final.providerReferenceKey && <small>조회 키 <code>{final.providerReferenceKey}</code></small>}
      {final.providerResendAllowed && <small>문자 대체가 허용된 알림톡 요청입니다. 실제 전달 채널은 확인할 수 없습니다.</small>}
      {final.status === "UNKNOWN" && <><p>이미 발송됐을 수 있어 재시도할 수 없습니다. 뿌리오 사용내역에서 확인해 주세요.</p><button className="ghost-button" disabled={isPending} onClick={() => setReconciling(group)} type="button">뿌리오에서 확인 후 기록</button></>}
      {final.status === "FAILED" && props.canOpenStudents && final.studentId && final.guardianRelationId && <Link className={styles.guardianLink} to={`/students?student=${encodeURIComponent(final.studentId)}&guardian=${encodeURIComponent(final.guardianRelationId)}`}>보호자 정보 보기</Link>}
      {final.status === "FAILED" && <div className={styles.actions}>
        {!hidden && final.retryable && !final.fallbackDeliveryId && <button className="ghost-button" disabled={isPending} onClick={() => void retryDelivery(group)} type="button">다시 보내기</button>}
        <button className="ghost-button" disabled={isPending || detailLoading || isLoading} data-delivery-action={final.id} onClick={() => toggleRemoved(group, !hidden)} type="button">
          {hidden ? <><Undo2 aria-hidden size={16} />복원</> : <><Trash2 aria-hidden size={16} />목록에서 삭제</>}
        </button>
      </div>}
    </article>;
  };
  return <section className={styles.history}>
    {feedback.notice}
    <span className="sr-only" role="status">{announcement}</span>
    <div className={styles.toolbar}><h3 ref={heading} tabIndex={-1}>발송 기록</h3><IconButton label="발송 상태 새로고침" disabled={isLoading || detailLoading} onClick={() => { onRetry(); props.onRefreshSummary(); }} type="button"><RefreshCw aria-hidden="true" size={18} /></IconButton></div>
    <div className={styles.filters}><label>발송 선택<select value={selectedId ?? ""} onChange={event => { feedback.clear(); onSelect(event.target.value || null); }}><option value="">전체 발송 기록</option>{hydrated.map(item => <option key={item.id} value={item.id}>{item.title} · {targetSummary(item.targetType)} · {new Date(item.createdAt).toLocaleDateString("ko-KR")}{item.status === "SCHEDULED" || item.status === "CANCELED" ? ` · ${labelOf(campaignStatusLabels, item.status)}` : ""}</option>)}</select></label><label><span>기록 학생 <small>불러온 기록 중</small></span><StudentSearchSelect ariaLabel="기록 학생 불러온 기록 중" students={props.students} value={studentId} clearLabel="전체 학생" onChange={setStudentId} /></label></div>
    {!selectedId && <ScheduledCampaigns campaigns={hydrated} hasOlder={hasOlderCampaigns} isPending={isPending} onCancel={campaign => void cancelSchedule(campaign)} onSelect={onSelect} />}
    {selectedId && visible[0] && <div className={styles.selected}><p className={styles.help} role="status">대상: {targetSummary(visible[0].targetType)}{visible[0].status === "CANCELED" && <> · <strong>{labelOf(campaignStatusLabels, "CANCELED")}</strong>{visible[0].canceledAt && ` (${formatKoreaDateTime(visible[0].canceledAt)})`}</>}</p>{isCancelableCampaign(visible[0]) && <button className="ghost-button" disabled={isPending} onClick={() => void cancelSchedule(visible[0])} type="button">예약 취소</button>}</div>}
    {visible.filter(item => item.unusualRecipientCount).map(item => <p key={item.id} role="status">{item.title}: 수신자 {item.recipientCount}명으로 평소보다 많거나 100명 이상인 발송입니다.{Boolean(item.recipientCountSampleSize) && item.recipientCountAverage != null && <> 이전 30일 단체 발송 {item.recipientCountSampleSize}건 평균 {item.recipientCountAverage.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}명 기준입니다.</>}</p>)}
    {props.unreadableCampaigns > 0 && <p role="status">발송 기록 {props.unreadableCampaigns}건은 내용을 확인하지 못해 표시하지 않았어요. 계속 보이면 관리자에게 알려 주세요.</p>}
    {detailLoading && <LoadingSkeleton label="문자 기록을 불러오는 중" rows={3} variant="table" />}
    <div className={styles.counts} role="group" aria-label="현재 표시된 발송 결과">
      {statusFilters.map(([value, label]) =>
        <FilterChip key={value} pressed={status === value} onClick={() => setStatus(value)}
          count={value === "ALL" ? groups.length : groups.filter(item => item.final.status === value).length}>{label}</FilterChip>)}
    </div>
    <p className={styles.help}>현재 조회된 수신자 결과입니다. 접수됨은 발송 업체의 접수 상태이며 실제 도착을 보장하지 않습니다.</p>
    {matches.length === 0 && !detailLoading && <div className="empty-state">{selectedId && detail?.status === "SCHEDULED" ? "예약된 발송입니다. 발송이 시작되면 수신자 결과가 표시됩니다." : selectedId && visible[0]?.status === "CANCELED" ? "예약을 취소한 발송입니다. 문자를 보내지 않았습니다." : studentId ? `불러온 기록 중 이 학생의 발송 결과가 없습니다.${!selectedId && hasOlderCampaigns ? " 이전 기록 더 보기로 더 찾아볼 수 있어요." : ""}` : "발송 기록이 없습니다."}</div>}
    {status !== "ALL" && matches.length > 0 && !filtered.length && !detailLoading && <p>선택한 상태의 발송 기록이 없습니다.</p>}
    {problems.length > 0 ? <section aria-label="문제 건"><h4>먼저 확인해 주세요</h4>{problems.map(renderRow)}</section> : status === "ALL" && groups.length > 0 && <div className={styles.clear}>{deleted.length ? "표시 중인 기록에 문제가 없습니다." : groups.every(item => item.final.status === "SENT") ? "모두 접수됨" : "확인할 문제는 없습니다. 접수 중인 건은 새로고침해 주세요."}</div>}
    {status === "SENT" ? normal.map(renderRow) : normal.length > 0 && <details className={styles.normal}><summary data-disclosure>접수·대기 내역 {normal.length}건</summary>{normal.map(renderRow)}</details>}
    {(status === "ALL" || status === "FAILED") && deleted.length > 0 && <details className={styles.normal}><summary data-disclosure>목록에서 삭제한 실패 기록 {deleted.length}건</summary>{deleted.map(renderRow)}</details>}
    {!selectedId && hasOlderCampaigns && <div className={styles.older}><span>최근 {campaigns.length.toLocaleString("ko-KR")}건을 불러왔어요{props.totalCampaigns > campaigns.length ? ` · 전체 ${props.totalCampaigns.toLocaleString("ko-KR")}건` : ""}</span><button className="ghost-button" disabled={olderCampaignsLoading} onClick={() => void feedback.run(props.onLoadOlderCampaigns)} type="button">{olderCampaignsLoading ? "불러오는 중…" : "이전 기록 더 보기"}</button></div>}
    {reconciling && <ReconciliationSheet group={reconciling} isPending={isPending} onClose={() => setReconciling(null)} onReconcile={onReconcile} />}
  </section>;
}
function ReconciliationSheet({ group, isPending, onClose, onReconcile }: { group: DeliveryGroup; isPending: boolean; onClose: () => void; onReconcile: MessagesPageProps["onReconcile"] }) {
  const [result, setResult] = useState<"ACCEPTED" | "FAILED" | "">("");
  const [note, setNote] = useState(""); const [providerMessageKey, setProviderMessageKey] = useState("");
  const feedback = useActionFeedback();
  const { final } = group;
  const time = initialDeliveryTime(group);
  return <DraftModal draft={{ result, note, providerMessageKey }} placement="drawer" title="발송 결과 확인" onClose={onClose} dismissible={!isPending}>
    <div className={styles.sheet}>{feedback.notice}<p>뿌리오 사용내역에서 조회 키와 수신자를 대조한 결과를 기록합니다.</p>
      <dl className={styles.details}>
        <dt>받는 사람</dt><dd>{recipientLabel(final)}</dd>
        <dt>전화번호</dt><dd>{final.maskedPhone}</dd>
        <dt>제목</dt><dd>{group.campaign.title}</dd>
        <dt>{time.label}</dt><dd>{time.value}</dd>
        <dt>조회 키</dt><dd>{final.providerReferenceKey ? <code>{final.providerReferenceKey}</code> : "없음 · 발송 시각과 수신자를 확인해 주세요."}</dd>
      </dl>
      <fieldset disabled={isPending}><legend>뿌리오에서 확인한 결과</legend><label><input type="radio" name="reconciliation" checked={result === "ACCEPTED"} onChange={() => setResult("ACCEPTED")} />보내졌어요</label><label><input type="radio" name="reconciliation" checked={result === "FAILED"} onChange={() => setResult("FAILED")} />안 보내졌어요</label></fieldset>
      <label>발송 업체 메시지 키 (선택)<input maxLength={100} value={providerMessageKey} onChange={event => setProviderMessageKey(event.target.value)} /></label>
      <label>확인 메모<textarea required maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label><small>조회 시각과 확인 근거를 적어 주세요. 전화번호나 문자 원문은 적지 않습니다.</small><p>안 보내졌어요로 기록해도 자동으로 다시 보내지 않습니다.</p>
      <button className="primary-button" disabled={isPending || !result || !note.trim()} type="button" onClick={() => void feedback.run(async () => { if (!result) return; await onReconcile({ campaignId: group.campaign.id, deliveryId: group.final.id, result, note, providerMessageKey }); onClose(); })}>기록하기</button>
    </div>
  </DraftModal>;
}
