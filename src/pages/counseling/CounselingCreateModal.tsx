import { useState } from "react";
import type { CounselingAssignee, CounselingLead, CreateCounselingLeadInput } from "../../entities/counseling/api/counseling-repository";
import { FormField, SelectControl, TextareaControl, TextInput } from "../../shared/ui/FormControls";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CounselingCreateModal.module.css";

type Props = {
  assignees: CounselingAssignee[];
  courses: Array<{ id: number; label: string }>;
  error: Error | null;
  isPending: boolean;
  onClose: () => void;
  onCreate: (input: CreateCounselingLeadInput) => Promise<unknown>;
};

type Draft = Omit<CreateCounselingLeadInput, "fit"> & { fit: Exclude<CounselingLead["fit"], null> | "" };
const emptyDraft = (): Draft => ({
  studentName: "", grade: null, guardianName: null, guardianRelationship: null, guardianPhone: "",
  interestedCourseId: null, preferredSchedule: null, source: null, fit: "", recommendedCourseId: null,
  recommendationNote: null, assigneeAccountId: null, nextContactAt: null,
});
const relationshipOptions = [["MOTHER", "어머니"], ["FATHER", "아버지"], ["GRANDMOTHER", "할머니"], ["GRANDFATHER", "할아버지"], ["SIBLING", "형제·자매"], ["OTHER", "기타"]] as const;

export function CounselingCreateModal({ assignees, courses, error, isPending, onClose, onCreate }: Props) {
  const [draft, setDraft] = useState(emptyDraft);
  const valid = Boolean(draft.studentName.trim() && draft.guardianPhone.trim());
  const submit = async () => {
    if (!valid) return;
    await onCreate({ ...draft, fit: draft.fit || null, nextContactAt: draft.nextContactAt ? new Date(draft.nextContactAt).toISOString() : null });
    onClose();
  };

  return <Modal className={styles.modal} dismissible={!isPending} eyebrow="상담 목록" onClose={onClose} title="새 상담 등록">
    <p className={styles.description}>최초 문의 내용을 등록합니다. 상담 메모와 진행 상태는 등록 후 상세에서 이어서 관리할 수 있습니다.</p>
    {error && <p className={styles.error} role="alert">상담을 등록하지 못했습니다. {error.message}</p>}
    <div className={styles.formGrid}>
      <FormField label="학생 이름"><TextInput autoFocus maxLength={50} onChange={(event) => setDraft({ ...draft, studentName: event.target.value })} value={draft.studentName} /></FormField>
      <FormField label="학년"><TextInput maxLength={20} onChange={(event) => setDraft({ ...draft, grade: event.target.value || null })} placeholder="예: 초5" value={draft.grade ?? ""} /></FormField>
      <FormField label="보호자 이름"><TextInput maxLength={50} onChange={(event) => setDraft({ ...draft, guardianName: event.target.value || null })} value={draft.guardianName ?? ""} /></FormField>
      <FormField label="보호자 관계"><SelectControl onChange={(event) => setDraft({ ...draft, guardianRelationship: event.target.value || null })} value={draft.guardianRelationship ?? ""}><option value="">선택 안 함</option>{relationshipOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectControl></FormField>
      <FormField label="보호자 연락처"><TextInput aria-required="true" inputMode="tel" maxLength={20} onChange={(event) => setDraft({ ...draft, guardianPhone: event.target.value })} placeholder="010-0000-0000" value={draft.guardianPhone} /></FormField>
      <FormField label="문의 경로"><TextInput maxLength={100} onChange={(event) => setDraft({ ...draft, source: event.target.value || null })} placeholder="예: 전화, 카카오 채널" value={draft.source ?? ""} /></FormField>
      <FormField label="관심 과정"><SelectControl onChange={(event) => setDraft({ ...draft, interestedCourseId: event.target.value ? Number(event.target.value) : null })} value={draft.interestedCourseId ?? ""}><option value="">미정</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.label}</option>)}</SelectControl></FormField>
      <FormField label="추천 수업"><SelectControl onChange={(event) => setDraft({ ...draft, recommendedCourseId: event.target.value ? Number(event.target.value) : null })} value={draft.recommendedCourseId ?? ""}><option value="">미정</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.label}</option>)}</SelectControl></FormField>
      <FormField label="희망 시간"><TextInput maxLength={200} onChange={(event) => setDraft({ ...draft, preferredSchedule: event.target.value || null })} placeholder="예: 토요일 오후" value={draft.preferredSchedule ?? ""} /></FormField>
      <FormField label="수업 적합도"><SelectControl onChange={(event) => setDraft({ ...draft, fit: event.target.value as Draft["fit"] })} value={draft.fit}><option value="">아직 판단하지 않음</option><option value="HIGH">높음</option><option value="MEDIUM">보통</option><option value="LOW">낮음</option></SelectControl></FormField>
      <FormField label="담당자"><SelectControl onChange={(event) => setDraft({ ...draft, assigneeAccountId: event.target.value ? Number(event.target.value) : null })} value={draft.assigneeAccountId ?? ""}><option value="">미배정</option>{assignees.map((assignee) => <option key={assignee.accountId} value={assignee.accountId}>{assignee.displayName}</option>)}</SelectControl></FormField>
      <FormField label="다음 연락"><TextInput onChange={(event) => setDraft({ ...draft, nextContactAt: event.target.value || null })} type="datetime-local" value={draft.nextContactAt ?? ""} /></FormField>
      <FormField className={styles.wide} label="추천·상담 메모"><TextareaControl maxLength={500} onChange={(event) => setDraft({ ...draft, recommendationNote: event.target.value || null })} rows={3} value={draft.recommendationNote ?? ""} /></FormField>
    </div>
    <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!valid || isPending} onClick={() => void submit().catch(() => undefined)} type="button">상담 등록</button></div>
  </Modal>;
}
