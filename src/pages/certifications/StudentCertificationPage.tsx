import { CalendarDays, CheckCircle2, ExternalLink } from "lucide-react";
import type { StudentCertificationCatalogItem } from "../../entities/student/api/student-certification-mapper";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./CertificationPages.module.css";

const dateText = (item: StudentCertificationCatalogItem) => item.status === "ACQUIRED"
  ? (item.acquiredAt ? `${item.acquiredAt} 취득` : "취득일 확인 중")
  : (item.targetDate ? `${item.targetDate} 목표` : "목표일 미정");

export function StudentCertificationPage({ items, error, isLoading, onRetry }: { items: StudentCertificationCatalogItem[]; error: Error | null; isLoading: boolean; onRetry: () => void }) {
  return <section className={styles.page}>
    <p className={styles.studentGuide}>준비할 수 있는 자격증과 나의 준비·취득 현황을 확인하세요.</p>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={false} />
    {error && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}
    {!isLoading && items.length === 0 && <div className="empty-state">현재 안내 중인 자격증이 없습니다.</div>}
    <div className={styles.studentGrid}>{items.map((item) => <article className={`section-panel ${styles.studentCard}`} key={item.id}>
      <div className={styles.cardTitle}><div><span>{item.issuer || "발급 기관 안내 예정"}</span><h3>{item.name}</h3></div><StatusBadge status={item.statusLabel} /></div>
      <p>{item.description || "자세한 안내가 곧 추가됩니다."}</p>
      <div className={styles.statusLine}>{item.status === "ACQUIRED" ? <CheckCircle2 size={17} /> : <CalendarDays size={17} />}<strong>{item.statusLabel}</strong><span>{dateText(item)}</span></div>
      {item.informationUrl && <a className="ghost-button" href={item.informationUrl} rel="noreferrer" target="_blank">공식 안내 보기 <ExternalLink size={14} /></a>}
    </article>)}</div>
  </section>;
}
