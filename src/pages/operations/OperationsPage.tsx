import { useState } from "react";
import { EnrollmentHistory } from "../../features/operations/EnrollmentHistory";
import type { HistoryLoader } from "../../entities/operation/api/enrollment-history";
import type { OperationFilters, OperationStudentCandidate, WriteOperationInput } from "../../entities/operation/api/operation-log-repository";
import type { MentionableAccount, OperationLog } from "../../entities/operation/api/operation-log-mapper";
import { OperationLogPanel, type FilterStudents } from "../../features/operations/OperationLogPanel";
import styles from "./OperationsPage.module.css";

import type { OperationRecordActions } from "../../features/operations/OperationRecordBody";

type Props = OperationRecordActions & { currentAccountId: string; error: Error | null; filters: OperationFilters; isLoading: boolean; isPending: boolean; mentionables: MentionableAccount[]; rows: OperationLog[]; onAddOperationLog: (input: WriteOperationInput) => Promise<OperationLog>; onConfirmOperationLog: (log: OperationLog) => Promise<void>; onRetry: () => void; filterStudents: FilterStudents; onRetryStudents: () => void; onSearchStudents: (query: string) => void; onUpdateFilters: (filters: Partial<OperationFilters>) => void; pagination: { page: number; totalElements: number; totalPages: number }; query?: string; studentError: Error | null; students: OperationStudentCandidate[]; studentsLoading: boolean };
export function OperationsPage({ loadHistory, ...props }: Props & { loadHistory?: HistoryLoader }) {
  const [history, setHistory] = useState(false);
  const showHistory = history && !!loadHistory;
  return (
    <section className={styles.page}>
      {loadHistory && <div className={styles.switcher} role="group" aria-label="기록 종류">
        <button type="button" aria-pressed={!history} onClick={() => setHistory(false)}>운영기록</button>
        <button type="button" aria-pressed={history} onClick={() => setHistory(true)}>수강 변경 이력</button>
      </div>}
      <div hidden={showHistory}><OperationLogPanel {...props} /></div>
      {showHistory && <EnrollmentHistory load={loadHistory} />}
    </section>
  );
}
