import { useEffect, useRef, useState } from "react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { SmsConsentStatus } from "../../entities/guardian/sms-consent";
import { guardianRealName } from "../../entities/guardian/guardian-display";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import styles from "./GuardianContactList.module.css";

type Guardian = StudentDetail["guardians"][number];
export type GuardianConsentControl = {
  /** ADMIN·STAFF only. The server checks the same role; other roles read the state. */
  canChange: boolean;
  isPending: boolean;
  onChange: (input: { studentId: string; guardianRelationId: string; status: SmsConsentStatus }) => Promise<SmsConsentStatus | null>;
};
type Props = { studentId: string; guardians: Guardian[]; consent?: GuardianConsentControl; focusRelationId?: string | null };

const consentText: Record<SmsConsentStatus, string> = {
  OPTED_OUT: "문자를 보내지 않습니다.",
  OPTED_IN: "수신에 동의했습니다.",
  UNKNOWN: "동의 여부를 확인하기 전입니다. 운영 안내 문자는 받습니다.",
};

/** Guardian contacts with each relation's text message opt-out. A change saves at once and can be undone right after. */
export function GuardianContactList({ studentId, guardians, consent, focusRelationId }: Props) {
  const [optimistic, setOptimistic] = useState<Record<string, SmsConsentStatus>>({});
  const [undo, setUndo] = useState<{ relationId: string; label: string; previous: SmsConsentStatus; optedOut: boolean } | null>(null);
  const [failedRelation, setFailedRelation] = useState<string | null>(null);
  const feedback = useActionFeedback();
  const focusTarget = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!focusRelationId || !focusTarget.current) return;
    focusTarget.current.scrollIntoView({ block: "center" });
    focusTarget.current.focus({ preventScroll: true });
  }, [focusRelationId, guardians.length]);

  const save = async (guardian: Guardian, next: SmsConsentStatus, previous: SmsConsentStatus, recordUndo: boolean) => {
    if (!consent) return;
    setFailedRelation(guardian.relationId); setUndo(null);
    setOptimistic((current) => ({ ...current, [guardian.relationId]: next }));
    const saved = await feedback.run(() => consent.onChange({ studentId, guardianRelationId: guardian.relationId, status: next }));
    setOptimistic(({ [guardian.relationId]: _done, ...rest }) => rest);
    if (saved) { setFailedRelation(null); if (recordUndo) setUndo({ relationId: guardian.relationId, label: guardian.displayName, previous, optedOut: next === "OPTED_OUT" }); }
  };

  if (guardians.length === 0) return <p>등록된 보호자가 없습니다.</p>;
  return <ul className={styles.list}>{guardians.map((guardian) => {
    const status = optimistic[guardian.relationId] ?? guardian.smsConsentStatus;
    const optedOut = status === "OPTED_OUT";
    const switchLabel = `${guardian.displayName} 문자 수신 거부`;
    const focused = guardian.relationId === focusRelationId;
    return <li key={guardian.guardianId} ref={focused ? focusTarget : undefined} tabIndex={focused ? -1 : undefined} data-focused={focused || undefined} aria-label={focused ? `${guardian.displayName} 보호자 정보` : undefined}>
      <div className={styles.identity}><strong>{guardian.displayName}</strong><span>{[guardianRealName(guardian.name) && guardian.relationshipLabel, guardian.primary && "대표"].filter(Boolean).join(" · ")}</span></div>
      <span>{guardian.phone || "연락처 미등록"}</span>
      {guardian.contactMemo && <p>{guardian.contactMemo}</p>}
      {status !== null && consent && <div className={styles.consent}>
        {consent.canChange
          ? <button aria-checked={optedOut} aria-label={switchLabel} className={styles.switch} disabled={consent.isPending} onClick={() => void save(guardian, optedOut ? "OPTED_IN" : "OPTED_OUT", status, true)} role="switch" type="button"><span className={styles.track} aria-hidden="true"><span /></span><span aria-hidden="true">문자 수신 거부</span></button>
          : <span className={styles.readOnly}>문자 수신 거부 <strong>{optedOut ? "켜짐" : "꺼짐"}</strong></span>}
        <small>{consentText[status]}</small>
      </div>}
      {failedRelation === guardian.relationId && feedback.notice}
      {undo?.relationId === guardian.relationId && <p className={styles.saved} role="status">{undo.label} 문자 수신 거부를 {undo.optedOut ? "켰습니다" : "껐습니다"}.<button className={styles.undo} disabled={consent?.isPending} onClick={() => void save(guardian, undo.previous, status ?? "UNKNOWN", false)} type="button">되돌리기</button></p>}
    </li>;
  })}</ul>;
}
