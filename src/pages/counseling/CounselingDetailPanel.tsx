import { getKoreaDateTimeParts, formatKoreaShortDate } from "../../shared/lib/korea-date";
import { X, Pencil, MoreHorizontal } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useContext, useEffect, useState } from "react";
import type { CounselingResult, CounselingContactInput, CounselingDetail, CounselingLead, LeadStatus } from "../../entities/counseling/api/counseling-repository";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { FormField, SelectControl, TextInput, TextareaControl } from "../../shared/ui/FormControls";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { counselingFitLabels, counselingStatuses, counselingStatusLabels, formatCounselingDate } from "./counseling-view";
import { guardianRole } from "../../entities/guardian/guardian-display";
import styles from "./CounselingDetailPanel.module.css";

export function CounselingDetailPanel({ matchesFilter, onEdit, courseOptions, classOptions, detail, onSaveResult, onChangeStatus, onCompleteContact, onRevealPhone, onConvert, onSaveMemo }: {
  matchesFilter: (lead: CounselingLead) => boolean;
  onEdit: () => void;
  courseOptions: Array<{ id: number; label: string }>;
  classOptions: Array<{ id: number; label: string; description?: string }>;
  detail: CounselingDetail;
  onSaveResult: (result: CounselingResult) => Promise<unknown>;
  onChangeStatus: (input: { status: LeadStatus; nextContactAt: string | null }) => Promise<unknown>;
  onRevealPhone: (leadId: number) => Promise<string>;
  onCompleteContact: (input: CounselingContactInput) => Promise<unknown>;
  onConvert: (classId: number) => Promise<unknown>;
  onSaveMemo: (memo: string) => Promise<unknown>;
}) {
  const [more, setMore] = useState(false);
  const deletion = useContext(DeletionContext);
  const feedback = useActionFeedback();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [contact, setContact] = useState<Partial<CounselingContactInput>>({});
  const today = getKoreaDateTimeParts().date;
  const contactDate = contact.occurredAt ?? today;
  const [memoDraft, setMemoDraft] = useState("");
  const [draft, setDraft] = useState<Partial<CounselingResult>>({});
  const { lead } = detail;
  const result: CounselingResult = {
    recommendedCourseId: lead.recommendedCourseId, fit: lead.fit, recommendationNote: lead.recommendationNote, ...draft,
  };
  const resultChanged = result.recommendedCourseId !== lead.recommendedCourseId || result.fit !== lead.fit || result.recommendationNote !== lead.recommendationNote;
  const [conversionClassId, setConversionClassId] = useState("");

  useEffect(() => {
    setConversionClassId("");
  }, [detail.lead.leadId]);

  const { confirmDiscard, rememberField } = useUnsavedChanges(editing && (!!memoDraft.trim() || resultChanged || Object.keys(contact).length > 0));
  const run = async (action: () => Promise<unknown>) => { if (pending) return; setPending(true); try { await feedback.run(action); } finally { setPending(false); } };
  const runChange = (patch: Partial<CounselingLead>, action: () => Promise<unknown>) => {
    if (matchesFilter({ ...detail.lead, ...patch })) void run(action);
    else confirmDiscard(() => void run(action));
  };
  const logs = [
    ...detail.notes.map((note) => ({ id: `n-${note.noteId}`, at: note.recordedAt, text: `${note.authorName} · ${note.content}` })),
    ...detail.contacts.map((contact) => ({ id: `c-${contact.contactId}`, at: contact.occurredAt, dateOnly: !!contact.purpose, text: `${contact.authorName} · ${contact.purpose
      ? (contact.purpose === "TRIAL_GUIDE" ? "체험 안내" : "상담 후 연락") + (contact.type === "SMS" ? " 문자" : " 전화")
      : contact.outcome === "CONNECTED" ? "통화 완료" : contact.outcome}${contact.content ? ` · ${contact.content}` : ""}` })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <article onChange={feedback.clear} className={`section-panel ${styles.panel}`} data-testid="counseling-detail">
      <div className={styles.editHeading}>
        <h3>{detail.lead.studentName}{editing && " 상담 수정"}</h3>
        <IconButton label={editing ? "편집 닫기" : "상담 수정"} disabled={pending} onClick={() => {
          if (editing) confirmDiscard(() => {
            setContact({});
            setMemoDraft("");
            setDraft({});
            setConversionClassId("");
            setEditing(false);
          });
          else { setMore(false); onEdit(); setEditing(true); }
        }}>{editing ? <X aria-hidden="true" size={17} /> : <Pencil aria-hidden="true" size={17} />}</IconButton>
        {!editing && deletion?.canDelete && <IconButton label="상담 더보기" aria-expanded={more} onClick={() => setMore(!more)}>
          <MoreHorizontal aria-hidden="true" size={17} />
        </IconButton>}
      </div>
      {more && <PermanentDeleteButton input={{ target: "consultationLead", id: detail.lead.leadId }} name={detail.lead.studentName} impact="잘못 등록한 상담 대상을 삭제합니다. 상담·연락·열람·학생 전환 이력이 있으면 삭제할 수 없습니다." />}
      {feedback.notice}
      <dl className={styles.profile}>
        <div><dt>상태</dt><dd>{counselingStatusLabels[lead.status]}</dd></div>
        <div><dt>학년</dt><dd>{lead.grade ?? "미정"}</dd></div>
        <div><dt>문의 당시 추천 수업</dt><dd>{lead.interestedCourseName ?? "미정"}</dd></div>
        <div><dt>상담 후 추천 수업</dt><dd>{lead.recommendedCourseName ?? "미정"}</dd></div>
        <div><dt>희망 시간</dt><dd>{lead.preferredSchedule ?? "미정"}</dd></div>
        <div><dt>체험 수업 일시</dt><dd>{formatCounselingDate(lead.trialClassAt)}</dd></div>
        <div><dt>문의 경로</dt><dd>{lead.source ?? "미정"}</dd></div>
        <div><dt>상담 후 연락</dt><dd>{lead.lastFollowUpContact ? formatKoreaShortDate(lead.lastFollowUpContact.occurredAt) : "기록 없음"}</dd></div>
      </dl>
      {lead.codingExperience && <section className={styles.detailBlock}><strong>코딩 경험</strong><p>{lead.codingExperience}</p></section>}

      <section className={styles.contactCard} aria-label="보호자 정보">
        <div><span>보호자</span><strong>{guardianRole({ relationship: detail.lead.guardianRelationship })}</strong>{detail.lead.maskedPhone
          ? <ContactPhone key={detail.lead.maskedPhone} masked={detail.lead.maskedPhone} load={() => onRevealPhone(detail.lead.leadId)} />
          : <em>익명화됨</em>}</div>
        <StatusBadge status={detail.lead.fit ? counselingFitLabels[detail.lead.fit] : "미정"} />
      </section>
      {!editing && lead.recommendationNote && <section className={styles.detailBlock}><strong>추천 사유</strong><p>{lead.recommendationNote}</p></section>}
      <section className={styles.log}><strong>진행 기록</strong><div>{logs.map((log) => <span key={log.id}>{"dateOnly" in log && log.dateOnly ? formatKoreaShortDate(log.at) : formatCounselingDate(log.at)} · {log.text}</span>)}</div></section>

      {editing && <fieldset onFocusCapture={rememberField} className={styles.editor} disabled={pending}><legend className={styles.editorLegend}>상담 편집</legend>
      <form className={styles.actionSection} aria-label="연락 기록" onSubmit={event => {
        event.preventDefault();
        const { type, purpose } = contact;
        if (!type || !purpose) return;
        const occurredAt = contactDate === getKoreaDateTimeParts().date
          ? new Date().toISOString() : new Date(contactDate + "T00:00:00+09:00").toISOString();
        void run(async () => { await onCompleteContact({ type, purpose, occurredAt }); setContact({}); });
      }}>
        <h4>연락 기록</h4>
        <div className={styles.managementGrid}>
          <FormField label="연락 목적">
            <SelectControl required value={contact.purpose ?? ""} onChange={event => setContact({ ...contact, purpose: event.target.value as CounselingContactInput["purpose"] })}>
              <option value="" disabled>선택</option><option value="TRIAL_GUIDE">체험 안내</option><option value="FOLLOW_UP">상담 후 연락</option>
            </SelectControl>
          </FormField>
          <FormField label="연락 방법">
            <SelectControl required value={contact.type ?? ""} onChange={event => setContact({ ...contact, type: event.target.value as CounselingContactInput["type"] })}>
              <option value="" disabled>선택</option><option value="SMS">문자</option><option value="PHONE">전화</option>
            </SelectControl>
          </FormField>
          <FormField label="연락한 날짜" className={styles.fullField}>
            <TextInput required type="date" max={today} value={contactDate} onChange={event => setContact({ ...contact, occurredAt: event.target.value })} />
          </FormField>
        </div>
        <button className="primary-button" type="submit" disabled={!contact.type || !contact.purpose || !contactDate}>연락 기록 저장</button>
      </form>

      <section className={styles.actionSection} aria-labelledby="counseling-result-heading">
        <h4 id="counseling-result-heading">상담 결과</h4>
        <div className={styles.managementGrid}>
          <FormField label="추천 수업">
            <SelectControl value={result.recommendedCourseId ?? ""} onChange={event => setDraft({ ...draft, recommendedCourseId: Number(event.target.value) || null })}>
              <option value="">미정</option>
              {lead.recommendedCourseId !== null && !courseOptions.some(course => course.id === lead.recommendedCourseId) &&
                <option value={lead.recommendedCourseId}>{lead.recommendedCourseName ?? "기존 추천 수업"}</option>}
              {courseOptions.map(course => <option key={course.id} value={course.id}>{course.label}</option>)}
            </SelectControl>
          </FormField>
          <FormField label="수업 적합도">
            <SelectControl value={result.fit ?? ""} onChange={event => setDraft({ ...draft, fit: (event.target.value || null) as CounselingLead["fit"] })}>
              <option value="">미정</option><option value="HIGH">높음</option><option value="MEDIUM">보통</option><option value="LOW">낮음</option>
            </SelectControl>
          </FormField>
        </div>
        <FormField label="추천 사유"><TextareaControl rows={2} maxLength={500} value={result.recommendationNote ?? ""} onChange={event => setDraft({ ...draft, recommendationNote: event.target.value || null })} /></FormField>
        <button className="primary-button" disabled={!resultChanged} onClick={() => void run(async () => { await onSaveResult(result); setDraft({}); })} type="button">상담 결과 저장</button>
      </section>
      <FormField className={styles.memoField} label="상담 메모">
        <TextareaControl aria-label="상담 메모 입력" onChange={(event) => setMemoDraft(event.target.value)} placeholder="상담 내용이나 다음 조치를 남기세요." rows={4} value={memoDraft} />
      </FormField>
      <div className={styles.alignEnd}><button className="primary-button" disabled={!memoDraft.trim()} onClick={() => void run(async () => { await onSaveMemo(memoDraft.trim()); setMemoDraft(""); })} type="button">메모 저장</button></div>

      <section className={styles.actionSection} aria-labelledby="counseling-conversion-heading">
        <h4 id="counseling-conversion-heading">학생 전환</h4>
        <FormField label="전환할 수업">
          <SearchableSelect ariaLabel="학생 전환 수업" disabled={detail.lead.convertedStudentId !== null} emptyText="일치하는 수업이 없습니다. 반 이름, 과정, 요일, 강사로 찾아보세요." onChange={setConversionClassId} options={classOptions.map((item) => ({ value: String(item.id), label: item.label, description: item.description }))} placeholder="반 이름, 과정, 요일, 강사로 검색" value={conversionClassId} />
        </FormField>
        <button className="primary-button" disabled={detail.lead.convertedStudentId !== null || !conversionClassId} onClick={() => runChange({ status: "CONVERTED" }, () => onConvert(Number(conversionClassId)))} type="button">{detail.lead.convertedStudentId ? "전환 완료" : "정식 학생으로 전환"}</button>
      </section>

      <section className={styles.actionSection} aria-labelledby="counseling-management-heading">
        <h4 id="counseling-management-heading">상담 관리</h4>
        <FormField label="상태"><SelectControl aria-label="상세 상담 상태" onChange={(event) => { const status = event.target.value as LeadStatus; runChange({ status }, () => onChangeStatus({ status, nextContactAt: lead.nextContactAt })); }} value={lead.status}>{counselingStatuses.filter(([value]) => value !== "FOLLOW_UP" || value === lead.status).map(([value, label]) => <option disabled={value === "FOLLOW_UP"} key={value} value={value}>{label}</option>)}</SelectControl></FormField>
      </section>
      </fieldset>}
    </article>
  );
}

function ContactPhone({ masked, load }: { masked: string; load: () => Promise<string> }) {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    if (phone) { setPhone(""); return; }
    setLoading(true);
    setError("");
    try { setPhone(await load()); }
    catch (cause) {
      setError(cause && typeof cause === "object" && "status" in cause && cause.status === 403
        ? "보호자 번호를 볼 권한이 없습니다." : "번호를 불러오지 못했습니다. 다시 시도해 주세요.");
    } finally { setLoading(false); }
  }
  return <div className={styles.phone}>
    <span aria-live="polite">{phone ? <a href={`tel:${phone}`}>{phone.replace(/^(01\d)(\d{3,4})(\d{4})$/, "$1-$2-$3")}</a> : masked}</span>
    <button className="ghost-button" disabled={loading} type="button" onClick={() => void toggle()}>
      {loading ? "불러오는 중" : phone ? "번호 가리기" : error ? "다시 시도" : "번호 보기"}
    </button>
    {error && <span role="alert">{error}</span>}
  </div>;
}
