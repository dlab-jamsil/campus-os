import type { ReactNode } from "react";
import styles from "./FilterChip.module.css";

/** Toggle chip for list filters (the only non-status place a pill shape is used). Pressed state is aria-pressed. */
export function FilterChip({ children, count, disabled, onClick, pressed }: { children: ReactNode; count?: number; disabled?: boolean; onClick: () => void; pressed: boolean }) {
  return <button aria-pressed={pressed} className={styles.chip} disabled={disabled} onClick={onClick} type="button">{children}{count !== undefined && <span className={styles.count}>{count}</span>}</button>;
}
