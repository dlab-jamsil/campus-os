import type { IssuedManagedAccount } from "../../entities/account/api/managed-account-repository";
import { Modal } from "../../shared/ui/Modal";
import styles from "./ManagedAccountForm.module.css";

export function ManagedAccountSecretModal({ secret, onClose }: { secret: IssuedManagedAccount; onClose: () => void }) {
  return <Modal dismissible={false} eyebrow={secret.account.roleLabel} title="임시 비밀번호를 발급했습니다" onClose={onClose}>
    <div className={styles.form}>
      <p>이 창을 닫으면 비밀번호를 다시 확인할 수 없습니다. 계정 사용자에게 안전하게 전달해 주세요.</p>
      <dl className={styles.credentials}><dt>이름</dt><dd>{secret.account.displayName}</dd><dt>아이디</dt><dd>{secret.account.loginId}</dd><dt>임시 비밀번호</dt><dd><code aria-label="임시 비밀번호">{secret.temporaryPassword}</code></dd></dl>
      <p>첫 로그인에서 새 비밀번호를 설정해야 합니다.{secret.account.role === "teacher" && " 담당 수업과 권한은 강사 관리에서 설정해 주세요."}</p>
      <button className="primary-button" onClick={onClose} type="button">확인 후 닫기</button>
    </div>
  </Modal>;
}
