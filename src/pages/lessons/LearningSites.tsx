import { ArrowUpRight, Globe } from "lucide-react";
import { useState } from "react";
import { readLearningSites, type LearningSite } from "../../entities/lesson/learning-sites";
import styles from "./LearningSites.module.css";

const sites = readLearningSites(import.meta.env.VITE_BRAND_LEARNING_SITES);

function SiteLink({ site }: { site: LearningSite }) {
  const [loaded, setLoaded] = useState(false);
  const origin = `https://${site.host}`;
  return (
    <a className={styles.link} href={origin + "/"} target="_blank" rel="noopener noreferrer"
      aria-label={`${site.name} · ${site.host} (새 탭에서 열기)`}>
      <span className={styles.icon}>
        {!loaded && <Globe aria-hidden="true" size={24} />}
        <img alt="" width="24" height="24" src={origin + site.icon} referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} />
      </span>
      <span className={styles.label}><strong>{site.name}</strong><small>{site.host}</small></span>
      <ArrowUpRight aria-hidden="true" size={18} />
    </a>
  );
}

export function LearningSites() {
  if (!sites.length) return null;
  return (
    <nav className={styles.sites} aria-labelledby="learning-sites-title">
      <h2 id="learning-sites-title">학습 사이트 바로가기</h2>
      <div className={styles.links}>{sites.map(site => <SiteLink key={site.host} site={site} />)}</div>
    </nav>
  );
}
