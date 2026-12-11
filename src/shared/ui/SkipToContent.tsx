import styles from "./SkipToContent.module.css";

export function SkipToContent({ target }: { target: string }) {
  return (
    <a data-skip-link className={styles.link} href={`#${target}`} onClick={(event) => {
      const content = document.getElementById(target);
      if (content) {
        event.preventDefault();
        content.focus();
      }
    }}>
      본문 바로가기
    </a>
  );
}
