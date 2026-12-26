import { X, Pencil, MoreHorizontal } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useContext, useEffect, useState } from "react";
import type { CounselingAssignee, CounselingDetail, CounselingLead, LeadStatus } from "../../entities/counseling/api/counseling-repository";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { FormField, SelectControl, TextareaControl, TextInput } from "../../shared/ui/FormControls";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { counselingFitLabels, counselingStatuses, counselingStatusLabels, formatCounselingDate } from "./counseling-view";
import { guardianRole } from "../../entities/guardian/guardian-display";
import styles from "./CounselingDetailPanel.module.css";

const toLocalInput = (value: string | null) => { if (!value) return ""; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const toInstant = (value: string) => value ? new Date(value).toISOString() : null;

export function CounselingDetailPanel({ matchesFilter, onEdit, assignees, classOptions, detail, onAssign, onChangeStatus, onCompleteContact, onRevealPhone, onConvert, onSaveMemo }: {
  matchesFilter: (lead: CounselingLead) => boolean;
  onEdit: () => void;
  assignees: CounselingAssignee[];
  classOptions: Array<{ id: number; label: string; description?: string }>;
  detail: CounselingDetail;
  onAssign: (id: number | null) => Promise<unknown>;
  onChangeStatus: (input: { status: LeadStatus; nextContactAt: string | null }) => Promise<unknown>;
  onRevealPhone: (leadId: number) => Promise<string>;
  onCompleteContact: () => Promise<unknown>;
  onConvert: (classId: number) => Promise<unknown>;
  onSaveMemo: (memo: string) => Promise<unknown>;
}) {
  const [more, setMore] = useState(false);
  const deletion = useContext(DeletionContext);
  const feedback = useActionFeedback();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [memoDraft, setMemoDraft] = useState("");
  const [nextContact, setNextContact] = useState("");
  const [conversionClassId, setConversionClassId] = useState("");

  useEffect(() => {
    setNextContact(toLocalInput(detail.lead.nextContactAt));
    setConversionClassId("");
  }, [detail.lead.leadId, detail.lead.nextContactAt]);

  const { confirmDiscard, rememberField } = useUnsavedChanges(editing && (!!memoDraft.trim() || nextContact !== toLocalInput(detail.lead.nextContactAt)));
  const run = async (action: () => Promise<unknown>) => { if (pending) return; setPending(true); try { await feedback.run(action); } finally { setPending(false); } };
  const runChange = (patch: Partial<CounselingLead>, action: () => Promise<unknown>) => {
    if (matchesFilter({ ...detail.lead, ...patch })) void run(action);
    else confirmDiscard(() => void run(action));
  };
  const logs = [
    ...detail.notes.map((note) => ({ id: `n-${note.noteId}`, at: note.recordedAt, text: `${note.authorName} · ${note.content}` })),
    ...detail.contacts.map((contact) => ({ id: `c-${contact.contactId}`, at: contact.occurredAt, text: `${contact.authorName} · ${contact.outcome}${contact.content ? ` · ${contact.content}` : ""}` })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <article onChange={feedback.clear} className={`section-panel ${styles.panel}`} data-testid="counseling-detail">
      <div className={styles.editHeading}>
        <h3>{detail.lead.studentName}{editing && " 상담 수정"}</h3>
        <IconButton label={editing ? "편집 닫기" : "상담 수정"} disabled={pending} onClick={() => {
          if (editing) confirmDiscard(() => {
            setMemoDraft("");
            setNextContact(toLocalInput(detail.lead.nextContactAt));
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
        <div><dt>관심 과정</dt><dd>{detail.lead.interestedCourseName ?? "미정"}</dd></div>
        <div><dt>희망 시간</dt><dd>{detail.lead.preferredSchedule ?? "미정"}</dd></div>
        <div><dt>상태</dt><dd>{counselingStatusLabels[detail.lead.status]}</dd></div>
        <div><dt>추천 배정</dt><dd>{detail.lead.recommendedCourseName ?? "미정"}</dd></div>
        <div><dt>담당</dt><dd>{detail.lead.assigneeName ?? "미배정"}</dd></div>
        <div><dt>다음 연락</dt><dd>{formatCounselingDate(detail.lead.nextContactAt)}</dd></div>
      </dl>

      <section className={styles.contactCard} aria-label="보호자 정보">
        <div><span>보호자</span><strong>{guardianRole({ relationship: detail.lead.guardianRelationship })}</strong>{detail.lead.maskedPhone
          ? <ContactPhone key={detail.lead.maskedPhone} masked={detail.lead.maskedPhone} load={() => onRevealPhone(detail.lead.leadId)} />
          : <em>익명화됨</em>}</div>
        <StatusBadge status={detail.lead.fit ? counselingFitLabels[detail.lead.fit] : "미정"} />
      </section>
      <section className={styles.detailBlock}><strong>추천·상담 메모</strong><p>{detail.lead.recommendationNote ?? "기록된 추천 메모가 없습니다."}</p></section>
      <section className={styles.log}><strong>진행 기록</strong><div>{logs.map((log) => <span key={log.id}>{formatCounselingDate(log.at)} · {log.text}</span>)}</div></section>

      {editing && <fieldset onFocusCapture={rememberField} className={styles.editor} disabled={pending}><legend className={styles.editorLegend}>상담 편집</legend>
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
        <div className={styles.managementGrid}>
          <FormField label="담당자"><SelectControl aria-label="상담 담당자" onChange={(event) => { const id = event.target.value ? Number(event.target.value) : null; runChange({ assigneeName: assignees.find(item => item.accountId === id)?.displayName ?? null }, () => onAssign(id)); }} value={detail.lead.assigneeAccountId ?? ""}><option value="">미배정</option>{assignees.map((item) => <option key={item.accountId} value={item.accountId}>{item.displayName}</option>)}</SelectControl></FormField>
          <FormField label="상태"><SelectControl aria-label="상세 상담 상태" onChange={(event) => { const status = event.target.value as LeadStatus; runChange({ status }, () => onChangeStatus({ status, nextContactAt: toInstant(nextContact) })); }} value={detail.lead.status}>{counselingStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectControl></FormField>
          <FormField className={styles.fullField} label="다음 연락"><TextInput aria-label="다음 연락 일시" onChange={(event) => setNextContact(event.target.value)} type="datetime-local" value={nextContact} /></FormField>
        </div>
        <button className="primary-button" disabled={nextContact === toLocalInput(detail.lead.nextContactAt)} onClick={() => void run(() => onChangeStatus({ status: detail.lead.status, nextContactAt: toInstant(nextContact) }))} type="button">다음 연락 저장</button>
        <button className="ghost-button" onClick={() => void run(onCompleteContact)} type="button">연락 완료</button>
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
