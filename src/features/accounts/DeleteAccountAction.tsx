import { useRef, useState } from "react";
import type { AccountDeletionTarget } from "../../entities/account/api/account-deletion-repository";
import { isApiError } from "../../shared/api/api-error";
import { Modal } from "../../shared/ui/Modal";
import styles from "./DeleteAccountAction.module.css";

type Props = { accountId: string; version: number; name: string; loginId: string; isStudent?: boolean;
  isSelf?: boolean; disabled: boolean; onDelete: (target: AccountDeletionTarget) => Promise<void>; onDeleted: () => void };
const deletionError = (error: unknown) => {
  if (isApiError(error)) {
    if (error.status === 409) return "계정 상태가 변경되었거나 본인 계정입니다. 창을 닫고 최신 목록을 확인해 주세요.";
    if (error.status === 404) return "이미 삭제되었거나 접근할 수 없는 계정입니다. 창을 닫고 목록을 다시 확인해 주세요.";
    if (error.kind === "forbidden") return "계정을 삭제할 권한이 없습니다.";
    if (error.kind === "unauthorized") return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  }
  return "삭제 결과를 확인하지 못했습니다. 목록을 다시 확인한 뒤 시도해 주세요.";
};
export function DeleteAccountAction({ accountId, version, name, loginId, isStudent, isSelf, disabled, onDelete, onDeleted }: Props) {
  const [confirmation, setConfirmation] = useState<AccountDeletionTarget | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const remove = async () => {
    if (!confirmation || busy.current) return;
    busy.current = true; setPending(true); setError("");
    try { await onDelete(confirmation); setConfirmation(null); onDeleted(); }
    catch (cause) { setError(deletionError(cause)); }
    finally { busy.current = false; setPending(false); }
  };
  return <section className={styles.section}>
    {isSelf ? <p>본인 관리자 계정은 삭제할 수 없습니다.</p> : <button className={`danger-button ${styles.deleteLink}`} disabled={disabled} onClick={() => { setError(""); setConfirmation({ accountId, version }); }} type="button">계정 삭제</button>}
    {confirmation && <Modal dismissible={!pending} onClose={() => setConfirmation(null)} title="계정을 삭제할까요?">
      <div className={styles.confirmation}>
        <p className={styles.identity}><strong>{name}</strong><span>{loginId}</span></p>
        <p>이 계정으로 로그인할 수 없으며, 현재 로그인도 모두 만료됩니다.</p>
        <p>{isStudent ? "학생 정보와 수강·학습 기록은 남습니다. 필요하면 학생 상세에서 새 로그인 계정을 발급할 수 있습니다." : "기존 수업 배정과 작성 기록은 남습니다. 삭제한 계정은 다시 활성화할 수 없습니다."}</p>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}><button className="ghost-button" disabled={pending} onClick={() => setConfirmation(null)} type="button">취소</button><button className={styles.deleteButton} disabled={pending} onClick={() => void remove()} type="button">{pending ? "삭제 중…" : "계정 삭제"}</button></div>
      </div>
    </Modal>}
  </section>;
}
