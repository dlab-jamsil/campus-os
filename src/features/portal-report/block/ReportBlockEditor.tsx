import { ReportEvidence } from "../ReportEvidence";
import { useState, type ReactNode } from "react";
import type { FeedbackTarget } from "../../../entities/feedback/api/feedback-mapper";
import type { ReportAssistSlot, ReportPeriod } from "../../../entities/portal-report/block-models";
import { portalReportPhaseLabels, type BlockReport, type PortalReportAccess } from "../../../entities/portal-report/models";
import { reportStatusBadge } from "../../../entities/portal-report/report-status";
import { reportBlockTypeInfo } from "../../../entities/report-template/config";
import type { ReportPhase } from "../../../entities/report-template/models";
import { blockHasMaskToken, reportTextLimit } from "../../../entities/portal-report/block-content";
import { StatusBadge } from "../../../shared/ui/StatusBadge";
import { useConfirmation } from "../../../shared/ui/useConfirmation";
import { ReportMessageDialog } from "../ReportMessageDialog";
import { publishBlockReason } from "../report-publish-rules";
import { ReportReviewNotice } from "../ReportReviewNotice";
import type { ReviewSlot } from "../review/review-slot";
import { fieldFeedback } from "./BlockField";
import { ReportBlockFrame } from "./ReportBlockFrame";
import { ReportBlockInput } from "./ReportBlockInput";
import { ReportConflictPanel } from "./ReportConflictPanel";
import { ReportPeriodPanel } from "./ReportPeriodPanel";
import { useReportBlockDraft } from "./useReportBlockDraft";
import styles from "./ReportBlockEditor.module.css";


type Props = {
  target: FeedbackTarget;
  phase: ReportPhase;
  initialReport: BlockReport;
  access: PortalReportAccess;
  canIssueLinks: boolean;
  onPending: (pending: boolean) => void;
  onSchemaChanged: () => void;
  /** Block-level draft assistant composed by the page. Omitted, so no assistant renders. */
  renderAssist?: (slot: ReportAssistSlot) => ReactNode;
  /** Review actions for the footer and the status history (FE-8). */
  renderReview?: ReviewSlot;
};

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Template-based report (contentSchema 2): one input per template section, suggestions with reasons, explicit save. */
export function ReportBlockEditor({ target, phase, initialReport, access, canIssueLinks, onPending, onSchemaChanged, renderAssist, renderReview }: Props) {
  const scope = { enrollmentId: target.enrollmentId, semesterId: target.semester.id, studentId: target.student.id, phase };
  const lastDate = target.semester.endDate && target.semester.endDate < today() ? target.semester.endDate : today();
  const defaultPeriod: ReportPeriod = { from: target.semester.startDate, through: lastDate };
  const draft = useReportBlockDraft({ scope, access, initial: initialReport, defaultPeriod, onPending, onSchemaChanged });
  const { report, blocks, busy, dirty, conflict, fieldErrors } = draft;
  const [messageOpen, setMessageOpen] = useState(false);
  const document = report.document, sections = document.templateSchema.sections;
  const sectionOf = (key: string) => sections.find(section => section.key === key);
  const labelOf = (key: string) => { const section = sectionOf(key); return section?.label || (section?.type ? reportBlockTypeInfo[section.type].label : key); };
  const applied = document.period;
  // Without an applied period the server uses the default one, so compare against what the inputs started with.
  const baseline = applied ?? defaultPeriod;
  const periodPending = draft.period.from !== baseline.from || draft.period.through !== baseline.through;
  // 가림 표식([다른 학생] 등)이 남은 블록은 보호자에게 공개하지 않는다. 저장은 확인을 받고 허용한다.
  const maskedLabels = blocks.filter(blockHasMaskToken).map(block => labelOf(block.key));
  const publishBlock = publishBlockReason(report, { dirty, periodPending, maskedLabels });
  const confirm = useConfirmation();
  const save = async () => {
    if (maskedLabels.length && !await confirm({
      title: "가림 표시가 남아 있어요",
      description: `${maskedLabels.join(", ")}에 [다른 학생] 같은 가림 표시가 있어요. 그대로 저장할 수 있지만 고치기 전에는 공개할 수 없어요.`,
      confirmLabel: "그대로 저장", cancelLabel: "고치기", destructive: false,
    })) return;
    draft.save();
  };
  const review = renderReview?.({ report, dirty, disabled: busy || !!conflict, adopt: draft.adopt, lock: draft.lockForReview });

  return <article className={`section-panel ${styles.editor}`} aria-busy={busy} aria-labelledby="report-editor-title">
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <h2 id="report-editor-title">{target.student.name} · {portalReportPhaseLabels[phase]} 리포트</h2>
        <StatusBadge {...reportStatusBadge(report.status)} />
      </div>
      <p className={styles.meta}>{target.semester.name} · {target.course.name} · 담당 {target.instructor?.name ?? "미배정"} · 작성 {report.authorName}</p>
      <p className={styles.meta}>양식 {document.templateName} {document.templateRevision}판{document.goalPlanRevision ? ` · 학기 학습 목표 ${document.goalPlanRevision}차 확정본` : ""}</p>
    </header>
    <ReportReviewNotice report={report} />
    {report.published && report.status !== "PUBLISHED" && <p className={styles.notice}>기존 공개본은 그대로 보여요. 수정본은 다시 공개해야 학부모에게 보여요.</p>}
    {draft.error && <p className={styles.alert} role="alert">{draft.error}</p>}
    {draft.notice && <p className={styles.status} role="status">{draft.notice}</p>}
    {conflict && <ReportConflictPanel mine={conflict.mine} minePeriod={conflict.period} latest={document} labelOf={labelOf} disabled={busy} onResolve={draft.resolveConflict} />}
    {review?.history}
    <ReportPeriodPanel period={draft.period} applied={applied} pending={periodPending} min={target.semester.startDate} max={lastDate} computedAt={document.metrics?.computedAt ?? null} error={fieldErrors.find(item => item.scope === "period")} disabled={busy || !!conflict} onChange={draft.setPeriod} onRefresh={draft.refresh} />
    {fieldErrors.filter(item => item.scope === "report").map((item, i) => <p key={i} className={styles.fieldError}>{item.message}</p>)}
    <div className={styles.blocks}>{blocks.map((block, index) => {
      const section = sectionOf(block.key), errors = fieldErrors.filter(item => item.blockIndex === index);
      return <ReportBlockFrame key={block.key} index={index} section={section} label={labelOf(block.key)} hidden={block.hidden} disabled={busy || !!conflict} errors={errors} masked={blockHasMaskToken(block)} assist={renderAssist?.({ block, section, label: labelOf(block.key), scope: { enrollmentId: scope.enrollmentId, semesterId: scope.semesterId, phase }, disabled: busy || !!conflict, version: report.version, apply: next => draft.update(index, next) })} onHiddenChange={hidden => draft.update(index, { ...block, hidden })}>
        <ReportBlockInput block={block} section={section} document={document} label={labelOf(block.key)} disabled={busy || !!conflict} field={fieldFeedback(index, errors)} onChange={next => draft.update(index, next)}
          evidence={block.hidden ? undefined : { scope, load: access.learningEvidence }} />
        {block.type === "TEXT" && !block.hidden && <ReportEvidence scope={scope} load={access.learningEvidence} label={labelOf(block.key)} text={block.value.text}
          limit={section?.config.maxLength ?? reportTextLimit} disabled={busy || !!conflict} onChange={text => draft.update(index, { ...block, value: { text } })} />}
      </ReportBlockFrame>;
    })}</div>
    <footer className={styles.footer} data-report-footer>
      <div className={styles.actions}>
        <button type="button" className="primary-button" disabled={busy || !!conflict || !dirty} onClick={() => void save()}>리포트 저장</button>
        <button type="button" className="ghost-button" disabled={busy || !!conflict || !!publishBlock} aria-describedby="report-footer-note" onClick={draft.publish}>포털에 공개</button>
        {review?.actions}
        {report.published && <button type="button" className="ghost-button" disabled={busy} onClick={() => setMessageOpen(true)}>리포트 보내기</button>}
      </div>
      <p className={`${styles.meta} ${styles.footerNote}`} id="report-footer-note">{conflict ? "최신 작성본과 비교한 뒤 계속할 수 있어요." : publishBlock || "공개하면 학부모 포털에 보여요. 문자는 보내지 않아요."}</p>
    </footer>
    {messageOpen && report.published && <ReportMessageDialog key={`${scope.enrollmentId}:${scope.semesterId}:${phase}`} scope={scope} studentName={target.student.name} access={access.messages} canIssue={canIssueLinks} onClose={() => setMessageOpen(false)} />}
  </article>;
}
