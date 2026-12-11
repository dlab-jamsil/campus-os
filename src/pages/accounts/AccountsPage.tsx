import { ParentLinksPanel } from "../../features/parent-links/ParentLinksPanel";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { AccountHistoryPanel, type AccountHistory } from "../../features/accounts/AccountHistoryPanel";
import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ManagedAccount, ManagedAccountTarget, CreateManagedAccountInput } from "../../entities/account/api/managed-account-repository";
import type { StudentAccountCreation } from "../../features/accounts/StudentAccountCreateForm";
import { CreateAccountModal } from "../../features/accounts/CreateAccountModal";
import { ManagedAccountModal } from "../../features/accounts/ManagedAccountModal";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StudentAccountsPanel, type StudentAccountsPanelProps } from "./StudentAccountsPanel";
import styles from "./ManagedAccountsPage.module.css";

type Command<I> = { execute: (input: I) => Promise<ManagedAccount>; isPending: boolean };
type Props = StudentAccountsPanelProps & {
  parentLinks: ParentLinksWorkspace;
  history: AccountHistory;
  currentAccountId: string;
  managed: { query: { data: ManagedAccount[]; isLoading: boolean; error: Error | null; retry: () => void };
    commands: { remove: { execute: (input: ManagedAccountTarget) => Promise<void>; isPending: boolean }; create: Command<CreateManagedAccountInput>; update: Command<ManagedAccountTarget & { loginId: string }>; reissue: Command<ManagedAccountTarget> } };
  creation: StudentAccountCreation; onInstructors: () => void; onOwnLoginIdChanged: () => void;
};
export function AccountsPage({ parentLinks, history, query, commands, managed, currentAccountId, creation, onInstructors, onOwnLoginIdChanged }: Props) {
  const [params, setParams] = useSearchParams();
  const role = params.get("role") === "parent" ? "parent" : params.get("role") === "teacher" ? "teacher" : params.get("role") === "admin" ? "admin" : "student";
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<ManagedAccount | null>(null);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const isPending = Object.values(managed.commands).some((command) => command.isPending);
  const items = managed.query.data.filter((item) => item.role === role && (!status || item.status === status)
    && `${item.displayName} ${item.loginId}`.toLowerCase().includes(keyword.trim().toLowerCase()));
  const changeRole = (value: string) => { const next = new URLSearchParams(params); next.set("role", value); setParams(next); setKeyword(""); setStatus(""); };
  return <section className={styles.page}>
    <div className={styles.heading}><p>계정과 학생별 학부모 링크를 관리합니다.</p>{role !== "parent" && <button className="primary-button" disabled={isPending} onClick={() => setAdding(true)} type="button"><Plus size={16} />계정 추가</button>}</div>
    {!history.enabled && <nav className={styles.roles} aria-label="계정 역할 필터">{([{ id: "student", label: "학생" }, { id: "teacher", label: "강사" }, { id: "admin", label: "관리자" }, { id: "parent", label: "학부모 링크" }] as const).map((item) => <button aria-current={role === item.id ? "page" : undefined} key={item.id} onClick={() => changeRole(item.id)} type="button">{item.label}</button>)}</nav>}
    {role !== "parent" && <button aria-expanded={history.enabled} className={`ghost-button ${styles.historyToggle}`} onClick={() => history.setEnabled(!history.enabled)} type="button">{history.enabled ? "계정 목록으로 돌아가기" : "변경 이력 보기"}</button>}
    {role === "parent" ? <ParentLinksPanel workspace={parentLinks} /> : history.enabled ? <AccountHistoryPanel history={history} /> : role === "student" ? <StudentAccountsPanel commands={commands} query={query} /> : <>
      <AsyncStateNotice error={managed.query.error} isLoading={managed.query.isLoading} isPending={false} onRetry={managed.query.retry} />
      <article className={`section-panel ${styles.panel}`}>
        <div className={styles.toolbar}><label className={styles.search}><Search size={16} /><input aria-label="강사·관리자 계정 검색" maxLength={100} onChange={(event) => setKeyword(event.target.value)} placeholder="이름, 아이디 검색" value={keyword} /></label><select aria-label="강사·관리자 계정 상태" onChange={(event) => setStatus(event.target.value)} value={status}><option value="">전체 상태</option><option value="active">사용 중</option><option value="locked">잠김</option><option value="inactive">사용 안 함</option></select><span>{items.length}개 계정</span></div>
        <div className={styles.tableShell}><table aria-label={`${role === "teacher" ? "강사" : "관리자"} 계정 목록`} className={styles.table}><thead><tr><th>이름</th><th>로그인 아이디</th><th>상태</th><th><span className="sr-only">관리</span></th></tr></thead><tbody>{items.map((account) => <tr key={account.id}><td><strong>{account.displayName}</strong>{account.id === currentAccountId && <small>본인</small>}</td><td>{account.loginId}</td><td>{account.statusLabel}{account.temporaryPassword && <small>첫 로그인 시 비밀번호 변경</small>}</td><td><button aria-label={`${account.displayName} 계정 관리`} className="ghost-button" disabled={isPending} onClick={() => setSelected(account)} type="button">관리</button></td></tr>)}</tbody></table></div>
        {!managed.query.isLoading && !managed.query.error && items.length === 0 && <p className="empty-state">조건에 맞는 계정이 없습니다.</p>}
      </article>
      {role === "teacher" && <button className={`ghost-button ${styles.related}`} onClick={onInstructors} type="button">강사 관리에서 담당 수업·권한 설정</button>}
    </>}
    {adding && <CreateAccountModal initialRole={role === "parent" ? "student" : role} isPending={managed.commands.create.isPending} onClose={() => setAdding(false)} onCreate={async (input) => { const result = await managed.commands.create.execute(input); changeRole(result.role); return result; }} creation={creation} />}
    {selected && <ManagedAccountModal account={selected} isPending={isPending} isSelf={selected.id === currentAccountId} onClose={() => setSelected(null)} onInstructors={() => { setSelected(null); onInstructors(); }} onOwnLoginIdChanged={onOwnLoginIdChanged} onDelete={managed.commands.remove.execute} onReissue={managed.commands.reissue.execute} onUpdate={managed.commands.update.execute} />}
  </section>;
}
