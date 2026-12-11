import styles from "./FocusCard.module.css";

export function FocusCard({ tone, label, title, text }: { tone: string; label: string; title: string; text: string }) {
  return (
    <article className={styles.card} data-tone={tone}>
      <span>{label}</span>
      <strong>{title}</strong>
      <p>{text}</p>
    </article>
  );
}
