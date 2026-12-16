import styles from "./LoadingSkeleton.module.css";

type Props = {
  label?: string;
  rows?: number;
  variant?: "page" | "panel" | "table" | "compact";
};

export function LoadingSkeleton({ label = "데이터를 불러오는 중", rows = 4, variant = "panel" }: Props) {
  return <div aria-label={label} className={[styles.skeleton, styles[variant]].join(" ")} role="status">
    <span className="sr-only">{label}</span>
    {variant === "compact" ? <span aria-hidden="true" className={styles.spinner} /> : <>
      <span aria-hidden="true" className={styles.heading} />
      <div aria-hidden="true" className={styles.rows}>{Array.from({ length: rows }, (_, index) => <span key={index} />)}</div>
    </>}
  </div>;
}
