import { useState, type ReactNode } from "react";
import type { FeedbackTarget } from "../../../entities/feedback/api/feedback-mapper";
import type { EditorBlock, ReportPeriod } from "../../../entities/portal-report/block-models";
import { portalReportStatusLabels, type BlockReport, type PortalReportAccess, type PortalReportStatus } from "../../../entities/portal-report/models";
import { reportBlockTypeInfo, reportPhaseLabels } from "../../../entities/report-template/config";
import type { ReportPhase, ReportTemplateSection } from "../../../entities/report-template/models";
import { StatusBadge, type StatusTone } from "../../../shared/ui/StatusBadge";
import { ReportMessageDialog } from "../ReportMessageDialog";
import { ReportBlockFrame } from "./ReportBlockFrame";
import { ReportBlockInput } from "./ReportBlockInput";
import { ReportConflictPanel } from "./ReportConflictPanel";
import { ReportPeriodPanel } from "./ReportPeriodPanel";
import { useReportBlockDraft } from "./useReportBlockDraft";
import styles from "./ReportBlockEditor.module.css";

const statusTones: Record<PortalReportStatus, StatusTone> = { DRAFT: "progress", SUBMITTED: "progress", CHANGES_REQUESTED: "action", REVIEWED: "done", PUBLISHED: "done" };

type Props = {
  target: FeedbackTarget;
  phase: ReportPhase;
  initialReport: BlockReport;
  access: PortalReportAccess;
  canIssueLinks: boolean;
  onPending: (pending: boolean) => void;
  onSchemaChanged: () => void;
  /** Slot for the block-level draft assistant (P2). Omitted, so no button renders yet. */
  renderAssist?: (block: EditorBlock, section: ReportTemplateSection | undefined) => ReactNode;
};

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Template-based report (contentSchema 2): one input per template section, suggestions with reasons, explicit save. */
export function ReportBlockEditor({ target, phase, initialReport, access, canIssueLinks, onPending, onSchemaChanged, renderAssist }: Props) {
  const scope = { enrollmentId: target.enrollmentId, semesterId: target.semester.id, studentId: target.student.id, phase };
  const lastDate = target.semester.endDate && target.semester.endDate < today() ? target.semester.endDate : today();
  const defaultPeriod: ReportPeriod = { from: target.semester.startDate, through: lastDate };
  const draft = useReportBlockDraft({ scope, access, initial: initialReport, defaultPeriod, onPending, onSchemaChanged });
  const { report, blocks, busy, dirty, conflict, fieldErrors } = draft;
  const [messageOpen, setMessageOpen] = useState(false);
  const document = report.document, sections = document.templateSchema.sections;
  const sectionOf = (key: string) => sections.find(section => section.key === key);
  const labelOf = (key: string) => { const section = sectionOf(key); return section?.label || (section?.type ? reportBlockTypeInfo[section.type].label : key); };
  const rejected = report.status === "CHANGES_REQUESTED";
  const publishBlock = dirty ? "저장한 뒤 공개할 수 있어요."
    : rejected ? "반려된 리포트는 내용을 고쳐 저장한 뒤 공개할 수 있어요."
      : report.reviewRequired && report.status !== "REVIEWED" && report.status !== "PUBLISHED" ? "이 유형은 관리자 검토를 마친 뒤 공개할 수 있어요."
        : report.status === "PUBLISHED" ? "지금 내용이 공개되어 있어요." : "";

  return <article className={`section-panel ${styles.editor}`} aria-busy={busy} aria-labelledby="report-editor-title">
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <h2 id="report-editor-title">{target.student.name} · {reportPhaseLabels[phase]} 리포트</h2>
        <StatusBadge status={portalReportStatusLabels[report.status]} tone={statusTones[report.status]} />
      </div>
      <p className={styles.meta}>{target.semester.name} · {target.course.name} · 담당 {target.instructor?.name ?? "미배정"} · 작성 {report.authorName}</p>
      <p className={styles.meta}>양식 {document.templateName} {document.templateRevision}판{document.goalPlanRevision ? ` · 학기 학습 목표 ${document.goalPlanRevision}차 확정본` : ""}</p>
    </header>
    {report.reviewComment && <section className={styles.review} data-tone={rejected ? "rejected" : "comment"} aria-labelledby="report-review-title">
      <h3 id="report-review-title">{rejected ? "반려 사유" : "마지막 검토 의견"}</h3>
      <p>{report.reviewComment}</p>
      {rejected && <p className={styles.meta}>내용을 고쳐 저장하면 다시 작성 중 상태가 돼요.</p>}
    </section>}
    {report.published && report.status !== "PUBLISHED" && <p className={styles.notice}>기존 공개본은 그대로 보여요. 수정본은 다시 공개해야 학부모에게 보여요.</p>}
    {draft.error && <p className={styles.alert} role="alert">{draft.error}</p>}
    {draft.notice && <p className={styles.status} role="status">{draft.notice}</p>}
    {conflict && <ReportConflictPanel mine={conflict.mine} latest={document} labelOf={labelOf} disabled={busy} onResolve={draft.resolveConflict} />}
    <ReportPeriodPanel period={draft.period} min={target.semester.startDate} max={lastDate} computedAt={document.metrics?.computedAt ?? null} error={fieldErrors.find(item => item.scope === "period")} disabled={busy || !!conflict} onChange={draft.setPeriod} onRefresh={draft.refresh} />
    {fieldErrors.filter(item => item.scope === "report").map((item, i) => <p key={i} className={styles.fieldError}>{item.message}</p>)}
    <div className={styles.blocks}>{blocks.map((block, index) => {
      const section = sectionOf(block.key), errors = fieldErrors.filter(item => item.blockIndex === index);
      const invalid = (field: string) => errors.some(item => item.field === field || (field !== "" && item.field.startsWith(`${field}.`)));
      return <ReportBlockFrame key={block.key} index={index} section={section} label={labelOf(block.key)} hidden={block.hidden} disabled={busy || !!conflict} errors={errors} assist={renderAssist?.(block, section)} onHiddenChange={hidden => draft.update(index, { ...block, hidden })}>
        <ReportBlockInput block={block} section={section} document={document} label={labelOf(block.key)} disabled={busy || !!conflict} invalid={invalid} onChange={next => draft.update(index, next)} />
      </ReportBlockFrame>;
    })}</div>
    <footer className={styles.footer} data-report-footer>
      <div className={styles.actions}>
        <button type="button" className="primary-button" disabled={busy || !!conflict || !dirty} onClick={draft.save}>리포트 저장</button>
        <button type="button" className="ghost-button" disabled={busy || !!conflict || !!publishBlock} onClick={draft.publish}>포털에 공개</button>
        {report.published && <button type="button" className="ghost-button" disabled={busy} onClick={() => setMessageOpen(true)}>리포트 보내기</button>}
      </div>
      <p className={styles.meta}>{publishBlock || "공개하면 학부모 포털에 보여요. 문자는 보내지 않아요."}</p>
    </footer>
    {messageOpen && report.published && <ReportMessageDialog key={`${scope.enrollmentId}:${scope.semesterId}:${phase}`} scope={scope} studentName={target.student.name} access={access.messages} canIssue={canIssueLinks} onClose={() => setMessageOpen(false)} />}
  </article>;
}
