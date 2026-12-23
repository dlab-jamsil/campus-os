import { discardPrompts } from "../../shared/ui/discardPrompts";
import { ReissuePasswordAction } from "./ReissuePasswordAction";
import { DeleteAccountAction } from "./DeleteAccountAction";
import { useState, type FormEvent } from "react";
import type { ManagedAccount, ManagedAccountTarget } from "../../entities/account/api/managed-account-repository";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { Modal } from "../../shared/ui/Modal";
import { LOGIN_ID_PATTERN, managedAccountError } from "./managed-account-errors";
import styles from "./ManagedAccountForm.module.css";

export function ManagedAccountModal({ account, isSelf, isPending, onClose, onUpdate, onReissue, onOwnLoginIdChanged, onInstructors, onDelete }: {
  account: ManagedAccount; isSelf: boolean; isPending: boolean; onClose: () => void;
  onUpdate: (input: ManagedAccountTarget & { loginId: string }) => Promise<ManagedAccount>;
  onDelete: (input: ManagedAccountTarget) => Promise<void>;
  onReissue: (input: ManagedAccountTarget) => Promise<ManagedAccount>;
  onOwnLoginIdChanged: () => void; onInstructors: () => void;
}) {
  const [loginId, setLoginId] = useState(account.loginId);
  // Keep the version the user opened; a background refresh must not silently overwrite it.
  const [version] = useState(account.version);
  const [error, setError] = useState("");
  const next = loginId.trim().toLowerCase();
  const loginIdChanged = next !== account.loginId;
  const { rememberField, confirmDiscard } = useUnsavedChanges(loginIdChanged);
  const requestClose = () => confirmDiscard(onClose);
  const canReissue = !isSelf && account.status !== "inactive";
  const save = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    if (!LOGIN_ID_PATTERN.test(next)) { setError("아이디는 영문·숫자로 시작하는 3~100자여야 합니다. 점, 밑줄, 하이픈을 사용할 수 있습니다."); return; }
    try {
      await onUpdate({ accountId: account.id, loginId: next, version }); onClose();
      if (isSelf && next !== account.loginId) onOwnLoginIdChanged();
    } catch (cause) { setError(managedAccountError(cause)); }
  };
  const reset = async () => {
    setError("");
    try { await onReissue({ accountId: account.id, version }); onClose(); }
    catch (cause) { setError(managedAccountError(cause)); }
  };
  return <Modal dismissible={!isPending} eyebrow={`${account.roleLabel} 계정`} title={account.displayName} onFocusCapture={rememberField} onClose={requestClose}>
    <form className={styles.form} onSubmit={save}>
      <label><span>로그인 아이디</span><input autoCapitalize="none" autoComplete="off" disabled={isPending} maxLength={100} onChange={(event) => setLoginId(event.target.value)} required value={loginId} /></label>
      <p>아이디를 변경하면 이 계정의 모든 로그인이 만료됩니다.{isSelf && " 저장 후 변경한 아이디로 다시 로그인해 주세요."}</p>
      <section className={styles.reset}>
        <strong>임시 비밀번호 재발급</strong>
        <p>{isSelf ? "본인 비밀번호는 프로필 메뉴의 ‘비밀번호 변경’에서 바꿀 수 있습니다." : account.status === "inactive" ? "강사 관리에서 계정을 활성화한 뒤 재발급할 수 있습니다." : "기존 비밀번호와 로그인이 즉시 만료됩니다. 잠긴 계정은 다시 활성화됩니다."}</p>
        <ReissuePasswordAction
          name={account.displayName}
          savedLoginId={account.loginId}
          draftLoginId={next}
          isPending={isPending}
          canReissue={canReissue}
          onReissue={reset}
        />
      </section>
      {account.role === "teacher" && <button className="ghost-button" disabled={isPending} onClick={() => confirmDiscard(onInstructors, discardPrompts.move)} type="button">권한·활성 상태는 강사 관리에서 변경</button>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={requestClose} type="button">취소</button><button className="primary-button" disabled={isPending || !next || !loginIdChanged} type="submit">{isPending ? "처리 중" : "아이디 저장"}</button></div>
    </form>
    <DeleteAccountAction accountId={account.id} version={version} name={account.displayName} loginId={account.loginId} isSelf={isSelf} disabled={isPending} onDelete={onDelete} onDeleted={onClose} />
  </Modal>;
}
