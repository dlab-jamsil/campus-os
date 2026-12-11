import styles from "./SessionRestoreGate.module.css";
import { BrandMark } from "../../shared/ui/BrandMark";

export function SessionRestoreGate() {
  return (
    <main className={styles.gate} aria-busy="true" aria-live="polite">
      <BrandMark className={styles.logo} decorative />
      <strong>로그인 상태를 확인하고 있습니다.</strong>
    </main>
  );
}
