import { StudentLink } from "../../entities/StudyLinks";
import { KeyRound, Settings } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { SearchField } from "../../shared/ui/SearchField";
import type { AccountDeletionTarget } from "../../entities/account/api/account-deletion-repository";
import { LoginId } from "./LoginId";
import { Modal } from "../../shared/ui/Modal";
import { useEffect, useState } from "react";
import type {
  StudentAccount,
  StudentAccountStatus,
  TemporaryPassword,
} from "../../entities/account/api/student-account-mapper";
import type { ReissueStudentTemporaryPasswordInput, UpdateStudentAccountInput } from "../../entities/account/api/student-account-repository";
import { StudentAccountModal } from "../../features/accounts/StudentAccountModal";
import { isApiError } from "../../shared/api/api-error";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { Pagination } from "../../shared/ui/Pagination";
import styles from "./AccountsPage.module.css";

export type StudentAccountsPanelProps = {
  query: {
    countPending: (signal: AbortSignal) => Promise<number>;
    data: {
      items: StudentAccount[];
      page: number;
      totalElements: number;
      totalPages: number;
      filters: { keyword: string; status?: StudentAccountStatus };
    };
    isInitialLoading: boolean;
    isLoading: boolean;
    error: Error | null;
    retry: () => void;
    setKeyword: (value: string) => void;
    setStatus: (value?: StudentAccountStatus) => void;
    setPage: (value: number) => void;
  };
  commands: {
    remove: { execute: (input: AccountDeletionTarget) => Promise<void>; isPending: boolean };
    issuePending: {
      execute: (_input: void) => Promise<unknown>;
      isPending: boolean;
    };
    update: {
      execute: (input: UpdateStudentAccountInput) => Promise<StudentAccount>;
      isPending: boolean;
    };
    reissueTemporaryPassword: {
      execute: (input: ReissueStudentTemporaryPasswordInput) => Promise<TemporaryPassword>;
      isPending: boolean;
    };
  };
};

const formatLastLogin = (value: string | null) => value
  ? new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(new Date(value))
  : "로그인 기록 없음";

export function StudentAccountsPanel({ query, commands }: StudentAccountsPanelProps) {
  const { items, page, totalElements, totalPages, filters } = query.data;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [issueError, setIssueError] = useState("");
  const selected = items.find((account) => account.id === selectedId) ?? null;
  const isPending = commands.remove.isPending || commands.issuePending.isPending
    || commands.update.isPending
    || commands.reissueTemporaryPassword.isPending;

  const issuePending = async () => {
    setIssueError("");
    try {
      await commands.issuePending.execute();
    } catch (cause) {
      if (isApiError(cause) && cause.kind === "forbidden") setIssueError("학생 계정을 발급할 권한이 없습니다.");
      else if (isApiError(cause) && cause.kind === "unauthorized") setIssueError("로그인이 만료되었습니다. 다시 로그인해 주세요.");
      else setIssueError("미발급 계정을 발급하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }
  };

  return (
    <section className={styles.page}>
      {issueError && <p className={styles.commandError} role="alert">{issueError}</p>}
      <article className={`section-panel ${styles.listPanel}`}>
        <div className={styles.toolbar}>
          <SearchField
            label="학생 계정 검색"
            maxLength={100}
            onChange={query.setKeyword}
            placeholder="학생명, 학년, 아이디, 담당 강사 검색"
            value={filters.keyword}
          />
          <select
            aria-label="계정 상태"
            onChange={(event) => query.setStatus(
              (event.target.value || undefined) as StudentAccountStatus | undefined,
            )}
            value={filters.status ?? ""}
          >
            <option value="">전체 상태</option>
            <option value="active">사용 중</option>
            <option value="issuance-pending">발급 전</option>
            <option value="locked">잠김</option>
          </select>
          <span role="status">{query.isLoading ? "검색 중" : `${totalElements}개 계정`}</span>
          <IconButton label="미발급 계정 발급" tooltip="캠퍼스 전체 미발급 계정 발급" disabled={isPending} onClick={() => setConfirming(true)}>
            <KeyRound aria-hidden="true" size={17} />
          </IconButton>
          {confirming && <IssueConfirmation countPending={query.countPending} onClose={() => setConfirming(false)} onConfirm={() => {
            setConfirming(false);
            void issuePending();
          }} />}
        </div>
        <AsyncStateNotice error={query.error} isLoading={query.isInitialLoading} isPending={false} onRetry={query.retry} />
        {!query.isLoading && items.length === 0
          ? <div className="empty-state">조건에 맞는 학생 계정이 없습니다.</div>
          : (
            <div className={styles.tableShell}>
              <table aria-label="학생 계정 목록" className={styles.table}>
                <thead>
                  <tr>
                    <th>학생</th><th>로그인 아이디</th><th>담당 강사</th>
                    <th>상태</th><th>최근 로그인</th>
                    <th><span className="sr-only">관리</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((account) => (
                    <tr key={account.id}>
                      <td>
                        <strong><StudentLink id={account.studentId} name={account.studentName}/></strong>
                        <span>{account.grade ?? "학년 미등록"}</span>
                      </td>
                      <td><LoginId value={account.loginId} /></td>
                      <td>{account.instructorName ?? "담당 강사 미배정"}</td>
                      <td><StatusBadge status={account.statusLabel} /></td>
                      <td>{formatLastLogin(account.lastLoginAt)}</td>
                      <td>
                        <IconButton
                          label={`${account.studentName} 계정 관리`}
                          disabled={isPending}
                          onClick={() => setSelectedId(account.id)}
                          type="button"
><Settings aria-hidden="true" size={17} /></IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <Pagination className={styles.pagination} disabled={query.isLoading} label="학생 계정 목록 페이지" onPageChange={query.setPage} page={page} totalPages={totalPages} />
      </article>
      {selected && (
        <StudentAccountModal
          account={selected}
          isPending={isPending}
          onDelete={commands.remove.execute}
          onClose={() => setSelectedId(null)}
          onReissueTemporaryPassword={commands.reissueTemporaryPassword.execute}
          onSave={commands.update.execute}
        />
      )}
    </section>
  );
}

function IssueConfirmation({ countPending, onClose, onConfirm }: {
  countPending: StudentAccountsPanelProps["query"]["countPending"];
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    countPending(controller.signal).then(setCount, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [countPending]);

  return <Modal title="학생 계정 일괄 발급" onClose={onClose}>
    {failed ? <p role="alert">발급 대상을 확인하지 못했습니다. 닫고 다시 시도해 주세요.</p> :
      <p role="status">{count === null ? "발급 대상을 확인하고 있습니다." : `현재 캠퍼스 전체에서 발급을 기다리는 계정은 ${count}개입니다.`}</p>}
    <p>검색어나 필터와 관계없이 실행 시점에 발급을 기다리는 모든 학생 계정에 임시 비밀번호를 발급합니다.</p>
    <div className={styles.actions}>
      <button type="button" className="ghost-button" onClick={onClose}>취소</button>
      <button type="button" className="primary-button button-brand" disabled={!count || failed} onClick={onConfirm}>전체 발급</button>
    </div>
  </Modal>;
}
