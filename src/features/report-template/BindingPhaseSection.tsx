import { Plus, X } from "lucide-react";
import { reportPhaseLabels } from "../../entities/report-template/config";
import type { ReportPhase, ReportTemplateSummary } from "../../entities/report-template/models";
import type { CourseDefinition } from "../../entities/models";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./BindingPhaseSection.module.css";

export type CourseRow = { rowId: string; courseId: string; templateId: string };
export type PhaseDraft = { defaultTemplateId: string; courses: CourseRow[] };
export type RowError = { courseId?: string; templateId?: string };

type Course = Pick<CourseDefinition, "id" | "name" | "status">;

export function BindingPhaseSection({ phase, draft, templates, allTemplates, courses, errors, onChange, onAddRow }: {
  phase: ReportPhase;
  draft: PhaseDraft;
  /** Published, active templates of this phase. */
  templates: ReportTemplateSummary[];
  allTemplates: ReportTemplateSummary[];
  courses: Course[];
  errors: Record<string, RowError>;
  onChange: (draft: PhaseDraft) => void;
  onAddRow: () => void;
}) {
  const label = reportPhaseLabels[phase];
  const templateOptions = (current: string) => {
    const extra = current && !templates.some((item) => item.id === current) ? allTemplates.find((item) => item.id === current) : undefined;
    return <>
      {templates.map((item) => <option key={item.id} value={item.id}>{item.name} (게시 v{item.publishedRevision})</option>)}
      {current && !templates.some((item) => item.id === current) && <option value={current}>{extra ? `${extra.name} (게시본 없음)` : "찾을 수 없는 템플릿"}</option>}
    </>;
  };
  const courseName = (id: string) => courses.find((course) => course.id === id)?.name ?? (id ? "찾을 수 없는 과정" : "");
  const updateRow = (rowId: string, patch: Partial<CourseRow>) => onChange({ ...draft, courses: draft.courses.map((row) => row.rowId === rowId ? { ...row, ...patch } : row) });
  const empty = templates.length === 0;

  return <section className={styles.phase} aria-labelledby={`binding-${phase}`}>
    <h2 id={`binding-${phase}`}>{label}</h2>
    {empty && <p className={styles.note}>게시한 {label} 템플릿이 없어요. 리포트 템플릿 탭에서 게시하면 여기에서 고를 수 있어요.</p>}
    <div className={styles.field}>
      <label htmlFor={`binding-${phase}-default`}>캠퍼스 기본</label>
      <select id={`binding-${phase}-default`} value={draft.defaultTemplateId} disabled={empty && !draft.defaultTemplateId}
        onChange={(event) => onChange({ ...draft, defaultTemplateId: event.target.value })}>
        <option value="">지정 안 함</option>
        {templateOptions(draft.defaultTemplateId)}
      </select>
    </div>
    <div className={styles.courses}>
      <h3>과정별 지정</h3>
      {draft.courses.length === 0 ? <p className={styles.note}>모든 과정이 캠퍼스 기본을 써요.</p> : <ul>
        {draft.courses.map((row, index) => {
          const taken = new Set(draft.courses.filter((other) => other.rowId !== row.rowId).map((other) => other.courseId));
          const options = courses.filter((course) => !taken.has(course.id) && (course.status !== "보관됨" || course.id === row.courseId));
          const error = errors[row.rowId] ?? {};
          const name = courseName(row.courseId) || `${index + 1}번째`;
          return <li key={row.rowId} className={styles.row}>
            <div className={styles.cell}>
              <label htmlFor={`${row.rowId}-course`}>과정</label>
              <select id={`${row.rowId}-course`} value={row.courseId} aria-invalid={error.courseId ? true : undefined} aria-describedby={error.courseId ? `${row.rowId}-course-error` : undefined}
                onChange={(event) => updateRow(row.rowId, { courseId: event.target.value })}>
                <option value="">과정 선택</option>
                {options.map((course) => <option key={course.id} value={course.id}>{course.name}{course.status === "보관됨" ? " (보관됨)" : ""}</option>)}
                {row.courseId && !courses.some((course) => course.id === row.courseId) && <option value={row.courseId}>찾을 수 없는 과정</option>}
              </select>
              {error.courseId && <p className={styles.error} id={`${row.rowId}-course-error`}>{error.courseId}</p>}
            </div>
            <div className={styles.cell}>
              <label htmlFor={`${row.rowId}-template`}>템플릿</label>
              <select id={`${row.rowId}-template`} value={row.templateId} aria-invalid={error.templateId ? true : undefined} aria-describedby={error.templateId ? `${row.rowId}-template-error` : undefined}
                onChange={(event) => updateRow(row.rowId, { templateId: event.target.value })}>
                <option value="">템플릿 선택</option>
                {templateOptions(row.templateId)}
              </select>
              {error.templateId && <p className={styles.error} id={`${row.rowId}-template-error`}>{error.templateId}</p>}
            </div>
            <IconButton className={styles.remove} label={`${label} ${name} 과정 지정 빼기`} onClick={() => onChange({ ...draft, courses: draft.courses.filter((other) => other.rowId !== row.rowId) })}><X aria-hidden="true" size={17} /></IconButton>
          </li>;
        })}
      </ul>}
      <button className={["ghost-button", styles.add].join(" ")} type="button" disabled={empty} onClick={onAddRow}><Plus aria-hidden="true" size={16} />{label} 과정 지정 추가</button>
    </div>
  </section>;
}
