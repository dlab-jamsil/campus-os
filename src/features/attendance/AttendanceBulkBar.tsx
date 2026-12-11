import type { AttendanceRow } from "../../entities/models";
import { AttendanceStatusButtons } from "./AttendanceStatusButtons";
import styles from "./AttendanceBulkBar.module.css";

export function AttendanceBulkBar({ count, onApply, onClear, saving, disabled }: {
  count: number;
  onApply: (status: AttendanceRow["status"]) => void;
  onClear: () => void;
  saving: boolean;
  disabled?: boolean;
}) {
  if (count === 0) return null;
  return <div aria-label="선택한 학생 출결 변경" className={styles.bar} role="region">
    <p aria-live="polite" className={styles.count}>{saving ? <><strong>{count}명</strong> 저장 중</> : <>선택한 <strong>{count}명</strong>을</>}</p>
    <AttendanceStatusButtons disabled={saving || disabled} label="선택한 학생에게 적용할 출결" onChange={onApply} />
    <button className={styles.clear} disabled={saving} onClick={onClear} type="button">선택 해제</button>
    <p className={styles.help}>선택한 명단을 한 번에 저장합니다. 자동 되돌리기는 지원하지 않습니다.</p>
  </div>;
}
