import type { OperationFilters, OperationStudentCandidate, WriteOperationInput } from "../../entities/operation/api/operation-log-repository";
import type { MentionableAccount, OperationLog } from "../../entities/operation/api/operation-log-mapper";
import { OperationLogPanel } from "../../features/operations/OperationLogPanel";
import styles from "./OperationsPage.module.css";

import type { OperationRecordActions } from "../../features/operations/OperationRecordBody";

type Props = OperationRecordActions & { currentAccountId: string; error: Error | null; filters: OperationFilters; isLoading: boolean; isPending: boolean; mentionables: MentionableAccount[]; rows: OperationLog[]; onAddOperationLog: (input: WriteOperationInput) => Promise<OperationLog>; onConfirmOperationLog: (log: OperationLog) => Promise<void>; onRetry: () => void; onRetryStudents: () => void; onSearchStudents: (query: string) => void; onUpdateFilters: (filters: Partial<OperationFilters>) => void; pagination: { page: number; totalElements: number; totalPages: number }; query?: string; studentError: Error | null; students: OperationStudentCandidate[]; studentsLoading: boolean };
export function OperationsPage(props: Props) {
  return (
    <section className={styles.page}>
      <OperationLogPanel {...props} />
    </section>
  );
}
