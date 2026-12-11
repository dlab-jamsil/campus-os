import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useMemo, useState } from "react";
import {
  Check,
  Clipboard,
  ExternalLink,
  Globe2,
  KeyRound,
  LockKeyhole,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import type { StudentExternalAccount } from "../../entities/student/api/student-external-account-mapper";
import type { StudentExternalAccountInput } from "../../entities/student/api/student-external-account-repository";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { Modal } from "../../shared/ui/Modal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./StudentExternalAccountPanel.module.css";
import { IconButton } from "../../shared/ui/IconButton";

type Draft = StudentExternalAccountInput & {
  accountId: string | null;
  active: boolean;
  version: number;
};

type Props = {
  accounts: StudentExternalAccount[];
  canManage: boolean;
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onCreate: (input: StudentExternalAccountInput) => Promise<void>;
  onDeactivate: (input: { accountId: string; version: number }) => Promise<void>;
  onRetry: () => void;
  onUpdate: (input: {
    accountId: string;
    version: number;
    input: StudentExternalAccountInput & { active: boolean };
  }) => Promise<void>;
};

const emptyDraft = (): Draft => ({
  accountId: null,
  siteName: "",
  loginUrl: "",
  loginId: "",
  accountAlias: null,
  passwordResetUrl: null,
  internalMemo: null,
  lastVerifiedAt: null,
  displayOrder: null,
  active: true,
  version: 0,
});

const toDraft = (account: StudentExternalAccount): Draft => ({
  accountId: account.id,
  siteName: account.siteName,
  loginUrl: account.loginUrl,
  loginId: account.loginId,
  accountAlias: account.accountAlias,
  passwordResetUrl: account.passwordResetUrl,
  internalMemo: account.internalMemo,
  lastVerifiedAt: account.lastVerifiedAt,
  displayOrder: account.displayOrder,
  active: account.active,
  version: account.version,
});

const localDateTime = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};
const readableDate = (value: string | null) => value
  ? new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" }).format(new Date(value))
  : "확인 기록 없음";

export function StudentExternalAccountPanel({
  accounts,
  canManage,
  error,
  isLoading,
  isPending,
  onCreate,
  onDeactivate,
  onRetry,
  onUpdate,
}: Props) {
  const feedback = useActionFeedback();
  const confirm = useConfirmation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("ko-KR");
  const visibleAccounts = useMemo(() => accounts.filter((account) => {
    if (!normalizedQuery) return true;
    return [account.siteName, account.loginId, account.accountAlias]
      .filter(Boolean)
      .some((value) => value!.toLocaleLowerCase("ko-KR").includes(normalizedQuery));
  }), [accounts, normalizedQuery]);
  const validUrl = (value: string | null) => {
    if (!value) return true;
    try { return ["http:", "https:"].includes(new URL(value).protocol); }
    catch { return false; }
  };
  const valid = Boolean(
    draft?.siteName.trim()
    && draft.loginId.trim()
    && validUrl(draft.loginUrl)
    && validUrl(draft.passwordResetUrl),
  );

  const copyLoginId = async (account: StudentExternalAccount) => {
    try {
      await navigator.clipboard.writeText(account.loginId);
      setCopiedId(account.id); setCopyNotice(`${account.siteName} 로그인 ID를 복사했습니다.`);
      window.setTimeout(() => setCopiedId((current) => current === account.id ? null : current), 1800);
    } catch {
      setCopyNotice("로그인 ID를 복사하지 못했습니다. ID를 직접 선택해 복사해 주세요.");
    }
  };
  const save = async () => {
    if (!draft) return;
    const input: StudentExternalAccountInput = {
      siteName: draft.siteName.trim(),
      loginUrl: draft.loginUrl.trim(),
      loginId: draft.loginId.trim(),
      accountAlias: draft.accountAlias?.trim() || null,
      passwordResetUrl: draft.passwordResetUrl?.trim() || null,
      internalMemo: draft.internalMemo?.trim() || null,
      lastVerifiedAt: draft.lastVerifiedAt ? new Date(draft.lastVerifiedAt).toISOString() : null,
      displayOrder: draft.displayOrder,
    };
    if (draft.accountId) {
      await onUpdate({ accountId: draft.accountId, version: draft.version, input: { ...input, active: draft.active } });
    } else {
      await onCreate(input);
    }
    setDraft(null);
  };

  return <article className={`section-panel ${styles.panel}`}>
    <span aria-live="polite" className="sr-only">{copyNotice}</span>
    <div className={styles.heading}>
      <div><h3>외부 학습 계정</h3><span>학습 사이트 주소와 로그인 ID를 학생별로 관리합니다.</span></div>
      {canManage && <button className="primary-button" onClick={() => { feedback.clear(); setDraft(emptyDraft()); }} type="button"><Plus size={16} /> 계정 추가</button>}
    </div>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={isPending} />
    {error && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}
    {!isLoading && !error && accounts.length > 0 && <label className={styles.search}>
      <Search aria-hidden="true" size={16} />
      <span className="sr-only">외부 학습 계정 검색</span>
      <input onChange={(event) => setQuery(event.target.value)} placeholder="사이트명 또는 로그인 ID 검색" type="search" value={query} />
    </label>}
    {!isLoading && !error && accounts.length === 0 && <div className={styles.empty}>
      <Globe2 aria-hidden="true" size={24} />
      <strong>등록된 외부 학습 계정이 없습니다.</strong>
      <span>{canManage ? "자주 사용하는 학습 사이트부터 추가해 주세요." : "관리자가 계정을 등록하면 이곳에 표시됩니다."}</span>
    </div>}
    {!isLoading && !error && accounts.length > 0 && visibleAccounts.length === 0 && <div className="empty-state">검색 결과가 없습니다.</div>}
    <div className={styles.accountList}>
      {visibleAccounts.map((account) => <section onChange={feedback.clear} className={`${styles.account} ${account.active ? "" : styles.inactive}`} key={account.id}>
        <div className={styles.siteMark} aria-hidden="true">{account.siteName.trim().slice(0, 1).toUpperCase()}</div>
        <div className={styles.accountBody}>
          <div className={styles.accountTitle}><strong>{account.siteName}</strong>{account.accountAlias && <span>{account.accountAlias}</span>}{!account.active && <StatusBadge status="사용 안 함" />}</div>
          <button className={styles.loginId} onClick={() => void copyLoginId(account)} title="로그인 ID 복사" type="button">
            <span>{account.loginId}</span>{copiedId === account.id ? <Check aria-hidden="true" size={14} /> : <Clipboard aria-hidden="true" size={14} />}
            <em>{copiedId === account.id ? "복사됨" : "ID 복사"}</em>
          </button>
          <span className={styles.verified}>마지막 확인 · {readableDate(account.lastVerifiedAt)}</span>
          {account.internalMemo && <p>{account.internalMemo}</p>}
        </div>
        <div className={styles.accountActions}><PermanentDeleteButton input={{ target: "externalAccount", id: account.id, studentId: account.studentId }} name={account.siteName} impact="캠퍼스에 저장된 계정 정보를 삭제합니다. 외부 서비스의 실제 계정은 유지되며 변경 감사 기록은 보존됩니다." />
          <a className="ghost-button" href={account.loginUrl} rel="noreferrer" target="_blank">로그인 페이지 <ExternalLink aria-hidden="true" size={14} /></a>
          {account.passwordResetUrl && <a className={styles.resetLink} href={account.passwordResetUrl} rel="noreferrer" target="_blank"><KeyRound aria-hidden="true" size={14} /> 비밀번호 재설정</a>}
          {account.hasSecret && <button className={styles.secretPending} disabled title="KMS 보관소 연동 후 사용할 수 있습니다." type="button"><LockKeyhole aria-hidden="true" size={14} /> 열람 연동 준비 중</button>}
          {canManage && <IconButton label={`${account.siteName} 계정 수정`} onClick={() => { feedback.clear(); setDraft(toDraft(account)); }}><Pencil aria-hidden="true" size={16} /></IconButton>}
        </div>
      </section>)}
    </div>
    {draft && <Modal className={styles.modal} dismissible={!isPending} onClose={() => setDraft(null)} title={draft.accountId ? "계정 정보 수정" : "새 계정 추가"}>
      <p className={styles.modalDescription}>비밀번호는 이 화면에 입력하거나 저장하지 않습니다. 재설정 주소가 있다면 함께 등록해 주세요.</p>
      <div className={styles.formGrid}>
        <label><span>사이트명</span><input autoFocus maxLength={100} onChange={(event) => setDraft({ ...draft, siteName: event.target.value })} required value={draft.siteName} /></label>
        <label><span>계정 별칭</span><input maxLength={100} onChange={(event) => setDraft({ ...draft, accountAlias: event.target.value || null })} placeholder="예: 알고리즘 연습" value={draft.accountAlias ?? ""} /></label>
        <label className={styles.wide}><span>로그인 페이지</span><input maxLength={500} onChange={(event) => setDraft({ ...draft, loginUrl: event.target.value })} placeholder="https://" required type="url" value={draft.loginUrl} /></label>
        {draft.loginUrl && !validUrl(draft.loginUrl) && <span className={`${styles.wide} ${styles.validation}`}>http 또는 https 주소를 입력해 주세요.</span>}
        <label><span>로그인 ID</span><input autoComplete="off" maxLength={200} onChange={(event) => setDraft({ ...draft, loginId: event.target.value })} required value={draft.loginId} /></label>
        <label><span>정렬 순서</span><input min={0} onChange={(event) => setDraft({ ...draft, displayOrder: Number(event.target.value) })} type="number" value={draft.displayOrder ?? 0} /></label>
        <label className={styles.wide}><span>비밀번호 재설정 주소</span><input maxLength={500} onChange={(event) => setDraft({ ...draft, passwordResetUrl: event.target.value || null })} placeholder="https://" type="url" value={draft.passwordResetUrl ?? ""} /></label>
        {draft.passwordResetUrl && !validUrl(draft.passwordResetUrl) && <span className={`${styles.wide} ${styles.validation}`}>재설정 주소도 http 또는 https만 사용할 수 있습니다.</span>}
        <label><span>마지막 확인</span><input onChange={(event) => setDraft({ ...draft, lastVerifiedAt: event.target.value || null })} type="datetime-local" value={localDateTime(draft.lastVerifiedAt)} /></label>
        {draft.accountId && <label><span>상태</span><select onChange={(event) => setDraft({ ...draft, active: event.target.value === "ACTIVE" })} value={draft.active ? "ACTIVE" : "INACTIVE"}><option value="ACTIVE">사용 중</option><option value="INACTIVE">사용 안 함</option></select></label>}
        <label className={styles.wide}><span>내부 메모</span><textarea maxLength={1000} onChange={(event) => setDraft({ ...draft, internalMemo: event.target.value || null })} rows={3} value={draft.internalMemo ?? ""} /></label>
      </div>
      {feedback.notice}<div className={styles.editorActions}>
        {draft.accountId && draft.active && <button className={styles.deactivate} disabled={isPending} onClick={async () => { if (await confirm({ title: "계정을 사용 안 함으로 변경할까요?", description: "학생에게 이 외부 학습 계정이 표시되지 않습니다.", confirmLabel: "사용 안 함" })) void feedback.run(() => onDeactivate({ accountId: draft.accountId!, version: draft.version }).then(() => setDraft(null))); }} type="button">사용 안 함</button>}
        <span />
        <button className="ghost-button" disabled={isPending} onClick={() => { feedback.clear(); setDraft(null); }} type="button">취소</button>
        <button className="primary-button" disabled={!valid || isPending} onClick={() => void feedback.run(save)} type="button">저장</button>
      </div>
    </Modal>}
  </article>;
}
