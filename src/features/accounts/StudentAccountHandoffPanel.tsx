import { useState } from "react";
import { Modal } from "../../shared/ui/Modal";
import { StudentAccountCreateForm, type StudentAccountCreation } from "./StudentAccountCreateForm";
import type { ComponentProps } from "react";
import { StudentAccountModal } from "./StudentAccountModal";
import type { StudentAccount } from "../../entities/account/api/student-account-mapper";
import styles from "./StudentAccountHandoffPanel.module.css";

export type StudentAccountHandoff = {
  management: Omit<ComponentProps<typeof StudentAccountModal>, "account" | "onClose">;
  canManage: boolean;
  canCreate: boolean;
  creation: StudentAccountCreation;
  query: { data: StudentAccount | null; missing: boolean; isLoading: boolean; error: Error | null; retry: () => void };
  issue: { execute: (input: void) => Promise<void>; isPending: boolean; error: Error | null };
};
export function StudentAccountHandoffPanel({ handoff, student, newlyRegistered = false }: { handoff: StudentAccountHandoff; student: { id: string; name: string }; newlyRegistered?: boolean }) {
  const [managing, setManaging] = useState(false);
  const [creating, setCreating] = useState(false);
  if (!handoff.canManage && (!handoff.canCreate || (!handoff.query.missing && !handoff.query.error))) return null;
  const { data, missing, isLoading, error, retry } = handoff.query;
  const account = data?.studentId === student.id ? data : null;
  return <section aria-label="학생 로그인 계정" className={styles.panel}>
    <div className={styles.heading}><h3>{newlyRegistered ? "등록 완료 · 계정 전달" : "로그인 계정"}</h3>{account && handoff.canManage && <button className="ghost-button" disabled={handoff.issue.isPending} type="button" onClick={() => setManaging(true)}>계정 관리</button>}</div>
    {newlyRegistered && <p>학생 등록과 최초 반 배정을 완료했습니다. 로그인 정보를 전달하면 첫 수업을 시작할 수 있습니다.</p>}
    {isLoading && <p role="status">계정 상태를 확인하고 있습니다.</p>}
    {missing && <p>연결된 로그인 계정이 없습니다.</p>}
    {account && <><p className={styles.identity}>아이디 <strong>{account.loginId}</strong><span>{account.statusLabel}</span></p>
      {(newlyRegistered || account.status !== "active") && <p>{account.status === "issuance-pending" ? "이 학생의 계정을 발급하고 임시 비밀번호를 전달해 주세요." : account.status === "locked" ? "잠긴 계정입니다. 계정 관리에서 잠금을 해제하거나 임시 비밀번호를 재발급해 주세요." : "학생은 첫 로그인 때 비밀번호를 변경한 뒤 홈의 수강 중인 과정을 열면 됩니다."}</p>}</>}
    {(error || handoff.issue.error) && <p role="alert">{(error ?? handoff.issue.error)?.message}</p>}
    <div className={styles.actions}>
      {(missing || account?.status === "issuance-pending") && <button className="primary-button" disabled={handoff.issue.isPending} onClick={() => missing ? setCreating(true) : void handoff.issue.execute(undefined).catch(() => undefined)} type="button">{handoff.issue.isPending ? "발급 중…" : missing ? (handoff.canManage ? "새 계정 발급" : "학생 계정 만들기") : "계정 발급"}</button>}
      {(error || handoff.issue.error) && <button className="ghost-button" disabled={isLoading || handoff.issue.isPending} onClick={retry} type="button">계정 상태 다시 확인</button>}
    </div>
    {managing && handoff.canManage && account && <StudentAccountModal {...handoff.management} account={account}
      onClose={() => { setManaging(false); retry(); }}
      onReissueTemporaryPassword={async input => {
        await handoff.management.onReissueTemporaryPassword(input);
        setManaging(false);
        retry();
      }} />}
    {creating && <Modal title="학생 계정 만들기" dismissible={!handoff.creation.create.isPending} onClose={() => setCreating(false)}><StudentAccountCreateForm key={student.id} creation={handoff.creation} student={student} onClose={() => setCreating(false)} /></Modal>}
  </section>;
}
