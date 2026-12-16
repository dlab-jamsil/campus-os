import { useState } from "react";
import { Copy } from "lucide-react";
import type { IssuedInstructorAccount } from "../../entities/teacher/api/instructor-repository";
import { Modal } from "../../shared/ui/Modal";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./InstructorAccountModals.module.css";

export function InstructorCreateModal({ isPending, onClose, onCreate, onIssued }: {
  isPending: boolean;
  onClose: () => void;
  onCreate: (input: { loginId: string; displayName: string }) => Promise<IssuedInstructorAccount>;
  onIssued: (issued: IssuedInstructorAccount) => void;
}) {
  const [loginId, setLoginId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const normalizedLoginId = loginId.trim().toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(normalizedLoginId) || !displayName.trim()) {
      setError("로그인 아이디와 강사 이름을 확인해 주세요.");
      return;
    }
    setError(null);
    try { onIssued(await onCreate({ loginId: normalizedLoginId, displayName: displayName.trim() })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "강사 계정을 생성하지 못했습니다."); }
  };
  return <Modal className={styles.modal} dismissible={!isPending} eyebrow="강사 계정" onClose={onClose} title="강사 추가">
    <p className={styles.notice}>계정을 생성하면 안전한 임시 비밀번호가 한 번만 표시됩니다. 강사는 첫 로그인에서 비밀번호를 변경해야 합니다.</p>
    <div className={styles.form}>
      <label><span>로그인 아이디</span><input autoComplete="off" autoFocus maxLength={100} onChange={(event) => setLoginId(event.target.value)} placeholder="예: minji.kim" value={loginId} /></label>
      <label><span>강사 이름</span><input maxLength={100} onChange={(event) => setDisplayName(event.target.value)} placeholder="예: 김민지" value={displayName} /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
    <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={isPending} onClick={() => void submit()} type="button">{isPending ? "생성 중..." : "계정 생성"}</button></div>
  </Modal>;
}

export function InstructorSecretModal({ issued, onClose, onNotify }: {
  issued: IssuedInstructorAccount;
  onClose: () => void;
  onNotify: (message: string) => void;
}) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(issued.temporaryPassword); onNotify("임시 비밀번호를 복사했습니다."); }
    catch { onNotify("자동 복사하지 못했습니다. 비밀번호를 직접 선택해 복사해 주세요."); }
  };
  return <Modal className={styles.modal} dismissible={false} eyebrow="강사 계정 비밀번호" onClose={onClose} title={`${issued.account.displayName} 강사를 추가했습니다`}>
    <p className={styles.warning}>임시 비밀번호는 이 창에서만 확인할 수 있습니다. 전달한 뒤 확인 버튼으로 닫아 주세요.</p>
    <dl className={styles.secret}><div><dt>로그인 아이디</dt><dd>{issued.account.loginId}</dd></div><div><dt>임시 비밀번호</dt><dd><code aria-label={`${issued.account.loginId} 임시 비밀번호`}>{issued.temporaryPassword}</code><IconButton label="임시 비밀번호 복사" onClick={() => void copy()}><Copy aria-hidden="true" size={16} /></IconButton></dd></div></dl>
    <div className={styles.actions}><button className="primary-button" onClick={onClose} type="button">확인 후 닫기</button></div>
  </Modal>;
}

export function InstructorStatusModal({ active, displayName, isPending, onClose, onConfirm }: {
  active: boolean;
  displayName: string;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try { await onConfirm(); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "강사 계정 상태를 변경하지 못했습니다."); }
  };
  return <Modal className={styles.modal} dismissible={!isPending} eyebrow="강사 계정 상태" onClose={onClose} title={`${displayName} 계정을 ${active ? "비활성화" : "복구"}할까요?`}>
    <p className={active ? styles.warning : styles.notice}>{active ? "모든 기기에서 즉시 로그아웃되고 로그인과 업무 권한이 차단됩니다. 담당 반과 과거 수업·출결 기록은 삭제하지 않습니다." : "계정을 다시 사용할 수 있게 합니다. 회수된 권한은 필요한 항목만 다시 설정해 주세요."}</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className={active ? `ghost-button ${styles.danger}` : "primary-button"} disabled={isPending} onClick={() => void submit()} type="button">{isPending ? "처리 중..." : active ? "계정 비활성화" : "계정 복구"}</button></div>
  </Modal>;
}
