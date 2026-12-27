import { useRef, useState } from "react";
import type { CreateCounselingLeadInput } from "../../entities/counseling/api/counseling-repository";
import { FormField, SelectControl, TextareaControl, TextInput } from "../../shared/ui/FormControls";
import { DraftModal, DraftCancelButton } from "../../shared/ui/DraftModal";
import styles from "./CounselingCreateModal.module.css";

type Props = {
  courses: Array<{ id: number; label: string }>;
  error: Error | null;
  isPending: boolean;
  onClose: () => void;
  onCreate: (input: CreateCounselingLeadInput) => Promise<unknown>;
};

const emptyDraft = (): CreateCounselingLeadInput => ({
  studentName: "", grade: null, guardianName: null, guardianRelationship: null, guardianPhone: "",
  interestedCourseId: null, preferredSchedule: null, source: "네이버", fit: null, recommendedCourseId: null,
  codingExperience: null, trialClassAt: null, recommendationNote: null, assigneeAccountId: null, nextContactAt: null,
});
const sources = ["네이버", "지인 소개", "전화", "카카오 채널", "기타"];

export function CounselingCreateModal({ courses, error, isPending, onClose, onCreate }: Props) {
  const studentName = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const valid = Boolean(draft.studentName.trim() && draft.guardianPhone.trim());
  const submit = async () => {
    if (!valid) return;
    await onCreate({ ...draft, trialClassAt: draft.trialClassAt ? new Date(draft.trialClassAt + "+09:00").toISOString() : null });
    onClose();
  };

  return <DraftModal initialFocusRef={studentName} draft={draft} className={styles.modal} dismissible={!isPending} eyebrow="상담 목록" onClose={onClose} title="새 상담 등록">
    <p className={styles.description}>학생 이름과 보호자 연락처는 필수입니다.</p>
    {error && <p className={styles.error} role="alert">상담을 등록하지 못했습니다. {error.message}</p>}
    <fieldset disabled={isPending} className={styles.formGrid}>
      <FormField label="학생 이름"><TextInput ref={studentName} aria-required="true" maxLength={50} onChange={(event) => setDraft({ ...draft, studentName: event.target.value })} value={draft.studentName} /></FormField>
      <FormField label="학년"><TextInput maxLength={20} onChange={(event) => setDraft({ ...draft, grade: event.target.value || null })} placeholder="예: 초5" value={draft.grade ?? ""} /></FormField>
      <FormField label="보호자 이름"><TextInput maxLength={50} onChange={(event) => setDraft({ ...draft, guardianName: event.target.value || null })} value={draft.guardianName ?? ""} /></FormField>
      <FormField label="보호자 연락처"><TextInput aria-required="true" inputMode="tel" maxLength={20} onChange={(event) => setDraft({ ...draft, guardianPhone: event.target.value })} placeholder="010-0000-0000" value={draft.guardianPhone} /></FormField>
      <FormField label="문의 경로"><SelectControl onChange={(event) => setDraft({ ...draft, source: event.target.value })} value={draft.source ?? ""}>{sources.map(source => <option key={source}>{source}</option>)}</SelectControl></FormField>
      <FormField label="추천 수업"><SelectControl onChange={(event) => setDraft({ ...draft, interestedCourseId: event.target.value ? Number(event.target.value) : null })} value={draft.interestedCourseId ?? ""}><option value="">미정</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.label}</option>)}</SelectControl></FormField>
      <FormField label="희망 시간"><TextInput maxLength={200} onChange={(event) => setDraft({ ...draft, preferredSchedule: event.target.value || null })} placeholder="예: 토요일 오후" value={draft.preferredSchedule ?? ""} /></FormField>
      <FormField label="체험 수업 일시 (한국 시간)"><TextInput onChange={(event) => setDraft({ ...draft, trialClassAt: event.target.value || null })} type="datetime-local" value={draft.trialClassAt ?? ""} /></FormField>
      <FormField className={styles.wide} label="코딩 경험"><TextareaControl maxLength={500} onChange={(event) => setDraft({ ...draft, codingExperience: event.target.value || null })} rows={2} value={draft.codingExperience ?? ""} /></FormField>
    </fieldset>
    <div className={styles.actions}><DraftCancelButton /><button className="primary-button" disabled={!valid || isPending} onClick={() => void submit().catch(() => undefined)} type="button">상담 등록</button></div>
  </DraftModal>;
}
