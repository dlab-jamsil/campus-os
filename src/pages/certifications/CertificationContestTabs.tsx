import { Link } from "react-router-dom";
import styles from "./CertificationContestTabs.module.css";

export function CertificationContestTabs({ contests }: { contests: boolean }) {
  return <nav aria-label="자격증·대회 보기" className={styles.tabs}><Link aria-current={!contests ? "page" : undefined} to="/certifications">자격증</Link><Link aria-current={contests ? "page" : undefined} to="/contests">대회 참가</Link></nav>;
}
