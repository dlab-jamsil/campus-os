import { useState, type FormEvent } from "react";
import type { CreateManagedAccountInput, ManagedAccount } from "../../entities/account/api/managed-account-repository";
import { StudentAccountCreateForm, type StudentAccountCreation } from "./StudentAccountCreateForm";
import { Modal } from "../../shared/ui/Modal";
import { LOGIN_ID_PATTERN, managedAccountError } from "./managed-account-errors";
import styles from "./ManagedAccountForm.module.css";

export function CreateAccountModal({ isPending, onClose, onCreate, creation, initialRole }: {
  initialRole: "student" | "teacher" | "admin";
  isPending: boolean; onClose: () => void; onCreate: (input: CreateManagedAccountInput) => Promise<ManagedAccount>; creation: StudentAccountCreation;
}) {
  const [role, setRole] = useState<"student" | "teacher" | "admin">(initialRole);
  const [displayName, setDisplayName] = useState("");
  const [loginId, setLoginId] = useState("");
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (role === "student") return;
    const normalized = loginId.trim().toLowerCase();
    if (!LOGIN_ID_PATTERN.test(normalized)) { setError("아이디는 영문 또는 숫자로 시작하는 3~100자이며 영문, 숫자, 점, 밑줄, 하이픈만 사용할 수 있습니다."); return; }
    setError("");
    try { await onCreate({ role, displayName: displayName.trim(), loginId: normalized }); onClose(); }
    catch (cause) { setError(managedAccountError(cause)); }
  };
  return <Modal dismissible={!isPending && !creation.create.isPending} title="계정 추가" onClose={onClose}>
    <div className={styles.form}>
      <label><span>계정 역할</span><select disabled={isPending || creation.create.isPending} onChange={(event) => { setRole(event.target.value as typeof role); setError(""); }} value={role}><option value="student">학생</option><option value="teacher">강사</option><option value="admin">관리자</option></select></label>
      {role === "student" ? <StudentAccountCreateForm creation={creation} onClose={onClose} /> : <form className={styles.form} onSubmit={submit}>
        <label><span>이름</span><input autoComplete="off" disabled={isPending} maxLength={100} onChange={(event) => setDisplayName(event.target.value)} required value={displayName} /></label>
        <label><span>로그인 아이디</span><input aria-describedby="new-account-id-rule" autoCapitalize="none" autoComplete="off" disabled={isPending} maxLength={100} onChange={(event) => setLoginId(event.target.value)} required value={loginId} /></label>
        <p id="new-account-id-rule">영문·숫자로 시작하는 3~100자. 영문, 숫자, 점(.), 밑줄(_), 하이픈(-)을 사용할 수 있습니다.</p>
        <p>{role === "admin" ? "관리자는 캠퍼스의 모든 관리 기능을 사용할 수 있습니다." : "담당 수업과 세부 권한은 추가 후 강사 관리에서 설정합니다."} 임시 비밀번호는 추가 후 한 번 표시됩니다.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={isPending || !displayName.trim() || !loginId.trim()} type="submit">{isPending ? "추가 중" : "계정 추가"}</button></div>
    </form>}
    </div>
  </Modal>;
}
