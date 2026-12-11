import type { ReactNode } from "react";
import { Info } from "lucide-react";
import styles from "./InlineNotice.module.css";

/** A thin informational strip (icon + one line) for page-level context such as practice mode. Not for errors. */
export function InlineNotice({ children }: { children: ReactNode }) {
  return <p className={styles.notice} role="status"><Info aria-hidden="true" size={16} /><span>{children}</span></p>;
}
