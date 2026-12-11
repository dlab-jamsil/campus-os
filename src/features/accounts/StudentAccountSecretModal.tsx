import type { StudentAccountSecret } from "../../entities/account/api/student-account-mapper";
import { useState } from "react";
import { Modal } from "../../shared/ui/Modal";
import styles from "./StudentAccountSecretModal.module.css";
import { brand, brandPublicOrigin } from "../../shared/config/brand";

export function StudentAccountSecretModal({ secret, onClose }: {
  secret: StudentAccountSecret;
  onClose: () => void;
}) {
  const [copyNotice, setCopyNotice] = useState("");
  const loginUrl = `${brandPublicOrigin()}/login`;
  const copyGuide = async (loginId: string, password: string) => {
    try {
      await navigator.clipboard.writeText(`${brand.shortName} 수업 로그인\n${loginUrl}\n아이디: ${loginId}\n임시 비밀번호: ${password}\n첫 로그인에서 비밀번호를 변경한 뒤 홈의 수강 중인 과정을 열어 주세요.`);
      setCopyNotice("로그인 안내를 복사했습니다. 학생에게 전달해 주세요.");
    } catch { setCopyNotice("복사하지 못했습니다. 아이디와 임시 비밀번호를 직접 선택해 복사해 주세요."); }
  };
  const accounts = secret.kind === "issued-accounts"
    ? secret.accounts
    : [secret.account];
  const title = secret.kind === "issued-accounts"
    ? `${accounts.length}개 계정을 발급했습니다`
    : "임시 비밀번호를 재발급했습니다";

  return <Modal className={styles.modal} dismissible={false} eyebrow="학생 계정 비밀번호" onClose={onClose} title={title}>
    <p className={styles.notice}>임시 비밀번호는 이 창에서만 확인할 수 있습니다. 안전하게 전달한 뒤 창을 닫아 주세요.</p>
    <p className={styles.guide}>접속 주소: <a href={loginUrl} rel="noreferrer" target="_blank">{loginUrl}</a><br />첫 로그인에서 비밀번호를 변경한 뒤 홈의 수강 중인 과정을 열어 주세요.</p>
    <div className={styles.list}>
      {accounts.map((account) => <div className={styles.row} key={account.accountId}>
        <div>
          <strong>{account.loginId}</strong>
          <span>{"studentId" in account ? `학생 ID ${account.studentId} · ` : ""}계정 ID {account.accountId}</span>
        </div>
        <code aria-label={`${account.loginId} 임시 비밀번호`}>{account.temporaryPassword}</code>
        <button aria-label={`${account.loginId} 로그인 안내 복사`} className={`ghost-button ${styles.copy}`} onClick={() => void copyGuide(account.loginId, account.temporaryPassword)} type="button">로그인 안내 복사</button>
      </div>)}
    </div>
    {copyNotice && <p className={styles.guide} role="status">{copyNotice}</p>}
    <div className={styles.actions}><button className="primary-button" onClick={onClose} type="button">확인 후 닫기</button></div>
  </Modal>;
}
