import { schoolGrade } from "../../entities/student/school-year";
import { studentNumber } from "../../entities/student/student-label";
import { guardianRole } from "../../entities/guardian/guardian-display";
import { StudentEnrollments } from "./StudentEnrollments";
import { GuardianContactList, type GuardianConsentControl } from "./GuardianContactList";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pencil, Phone } from "lucide-react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";
import { StudentEditPanel } from "./StudentEditPanel";
import type { StudentEditControl } from "./student-edit-model";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { PageTabs } from "../../shared/ui/PageTabs";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import styles from "./StudentDirectoryDetail.module.css";
import { StudentRegistrationStatusAction } from "./StudentRegistrationStatusAction";

type DetailTab = "records" | "learning" | "contacts" | "info";
const detailTabs: readonly { value: DetailTab; label: string; shortLabel?: string }[] = [
  { value: "records", label: "수업·기록", shortLabel: "수업" }, { value: "contacts", label: "보호자 연락", shortLabel: "보호자" }, { value: "learning", label: "학습" }, { value: "info", label: "기본정보" },
];

type Props = {
  editControl: StudentEditControl; lifecycleActions?: ReactNode;
  prominentAccount?: boolean; canManageStatus?: boolean; lifecyclePanel?: ReactNode; student: StudentDetail | null; canManage: boolean; accountPanel?: ReactNode; certificationPanel?: ReactNode; contestPanel?: ReactNode; externalAccountPanel?: ReactNode; feedbackPanel?: ReactNode; operationPanel?: ReactNode; progressPanel?: ReactNode;
  error: Error | null; isLoading: boolean; profilePending: boolean; guardiansPending: boolean;
  onBack: () => void; onRetry: () => void; onSaveProfile: (input: StudentProfileInput) => Promise<void>;
  onSaveGuardians: (input: { studentId: string; guardians: GuardianRelationInput[] }) => Promise<void>;
  guardianConsent?: GuardianConsentControl; focusGuardianId?: string | null;
};

export function StudentDirectoryDetail({ editControl, lifecycleActions, prominentAccount, canManageStatus, lifecyclePanel, student, canManage, accountPanel, certificationPanel, contestPanel, externalAccountPanel, error, feedbackPanel, operationPanel, progressPanel, isLoading, profilePending, guardiansPending, onBack, onRetry, onSaveProfile, onSaveGuardians, guardianConsent, focusGuardianId }: Props) {
  const [params] = useSearchParams();
  const profileParams = new URLSearchParams(params);
  profileParams.set("view", "profile");
  profileParams.delete("tab");
  const heading = useRef<HTMLHeadingElement>(null);
  const focused = useRef(false);
  const [tab, setTab] = useState<DetailTab>(focusGuardianId ? "contacts" : "records");
  const [editing, setEditing] = useState<"profile" | "guardians" | null>(null);
  const { confirmDiscard } = useDiscardConfirmation();
  const scrollPosition = useRef(0);
  const root = useRef<HTMLElement>(null);
  const entryLabel = useRef("편집");
  const startEditing = (section: "profile" | "guardians") => { scrollPosition.current = window.scrollY; entryLabel.current = document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "편집"; setEditing(section); };
  const restoreEntry = useRef(false);
  const stopEditing = () => { restoreEntry.current = true; setEditing(null); };
  useLayoutEffect(() => {
    if (editing || !restoreEntry.current) return;
    // The entry button is mounted again only after React commits the closed panel.
    const entry = Array.from(root.current?.querySelectorAll("button") ?? [])
      .find(button => (button.getAttribute("aria-label") || button.textContent) === entryLabel.current);
    if (!entry || entry.disabled) return;
    entry.focus({ preventScroll: true });
    window.scrollTo(0, scrollPosition.current);
    restoreEntry.current = false;
  }, [editing, student]);
  useEffect(() => { if (heading.current && !focused.current) { heading.current.focus({ preventScroll: true }); focused.current = true; } }, [student]);
  const primaryGuardian = student?.guardians.find(guardian => guardian.primary) ?? null;
  return <section ref={root} className={styles.page}>
    <header className={styles.header}>
      <IconButton plain label="학생 목록" onClick={() => confirmDiscard(onBack)}><ChevronLeft aria-hidden="true" size={19} /></IconButton>
      {student && <>
        <div className={styles.identity}>
          <div className={styles.nameRow}>
            <h2 ref={heading} tabIndex={-1}>{student.name}</h2>
            {!editing && <Link className={`ghost-button ${styles.profileLink}`} to={`?${profileParams}`}>프로필<ChevronRight aria-hidden="true" size={15} /></Link>}
          </div>
          <span>{schoolGrade(student.grade ?? "학년 미등록", student.status)} · {studentNumber(student.id)} · {student.statusLabel}</span>
        </div>
        {canManage && !editing && <IconButton label="편집" onClick={() => startEditing("profile")}><Pencil aria-hidden="true" size={17} /></IconButton>}
        {!editing && lifecycleActions}
      </>}
    </header>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={profilePending || guardiansPending} onRetry={onRetry} />
    {student && <>
      {!canManage && <p className={styles.readOnly}>담당 학생의 연락처는 마스킹되며 기본정보는 읽기만 가능합니다.</p>}
      {!editing && prominentAccount && accountPanel}
      {!editing && canManage && (student.status === "temporary" || (canManageStatus && student.status === "waiting")) && <StudentRegistrationStatusAction student={student} pending={profilePending} onSave={onSaveProfile} />}
      {!editing && <section className={styles.primaryGuardian} aria-label="대표 보호자 정보">
        <div className={styles.guardianHeading}><div><small>대표 연락처</small><strong>{primaryGuardian ? guardianRole(primaryGuardian) : "대표 보호자를 등록해 주세요"}</strong></div></div>
        {primaryGuardian && <div className={styles.guardianContacts}><span><Phone aria-hidden="true" size={15} /> {primaryGuardian.phone}</span>{primaryGuardian.contactMemo && <p>{primaryGuardian.contactMemo}</p>}</div>}
      </section>}
      {!editing && <PageTabs id="student-detail" value={tab} options={detailTabs} controls="student-detail-panel" className={styles.tabs} ariaLabel="학생 상세 영역" onChange={next => confirmDiscard(() => setTab(next))} />}
      {editing ? <StudentEditPanel student={student} control={editControl} onClose={stopEditing} onSaveProfile={onSaveProfile} onSaveGuardians={onSaveGuardians} /> : <div className={styles.tabPanel} id="student-detail-panel" role="tabpanel" aria-labelledby={`student-detail-${tab}-tab`}>
        {tab === "records" && <>      <StudentEnrollments student={student}/>
{lifecyclePanel}{operationPanel}</>}
        {tab === "learning" && <>{progressPanel}{externalAccountPanel}{certificationPanel}{contestPanel}</>}
        {tab === "contacts" && <>
          <article className={styles.panel}><div className="section-heading"><h3>보호자</h3>{canManage && <IconButton label="보호자 정보 수정" onClick={() => startEditing("guardians")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
            <GuardianContactList consent={guardianConsent} focusRelationId={focusGuardianId} guardians={student.guardians} studentId={student.id} />
          </article>{feedbackPanel}{operationPanel}
        </>}
        {tab === "info" && <article className={styles.panel}><div className="section-heading"><h3>학생 기본정보</h3>{canManage && <IconButton label="기본정보 수정" onClick={() => startEditing("profile")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
          <dl className={styles.readGrid}>{[["이름", student.name], ["상태", student.statusLabel], ["학교", student.schoolName], ["학년", schoolGrade(student.grade ?? "", student.status)], ["생년월일", student.birthDate], ["학생 연락처", student.phone], ["결제 연락처", student.paymentPhone], ["이메일", student.email], ["주소", student.address], ["내부 메모", student.memo]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
        </article>}
      </div>}
    </>}
    {!editing && !prominentAccount && student && accountPanel}
    {!editing && student && <footer className={styles.deleteRow}>
      <PermanentDeleteButton input={{ target: "student", id: student.id }} name={student.name} impact="학생과 보호자 연결을 삭제합니다. 다른 학생의 보호자 정보는 유지됩니다. 출결·수강·상담·발송·작품 등 이력이 하나라도 있으면 삭제할 수 없습니다." onDeleted={onBack} />
    </footer>}
  </section>;
}
