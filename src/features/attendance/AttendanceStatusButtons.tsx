import type { AttendanceRow } from "../../entities/models";
import styles from "./AttendanceStatusButtons.module.css";

export const attendanceStatusOptions: Array<AttendanceRow["status"]> = ["출석", "지각", "결석", "미도착"];

export function AttendanceStatusButtons({ checkedOut, disabled, label, onChange, value }: {
  checkedOut?: boolean;
  disabled?: boolean;
  label: string;
  onChange: (status: AttendanceRow["status"]) => void;
  value?: AttendanceRow["status"];
}) {
  return <div aria-busy={disabled} aria-label={label} className={styles.root} role="group">
    {attendanceStatusOptions.map((status) => <button
      aria-pressed={value === undefined ? undefined : value === status}
      data-status={status}
      disabled={disabled || (checkedOut && (status === "미도착" || status === "결석"))}
      key={status}
      onClick={() => { if (status !== value) onChange(status); }}
      type="button"
    >{status}</button>)}
  </div>;
}
