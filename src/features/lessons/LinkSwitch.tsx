import styles from "./CourseLessonManager.module.css";

export function LinkSwitch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} className={styles.switchControl} onClick={() => onChange(!checked)}><span className={styles.switchTrack} aria-hidden="true"><span /></span><span aria-hidden="true">{checked ? "켜짐" : "꺼짐"}</span></button>;
}
