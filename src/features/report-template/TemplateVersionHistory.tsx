import { reportRevisionStatusLabels } from "../../entities/report-template/config";
import type { ReportTemplateRevision } from "../../entities/report-template/models";
import { StatusBadge, type StatusTone } from "../../shared/ui/StatusBadge";
import { formatTemplateDate } from "./workspace";
import styles from "./TemplateVersionHistory.module.css";

const tones: Record<ReportTemplateRevision["status"], StatusTone> = { DRAFT: "progress", PUBLISHED: "done", RETIRED: "neutral" };

export function TemplateVersionHistory({ versions }: { versions: ReportTemplateRevision[] }) {
  return <section className={styles.history} aria-labelledby="report-template-history">
    <h3 id="report-template-history">버전 이력</h3>
    <ol>
      {versions.map((version) => <li key={version.id}>
        <span className={styles.revision}>v{version.revision}</span>
        <StatusBadge status={reportRevisionStatusLabels[version.status]} tone={tones[version.status]} />
        <span className={styles.dates}>
          {version.createdAt && <span>만든 때 <time dateTime={version.createdAt}>{formatTemplateDate(version.createdAt)}</time></span>}
          {version.publishedAt && <span>게시한 때 <time dateTime={version.publishedAt}>{formatTemplateDate(version.publishedAt)}</time></span>}
        </span>
      </li>)}
    </ol>
  </section>;
}
