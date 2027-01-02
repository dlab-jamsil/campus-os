import { ReportEvidence } from "./ReportEvidence";
import { ReportMessageDialog } from "./ReportMessageDialog";
import { useEffect, useRef, useState } from "react";
import type { FeedbackTarget } from "../../entities/feedback/api/feedback-mapper";
import type { PortfolioWork } from "../../entities/portfolio/model";
import { portalReportPhaseLabels, reportSectionLabels, type FeedbackSource, type PortalReport, type PortalReportAccess, type ReportContent, type SectionReport } from "../../entities/portal-report/models";
import { reportStatusLabels } from "../../entities/portal-report/report-status";
import type { ReportPhase } from "../../entities/report-template/models";
import { isApiError } from "../../shared/api/api-error";
import { reportRequestError } from "../../entities/portal-report/block-content";
import { LegacyReplacedPanel } from "./LegacyReplacedPanel";
import { publishBlockReason } from "./report-publish-rules";
import { ReportReviewNotice } from "./ReportReviewNotice";
import type { ReviewSlot } from "./review/review-slot";
import { FormField, TextareaControl, TextInput } from "../../shared/ui/FormControls";
import { Modal } from "../../shared/ui/Modal";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import styles from "./PortalReportEditor.module.css";

const empty: ReportContent = { sections: { learning: "", growth: "", nextGoal: "" }, attendanceReference: null, approvedWorkIds: [] };
const phaseNames = { BEGINNING: "학기 초", MIDDLE: "학기 중", ENDING: "학기 마무리" };
type Props = { target: FeedbackTarget; phase: ReportPhase; initialReport: SectionReport | null; access: PortalReportAccess; canReview: boolean; onPending: (pending: boolean) => void; onSchemaChanged: () => void; renderReview?: ReviewSlot };
/** The three fixed sections (contentSchema 1). Template-based reports open in ReportBlockEditor. */
export function PortalReportEditor({ target, phase, initialReport, access, canReview, onPending, onSchemaChanged, renderReview }: Props) {
  const [messageOpen, setMessageOpen] = useState(false);
  const [report, setReportState] = useState<SectionReport | null>(initialReport), [content, setContent] = useState<ReportContent>(initialReport?.content ?? empty);
  // A template-based report created elsewhere replaces this format; keep the input until the writer copies it.
  const [replaced, setReplaced] = useState(false);
  const setReport = (value: PortalReport | null) => { if (value && value.contentSchema !== 1) { setReplaced(true); setConflict(false); return false; } setReportState(value); return true; };
  const [requestBusy, setBusy] = useState(false), [reviewBusy, setReviewBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [works, setWorks] = useState<PortfolioWork[]>([]), [worksError, setWorksError] = useState(false);
  const [sources, setSources] = useState<FeedbackSource[] | null>(null), [importing, setImporting] = useState<FeedbackSource | null>(null);
  const [conflictReady, setConflictReady] = useState(false);
  const [conflict, setConflict] = useState(false);
  const scope = { enrollmentId: target.enrollmentId, semesterId: target.semester.id, studentId: target.student.id, phase };
  const dirty = JSON.stringify(content) !== JSON.stringify(report?.content ?? empty);
  useUnsavedChanges(dirty);
  // A review command (and its 409 reload) locks the inputs too, so a late answer never lands on text typed meanwhile.
  const busy = requestBusy || reviewBusy;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const conflictHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (conflict) { conflictHeading.current?.scrollIntoView?.({ block: "start" }); conflictHeading.current?.focus({ preventScroll: true }); } }, [conflict]);
  useEffect(() => { onPending(busy); return () => onPending(false); }, [busy, onPending]);
  useEffect(() => {
    let active = true;
    access.works(scope).then(value => { if (active) { setWorks(value); setWorksError(false); } }).catch(() => { if (active) setWorksError(true); });
    return () => { active = false; };
  }, [access, target.enrollmentId, target.semester.id, target.student.id]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(""); setNotice("");
    try { await action(); } catch (cause) {
      const failure = reportRequestError(cause);
      if (failure.code === "PORTAL_REPORT_REVIEW_REQUIRED" || failure.code === "PORTAL_REPORT_INVALID_STATUS") {
        setError(failure.message);
        try { setReport(await access.load(scope)); } catch { /* the status shown may be stale; the message already explains why */ }
      } else if (isApiError(cause) && cause.status === 409) {
        setConflict(true); setConflictReady(false);
        try {
          if (setReport(await access.load(scope))) { setConflictReady(true); setError("다른 곳에서 변경한 최신 리포트를 불러왔습니다. 입력 내용은 보존했습니다. 아래에서 사용할 내용을 선택해 주세요."); }
          else setError("세 칸 내용은 저장하지 않았어요. 아래에서 작성한 내용을 복사해 주세요.");
        } catch { setError("최신 리포트를 읽지 못했습니다. 입력을 보관한 뒤 다시 불러와 주세요."); }
      } else if (isApiError(cause) && cause.status === 422) {
        setContent(value => ({ ...value, approvedWorkIds: [] }));
        setError("출결 기간과 작품을 확인해 주세요. 작품 선택을 해제했습니다. 승인된 작품을 다시 선택해 주세요.");
        try { setWorks(await access.works(scope)); setWorksError(false); } catch { setWorksError(true); }
      } else setError("요청을 완료하지 못했습니다. 입력은 유지됩니다. 저장·공개 상태를 확인한 뒤 다시 시도해 주세요.");
    } finally { setBusy(false); }
  };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const lastDate = target.semester.endDate && target.semester.endDate < today ? target.semester.endDate : today;
  const valid = Object.values(content.sections).every(value => value.trim().length > 0 && value.length <= 1000)
    && (!content.attendanceReference || (!!content.attendanceReference.from && !!content.attendanceReference.through && content.attendanceReference.from <= content.attendanceReference.through && content.attendanceReference.from >= target.semester.startDate && content.attendanceReference.through <= lastDate))
    && content.approvedWorkIds.length <= 20;
  const publishBlock = publishBlockReason(report, { dirty });
  const review = report && renderReview?.({ report, dirty, disabled: busy || replaced || conflict, lock: setReviewBusy, adopt: (latest, tone, message) => {
    if (latest && setReport(latest) && latest.contentSchema === 1 && !dirtyRef.current) setContent(latest.content);
    setNotice(tone === "notice" ? message : ""); setError(tone === "error" ? message : "");
  } });
  const applySource = (source: FeedbackSource) => { setContent(value => ({ ...value, sections: { ...value.sections, learning: source.body } })); setImporting(null); setSources(null); setNotice("피드백을 학습 구획에 불러왔습니다. 성장과 다음 방향을 작성해 주세요."); };
  return <article className={`section-panel ${styles.editor}`} aria-busy={busy}>
    {report?.published && <button type="button" className="ghost-button" disabled={busy} onClick={() => setMessageOpen(true)}>리포트 보내기</button>}
    {messageOpen && report?.published && <ReportMessageDialog key={`${scope.enrollmentId}:${scope.semesterId}`} scope={scope} studentName={target.student.name} access={access.messages} canIssue={canReview} onClose={() => setMessageOpen(false)} />}
    <header><p className={styles.meta}>{portalReportPhaseLabels[phase]} · 기존 세 칸 형식</p><h2>{target.student.name} · 포털 리포트</h2><p>{target.semester.name} · {target.course.name} · 담당 {target.instructor?.name ?? "미배정"}</p></header>
    <p className={styles.notice}>학부모 포털에 공개하는 리포트예요. 공개해도 문자는 보내지 않아요. 보호자에게는 리포트 안내 탭에서 알려 주세요.</p>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {report && <ReportReviewNotice report={report} />}
    {replaced && <LegacyReplacedPanel sections={content.sections} onOpen={onSchemaChanged} />}
    {review?.history}
    <>
      <div className={styles.actions}><span className={styles.status}>{reportStatusLabels[report?.status ?? "DRAFT"]}</span>{report && <span className={styles.meta}>작성 {report.authorName}</span>}<button className="ghost-button" type="button" disabled={busy} onClick={() => void run(async () => { setSources(await access.sources(scope)); })}>피드백 불러오기</button>
        <ReportEvidence scope={scope} load={access.learningEvidence} label={reportSectionLabels.learning} text={content.sections.learning} limit={1000}
          disabled={busy || replaced || conflict} onChange={learning => setContent(value => ({ ...value, sections: { ...value.sections, learning } }))} />
      </div>
      {report?.published && report.status !== "PUBLISHED" && <p>기존 공개본은 유지됩니다. 수정본은 다시 공개해야 학부모에게 보입니다.</p>}
      {conflict && <section className={styles.notice}><h3 ref={conflictHeading} tabIndex={-1}>최신 작성본 확인</h3>{!conflictReady && <button type="button" className="ghost-button" disabled={busy} onClick={() => void run(async () => { setReport(await access.load(scope)); setConflictReady(true); })}>최신 작성본 다시 불러오기</button>}{report && Object.entries(reportSectionLabels).map(([key, label]) => <p key={key}><strong>{label}</strong> {report.content.sections[key as keyof typeof reportSectionLabels]}</p>)}<div className={styles.actions}><button type="button" className="ghost-button" disabled={busy || !conflictReady} onClick={() => { setContent(report?.content ?? empty); setConflict(false); }}>최신 내용 사용</button><button type="button" className="ghost-button" disabled={busy || !conflictReady} onClick={() => setConflict(false)}>내 입력으로 계속 작성</button></div></section>}
      <fieldset disabled={busy || replaced} className={styles.fields}>
        <legend className={styles.legend}>리포트 내용 · 모든 구획 필수</legend>
        {(Object.keys(reportSectionLabels) as Array<keyof typeof reportSectionLabels>).map(key => <FormField key={key} label={`${reportSectionLabels[key]} (필수)`}><TextareaControl aria-label={`${reportSectionLabels[key]} (필수)`} rows={5} value={content.sections[key]} onChange={event => setContent(value => ({ ...value, sections: { ...value.sections, [key]: event.target.value } }))} /><small data-invalid={content.sections[key].length > 1000}>{content.sections[key].length}/1,000자</small></FormField>)}
        <section><h3>출결 기간</h3><p className={styles.meta}>학기 안에서 오늘까지의 기간을 선택하면 공개할 때 출결이 집계됩니다.</p><label className={styles.check}><input type="checkbox" checked={!!content.attendanceReference} onChange={event => setContent(value => ({ ...value, attendanceReference: event.target.checked ? { from: "", through: "" } : null }))} />출결 요약 포함</label>{content.attendanceReference && <div className={styles.dates}><FormField label="출결 시작일"><TextInput type="date" min={target.semester.startDate} max={lastDate} value={content.attendanceReference.from} onChange={event => setContent(value => ({ ...value, attendanceReference: { from: event.target.value, through: value.attendanceReference?.through ?? "" } }))} /></FormField><FormField label="출결 종료일"><TextInput type="date" min={target.semester.startDate} max={lastDate} value={content.attendanceReference.through} onChange={event => setContent(value => ({ ...value, attendanceReference: { through: event.target.value, from: value.attendanceReference?.from ?? "" } }))} /></FormField></div>}</section>
        <section><h3>승인 작품 · {content.approvedWorkIds.length}/20개</h3><p className={styles.meta}>이 학생의 승인된 작품만 선택할 수 있습니다.</p>{worksError ? <><p role="alert">작품을 불러오지 못했습니다.</p><button type="button" className="ghost-button" onClick={() => void run(async () => { setWorks(await access.works(scope)); setWorksError(false); })}>작품 다시 불러오기</button></> : works.length ? works.map(work => <label className={styles.check} key={work.id}><input type="checkbox" checked={content.approvedWorkIds.includes(work.id)} disabled={!content.approvedWorkIds.includes(work.id) && content.approvedWorkIds.length >= 20} onChange={event => setContent(value => ({ ...value, approvedWorkIds: event.target.checked ? [...value.approvedWorkIds, work.id] : value.approvedWorkIds.filter(id => id !== work.id) }))} /><span>{work.title}<small>{work.courseName}</small></span></label>) : <p>승인된 작품이 없습니다.</p>}</section>
      </fieldset>
      <div className={styles.actions}><button type="button" className="primary-button" disabled={busy || replaced || !valid || conflict || (!dirty && !!report)} onClick={() => void run(async () => { const saved = await access.save(scope, content, report?.version ?? null); setReport(saved); if (saved.contentSchema === 1) setContent(saved.content); setNotice("리포트를 저장했습니다. 아직 수정본을 공개하지 않았습니다."); })}>리포트 저장</button><button type="button" className="primary-button" disabled={busy || replaced || conflict || !!publishBlock} onClick={() => void run(async () => { setReport(await access.act(scope, "publish", report!.version)); setNotice("학부모 포털에 공개했습니다. 문자는 발송하지 않았습니다."); })}>포털에 공개</button>{review?.actions}</div>
      <p className={styles.meta}>{publishBlock && report ? publishBlock : `세 구획을 각각 1~1,000자로 작성해 저장한 뒤 공개할 수 있습니다.${report?.reviewRequired ? "" : " 관리자 검토 없이 작성자가 바로 공개할 수 있습니다."}`}</p>
    </>
    {sources && <Modal title="피드백 불러오기" onClose={() => setSources(null)}><p>같은 수강·학기의 피드백을 학습 구획으로 불러옵니다.</p>{sources.length ? sources.map(source => <div key={source.phase}><h3>{phaseNames[source.phase]}</h3><p className={styles.preview}>{source.body}</p><button type="button" className="ghost-button" onClick={() => content.sections.learning ? setImporting(source) : applySource(source)}>{phaseNames[source.phase]} 불러오기</button></div>) : <p>불러올 피드백이 없습니다.</p>}</Modal>}
    {importing && <Modal title="학습 내용을 덮어쓸까요?" onClose={() => setImporting(null)}><p>현재 학습 구획의 내용을 선택한 피드백으로 바꿉니다. 성장과 다음 방향은 유지됩니다.</p><div className={styles.actions}><button className="ghost-button" type="button" onClick={() => setImporting(null)}>취소</button><button className="primary-button" type="button" onClick={() => applySource(importing)}>덮어쓰기</button></div></Modal>}
  </article>;
}
