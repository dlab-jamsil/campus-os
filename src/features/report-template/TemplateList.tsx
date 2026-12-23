import { Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { reportPhaseLabels } from "../../entities/report-template/config";
import { reportPhases, type ReportTemplateSummary } from "../../entities/report-template/models";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./TemplateList.module.css";

export function TemplateList({ templates, selectedId, onCreate }: {
  templates: ReportTemplateSummary[];
  selectedId: string | null;
  onCreate: () => void;
}) {
  const [params] = useSearchParams();
  const linkTo = (id: string) => { const next = new URLSearchParams(params); next.set("template", id); return { search: `?${next}` }; };
  return <nav className={styles.list} aria-label="리포트 템플릿 목록">
    <button className={["primary-button", styles.create].join(" ")} type="button" onClick={onCreate}><Plus aria-hidden="true" size={16} />새 템플릿</button>
    {/* 템플릿이 하나도 없으면 유형별 빈 칸 대신 옆의 안내를 읽게 한다. */}
    {templates.length > 0 && reportPhases.map((phase) => {
      const items = templates.filter((template) => template.phase === phase);
      return <section key={phase} className={styles.group} aria-labelledby={`report-template-group-${phase}`}>
        <h3 id={`report-template-group-${phase}`}>{reportPhaseLabels[phase]}</h3>
        {items.length === 0 ? <p className={styles.empty}>아직 없어요.</p> : <ul>
          {items.map((template) => <li key={template.id}>
            <Link className={styles.item} to={linkTo(template.id)} aria-current={template.id === selectedId ? "true" : undefined}>
              <strong>{template.name}</strong>
              <span className={styles.states}>
                {template.archived && <StatusBadge status="보관됨" tone="neutral" />}
                <StatusBadge status={template.publishedRevision ? `게시 v${template.publishedRevision}` : "게시 전"} tone={template.publishedRevision ? "done" : "neutral"} />
                {template.draftRevision && <StatusBadge status={`초안 v${template.draftRevision}`} tone="progress" />}
              </span>
            </Link>
          </li>)}
        </ul>}
      </section>;
    })}
  </nav>;
}
