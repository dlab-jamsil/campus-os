import { useEffect, useState } from "react";
import type { MessageBindingEvent, MessageTemplate, TemplateBindingInput } from "../../entities/messages/message-models";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { labelOf, providerStatusLabels } from "./message-labels";
import styles from "./MessageTemplates.module.css";

type Props = { template: MessageTemplate; canManage: boolean; isPending: boolean; onBind: (input: TemplateBindingInput) => Promise<unknown>; onLoadEvents: (id: string) => Promise<MessageBindingEvent[]> };
export function TemplateBinding({ template, canManage, isPending, onBind, onLoadEvents }: Props) {
  const binding = template.providerBinding;
  const status = binding?.status ?? "UNLINKED";
  const [code, setCode] = useState(binding?.providerTemplateId ?? ""); const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false); const [revisionConfirmed, setRevisionConfirmed] = useState(false);
  const [events, setEvents] = useState<MessageBindingEvent[]>([]); const [loading, setLoading] = useState(true); const [loadError, setLoadError] = useState(false); const [reload, setReload] = useState(0);
  const feedback = useActionFeedback();
  useEffect(() => { let active = true; setLoading(true); setLoadError(false); onLoadEvents(template.id).then(result => { if (active) setEvents(result); }).catch(() => { if (active) setLoadError(true); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [onLoadEvents, template.id, reload]);
  const act = (input: Omit<TemplateBindingInput, "id" | "version"> & { status?: "APPROVED" | "REJECTED" | "SUSPENDED"; providerTemplateId?: string; reason?: string }) => void feedback.run(() => onBind({ ...input, id: template.id, version: binding?.version ?? 0 } as TemplateBindingInput));
  return <section className={styles.binding}><h4>뿌리오 심사 연결</h4>{feedback.notice}
    <p className={styles.help}>뿌리오에서 직접 신청하고 확인한 결과를 여기에 기록합니다. 이 화면에서 심사를 자동으로 신청하거나 조회하지 않습니다.</p>
    {binding?.providerTemplateId && <p>승인 코드 <code>{binding.providerTemplateId}</code></p>}{binding?.statusReason && <p className={styles.notice}>{binding.statusReason}</p>}
    {!canManage && <p>심사 기록과 승인 코드 연결은 관리자만 변경할 수 있습니다.</p>}
    {canManage && <fieldset disabled={isPending} className={styles.bindingControls}>
      {status === "UNLINKED" && <><label className={styles.check}><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />뿌리오에서 이 원문으로 심사를 신청했습니다.</label><button className="ghost-button" type="button" disabled={!confirmed || (template.defaultChannelPolicy !== "ALIMTALK_ONLY" && !template.fallbackContent)} onClick={() => act({ action: "review-request" })}>심사 요청 기록</button></>}
      {(status === "PENDING" || status === "SUSPENDED") && <><label>승인 코드<input maxLength={100} value={code} onChange={event => setCode(event.target.value.trim())} /></label><label className={styles.check}><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />뿌리오 승인 원문이 현재 원문과 같습니다.</label><button className="ghost-button" type="button" disabled={!confirmed || !/^[A-Za-z0-9_.:-]{1,100}$/.test(code)} onClick={() => act({ action: "status", status: "APPROVED", providerTemplateId: code })}>승인 코드 연결</button></>}
      {(status === "PENDING" || status === "APPROVED") && <><label>{status === "PENDING" ? "반려 사유" : "사용 중지 사유"}<textarea maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label><button className="ghost-button" type="button" disabled={!reason.trim()} onClick={() => act({ action: "status", status: status === "PENDING" ? "REJECTED" : "SUSPENDED", reason })}>{status === "PENDING" ? "반려 기록하기" : "사용 중지 기록"}</button></>}
      {["APPROVED", "REJECTED", "SUSPENDED"].includes(status) && <><label className={styles.check}><input type="checkbox" checked={revisionConfirmed} onChange={event => setRevisionConfirmed(event.target.checked)} />수정본을 만들면 다시 승인받기 전까지 알림톡 발송이 멈춥니다.</label><button className="ghost-button" type="button" disabled={!revisionConfirmed} onClick={() => act({ action: "revisions" })}>수정본 만들기</button></>}
    </fieldset>}
    <details><summary data-disclosure="">심사 이력</summary>{loading ? <p role="status">이력을 불러오는 중…</p> : loadError ? <div role="alert">심사 이력을 불러오지 못했습니다. <button className="ghost-button" type="button" onClick={() => setReload(value => value + 1)}>다시 불러오기</button></div> : events.length === 0 ? <p>기록된 심사 이력이 없습니다.</p> : <ol className={styles.events}>{events.map(event => <li key={event.id}><strong>{event.revision}차 · {labelOf(providerStatusLabels, event.status)}</strong><small>{new Date(event.createdAt).toLocaleString("ko-KR")}</small>{event.providerTemplateId && <code>{event.providerTemplateId}</code>}{event.reason && <p>{event.reason}</p>}<details><summary>당시 원문 보기</summary><p className={styles.body}>{event.content}</p><p className={styles.body}>대체 문자: {event.fallbackContent}</p></details></li>)}</ol>}</details>
  </section>;
}
