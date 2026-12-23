import { useEffect, useRef, useState } from "react";
import type { ClassMessageCommands, ClassMessageInput, ClassMessageRecipient } from "../../entities/messages/teacher-class-message-models";
import type { MessageCampaign, MessageDelivery } from "../../entities/messages/message-models";
import { isApiError } from "../../shared/api/api-error";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { studentGuardianLabel } from "../../entities/guardian/guardian-display";

const explain = (cause: unknown) => isApiError(cause) && cause.status === 403 ? "담당 수업의 문자 권한을 확인할 수 없습니다. 데스크에 확인해 주세요."
  : isApiError(cause) && cause.status === 404 ? "문자 요청이나 담당 수업, 받는 보호자를 확인할 수 없습니다. 삭제나 미발송으로 판단하지 말고 다시 조회하거나 데스크에 확인해 주세요."
    : isApiError(cause) && cause.status === 409 ? "수업·요청 키·재시도 상태가 변경됐습니다. 현재 결과를 다시 조회해 주세요."
      : "문자 결과를 확인하지 못했습니다. 발송됐을 수 있으므로 같은 요청의 상태를 다시 조회해 주세요.";
export const canRetryClassDelivery = (row: MessageDelivery) => row.status === "FAILED" && row.retryable && row.attemptCount < 3;

export function useClassMessages(sessionId: string, scope: string, commands: ClassMessageCommands) {
  // Only the request key survives reloads. Contents, recipients and delivery results stay on the server.
  const storageKey = `campus-os.teacher-message-request:v1:${scope}:${sessionId}`;
  const [recipients, setRecipients] = useState<ClassMessageRecipient[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [campaign, setCampaign] = useState<MessageCampaign | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recipientError, setRecipientError] = useState("");
  const frozen = useRef<ClassMessageInput | null>(null);
  const busy = useRef(false); const alive = useRef(true);
  const feedback = useCommandFeedback(); const confirm = useConfirmation();
  const current = useRef(commands); current.current = commands;
  const accept = (result: MessageCampaign) => {
    if (!alive.current) return;
    setCampaign(result); setKey(result.idempotencyKey); setContent(""); setSelected([]); setError(""); frozen.current = null;
  };
  const run = async (task: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true; setPending(true); setError("");
    try { await task(); }
    catch (cause) { feedback?.handled(cause); if (alive.current) setError(explain(cause)); }
    finally { busy.current = false; if (alive.current) setPending(false); }
  };
  const loadRecipients = async () => {
    setLoading(true); setRecipientError("");
    try {
      const rows = await current.current.loadRecipients(sessionId);
      if (alive.current) { setRecipients(rows); setSelected(ids => ids.filter(id => rows.some(row => row.guardianRelationId === id && row.receivable))); }
    } catch (cause) { feedback?.handled(cause); if (alive.current) { setRecipients([]); setRecipientError("받는 보호자를 불러오지 못했습니다. 담당 권한을 확인하거나 다시 불러와 주세요."); } }
    finally { if (alive.current) setLoading(false); }
  };
  const recover = (requestKey: string) => run(async () => accept(await current.current.recover({ sessionId, key: requestKey })));
  useEffect(() => {
    alive.current = true;
    void loadRecipients();
    try { const previous = localStorage.getItem(storageKey); if (previous) { setKey(previous); void recover(previous); } }
    catch { setError("요청 키를 보관할 수 없어 문자 발송을 사용할 수 없습니다. 브라우저 저장 공간을 확인해 주세요."); }
    const changed = (event: StorageEvent) => {
      if (event.key === storageKey && event.newValue) { setKey(event.newValue); setCampaign(null); frozen.current = null; void recover(event.newValue); }
    };
    window.addEventListener("storage", changed);
    return () => { alive.current = false; window.removeEventListener("storage", changed); };
  }, [storageKey]);
  const refresh = () => run(async () => {
    const stored = localStorage.getItem(storageKey) ?? key;
    if (!stored) return;
    // Key lookup also handles another tab's newer explicitly created campaign.
    accept(campaign?.idempotencyKey === stored ? await current.current.load({ sessionId, campaignId: campaign.id }) : await current.current.recover({ sessionId, key: stored }));
  });
  const send = (labels: string[]) => run(async () => {
    if (key) return;
    const chosen = recipients.filter(row => row.receivable && selected.includes(row.guardianRelationId));
    if (!content.trim() || content.length > 2000 || chosen.length === 0 || chosen.length > 100) return;
    if (!await confirm({ title: "보호자 문자를 발송할까요?", description: `${labels.join(", ")}\n\n${content}\n\n동일 번호는 한 번 발송합니다. 출결 저장과 별도입니다.`, confirmLabel: "문자 발송", destructive: false }) || !alive.current) return;
    // Serialize key claims across tabs; a second tab recovers the first request instead of sending again.
    if (!navigator.locks) { setError("중복 방지 기능을 사용할 수 없습니다. 최신 브라우저에서 다시 열어 주세요."); return; }
    const claim = await navigator.locks.request(storageKey, () => {
      const existing = localStorage.getItem(storageKey);
      if (existing) return { key: existing, fresh: false };
      const next = crypto.randomUUID(); localStorage.setItem(storageKey, next); return { key: next, fresh: true };
    });
    setKey(claim.key);
    if (!claim.fresh) { accept(await current.current.recover({ sessionId, key: claim.key })); return; }
    frozen.current = { sessionId, idempotencyKey: claim.key, content, recipients: chosen.map(({ studentId, guardianRelationId }) => ({ studentId, guardianRelationId })) };
    accept(await current.current.send(frozen.current));
  });
  const resubmit = () => run(async () => {
    const input = frozen.current;
    if (!input || campaign) return;
    if (!await confirm({ title: "같은 요청으로 다시 접수할까요?", description: "첫 요청과 동일한 대상·내용·요청 키를 사용합니다. 서버에 이미 접수됐다면 기존 결과를 돌려줍니다.", confirmLabel: "같은 요청 접수", destructive: false }) || !alive.current) return;
    accept(await current.current.send(input));
  });
  const retry = (deliveryId: string) => run(async () => {
    if (!campaign) return;
    const latest = await current.current.load({ sessionId, campaignId: campaign.id }); accept(latest);
    const row = latest.recipients.find(item => item.id === deliveryId);
    if (!row || !canRetryClassDelivery(row)) { setError("현재 재시도할 수 없는 상태입니다. 최신 결과를 확인해 주세요."); return; }
    if (!await confirm({ title: "실패한 문자만 재시도할까요?", description: `${studentGuardianLabel(row.studentName, { name: row.guardianName, relationship: row.guardianRelationship })} · ${row.maskedPhone}\n${row.content}\n\n현재 ${row.attemptCount}회 시도했습니다. 받는 보호자와 발송 권한을 다시 확인합니다.`, confirmLabel: "실패 문자 재시도", destructive: false }) || !alive.current) return;
    const updated = await current.current.retry({ sessionId, campaignId: latest.id, deliveryId });
    if (alive.current) setCampaign({ ...latest, recipients: latest.recipients.map(item => item.id === updated.id ? updated : item) });
  });
  const newMessage = () => run(async () => {
    if (!campaign) return;
    const latest = await current.current.load({ sessionId, campaignId: campaign.id }); accept(latest);
    if (latest.recipients.some(row => row.status !== "SENT")) { setError("모든 수신 결과가 발송 완료인 경우에만 새 문자를 작성할 수 있습니다. 실패는 해당 결과에서 재시도해 주세요."); return; }
    if (!await confirm({ title: "새 문자를 작성할까요?", description: "이미 발송한 문자와 별개의 새 요청입니다. 같은 내용을 다시 보내지 않도록 확인해 주세요.", confirmLabel: "새 문자 작성", destructive: false }) || !alive.current) return;
    await navigator.locks.request(storageKey, () => {
      if (localStorage.getItem(storageKey) !== latest.idempotencyKey) throw new Error("다른 탭에서 요청이 변경됐습니다.");
      localStorage.removeItem(storageKey);
    });
    setKey(null); setCampaign(null); setContent(""); setSelected([]); void loadRecipients();
  });
  return { recipients, selected, setSelected, content, setContent, campaign, key, pending, loading, error, recipientError,
    loadRecipients, refresh, send, retry, resubmit, newMessage, canResubmit: !!frozen.current && !campaign,
    dirty: !key && (content.length > 0 || selected.length > 0) };
}
