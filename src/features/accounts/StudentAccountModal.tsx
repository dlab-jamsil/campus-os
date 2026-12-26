import { StudentLink } from "../../entities/StudyLinks";
import { ReissuePasswordAction } from "./ReissuePasswordAction";
import { DeleteAccountAction } from "./DeleteAccountAction";
import type { AccountDeletionTarget } from "../../entities/account/api/account-deletion-repository";
import { useEffect, useState } from "react";
import type { StudentAccount, StudentAccountStatus } from "../../entities/account/api/student-account-mapper";
import type { ReissueStudentTemporaryPasswordInput, UpdateStudentAccountInput } from "../../entities/account/api/student-account-repository";
import { isApiError } from "../../shared/api/api-error";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { Modal } from "../../shared/ui/Modal";
import styles from "./StudentAccountModal.module.css";

const mutationErrorMessage = (error: unknown) => {
  if (!isApiError(error)) return error instanceof Error ? error.message : "요청을 처리하지 못했습니다.";
  if (error.status === 409) return "다른 변경과 충돌했습니다. 목록을 다시 확인한 뒤 시도해 주세요.";
  if (error.kind === "validation") return "로그인 아이디와 계정 상태를 확인해 주세요.";
  if (error.kind === "forbidden") return "학생 계정을 관리할 권한이 없습니다.";
  if (error.kind === "unauthorized") return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  return "서버에서 계정 변경을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
};

export function StudentAccountModal({ account, isPending, onClose, onReissueTemporaryPassword, onSave, onDelete }: {
  account: StudentAccount;
  isPending: boolean;
  onClose: () => void;
  onReissueTemporaryPassword: (input: ReissueStudentTemporaryPasswordInput) => Promise<unknown>;
  onDelete: (input: AccountDeletionTarget) => Promise<void>;
  onSave: (input: UpdateStudentAccountInput) => Promise<StudentAccount>;
}) {
  const [loginId, setLoginId] = useState(account.loginId);
  const [status, setStatus] = useState<StudentAccountStatus>(account.status);
  const [version, setVersion] = useState(account.version);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoginId(account.loginId);
    setStatus(account.status);
    setVersion(account.version);
  }, [account]);

  const next = loginId.trim();
  const statusChanged = status !== account.status;
  const { rememberField, confirmDiscard } = useUnsavedChanges(next !== account.loginId || statusChanged);
  const requestClose = () => confirmDiscard(onClose);
  const save = async () => {
    setError("");
    try {
      const saved = await onSave({ accountId: account.id, loginId: next, status, version });
      setVersion(saved.version);
      onClose();
    } catch (cause) {
      setError(mutationErrorMessage(cause));
    }
  };

  const resetPassword = async () => {
    setError("");
    try {
      await onReissueTemporaryPassword({ accountId: account.id, loginId: account.loginId, version });
    } catch (cause) {
      setError(mutationErrorMessage(cause));
    }
  };


  return (
    <Modal className={styles.modal} dismissible={!isPending} eyebrow="학생 계정 관리" onFocusCapture={rememberField} onClose={requestClose} title={<StudentLink id={account.studentId} name={account.studentName} />}>
      <div className={styles.summary}>
        <div><span>학년</span><strong>{account.grade ?? "학년 미등록"}</strong></div>
        <div><span>담당 강사</span><strong>{account.instructorName ?? "미배정"}</strong></div>
      </div>
      <div className={styles.formGrid}>
        <label><span>로그인 아이디</span><input autoComplete="off" disabled={isPending} maxLength={100} onChange={(event) => setLoginId(event.target.value)} value={loginId} /></label>
        <label><span>계정 상태</span><select disabled={isPending || account.status === "issuance-pending"} onChange={(event) => setStatus(event.target.value as StudentAccountStatus)} value={status}><option value="active">사용 중</option><option value="locked">잠김</option>{account.status === "issuance-pending" && <option value="issuance-pending">발급 전</option>}</select></label>
      </div>
      {account.status === "issuance-pending"
        ? <p className={styles.pendingNotice}>학생 상세의 ‘계정 발급’ 또는 계정 목록의 ‘미발급 계정 발급’에서 활성화할 수 있습니다.</p>
        : <section className={styles.passwordReset}>
          <span>재발급하면 기존 비밀번호를 쓸 수 없고 모든 기기에서 로그아웃됩니다.</span>
          <ReissuePasswordAction
            studentStatus={account.status}
            name={account.studentName}
            savedLoginId={account.loginId}
            draftLoginId={next}
            statusChanged={statusChanged}
            isPending={isPending}
            onReissue={resetPassword}
          />
        </section>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={requestClose} type="button">취소</button><button className="primary-button" disabled={isPending || !next} onClick={() => void save()} type="button">{isPending ? "처리 중" : "저장"}</button></div>
      <div className={styles.deletion}><DeleteAccountAction accountId={account.id} version={version} name={account.studentName} loginId={account.loginId} isStudent disabled={isPending} onDelete={onDelete} onDeleted={onClose} /></div>
    </Modal>
  );
}
