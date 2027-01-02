import { schoolGrade } from "../../entities/student/school-year";
import { studentNumber } from "../../entities/student/student-label";
import { StudentEnrollments } from "./StudentEnrollments";
import { ChevronLeft, Pencil } from "lucide-react";
import { GuardianContactList, type GuardianConsentControl } from "./GuardianContactList";
import { StudentProfileSummary } from "./StudentProfileSummary";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useSearchParams } from "react-router-dom";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";
import { StudentEditPanel } from "./StudentEditPanel";
import type { StudentEditControl } from "./student-edit-model";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { PageTabs } from "../../shared/ui/PageTabs";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import styles from "./StudentFullProfile.module.css";
import { StudentRegistrationStatusAction } from "./StudentRegistrationStatusAction";

type Props = {
  summaryPanel?: ReactNode;
  editControl: StudentEditControl; lifecycleActions?: ReactNode;
  prominentAccount?: boolean; canManageStatus?: boolean; lifecyclePanel?: ReactNode;
  attendancePanel?: ReactNode; portfolioPanel?: ReactNode; notesPanel?: ReactNode; historyPanel?: ReactNode; parentLinkPanel?: ReactNode;
  student: StudentDetail | null; canManage: boolean; accountPanel?: ReactNode; certificationPanel?: ReactNode; contestPanel?: ReactNode; externalAccountPanel?: ReactNode; feedbackPanel?: ReactNode; operationPanel?: ReactNode; progressPanel?: ReactNode;
  error: Error | null; isLoading: boolean; profilePending: boolean; guardiansPending: boolean;
  onBack: () => void; onRetry: () => void; onSaveProfile: (input: StudentProfileInput) => Promise<void>;
  onSaveGuardians: (input: { studentId: string; guardians: GuardianRelationInput[] }) => Promise<void>;
  guardianConsent?: GuardianConsentControl; focusGuardianId?: string | null;
};

type ProfileTab = "overview" | "portfolio" | "attendance" | "feedback" | "records";
const profileTabs: readonly { value: ProfileTab; label: string; shortLabel?: string }[] = [
  { value: "overview", label: "개요" }, { value: "portfolio", label: "포트폴리오" }, { value: "attendance", label: "출결" }, { value: "feedback", label: "피드백" }, { value: "records", label: "기록·상담", shortLabel: "기록" },
];

export function StudentFullProfile({ summaryPanel, editControl, lifecycleActions, prominentAccount, canManageStatus, lifecyclePanel, attendancePanel, portfolioPanel, notesPanel, historyPanel, parentLinkPanel, student, canManage, accountPanel, certificationPanel, contestPanel, externalAccountPanel, error, feedbackPanel, operationPanel, progressPanel, isLoading, profilePending, guardiansPending, onBack, onRetry, onSaveProfile, onSaveGuardians, guardianConsent, focusGuardianId }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const focused = useRef(false);
  const [params, setParams] = useSearchParams();
  const tab = profileTabs.find(option => option.value === params.get("tab"))?.value ?? "overview";
  const setTab = (id: ProfileTab) => { const next = new URLSearchParams(params); next.set("tab", id); setParams(next); };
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
  return <section ref={root} className={styles.page}>
    <IconButton plain label="학생 목록" onClick={() => confirmDiscard(onBack)} type="button"><ChevronLeft aria-hidden="true" size={18} /></IconButton>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={profilePending || guardiansPending} onRetry={onRetry} />
    {student && <>
      <header className={styles.header}><div><div className={styles.title}><h2 ref={heading} tabIndex={-1}>{student.name}</h2><StatusBadge status={student.statusLabel} /></div><span>{schoolGrade(student.grade ?? "학년 미등록", student.status)} · {studentNumber(student.id)} · {student.schoolName ?? "학교 미등록"} · 담당 {Array.from(new Set(student.enrollments.map(item => item.instructor?.name).filter(Boolean))).join(", ") || "미배정"}</span></div><div className={styles.headerActions}>{canManage && !editing && <IconButton tone="primary" label="편집" type="button" onClick={() => startEditing("profile")}><Pencil aria-hidden="true" size={18} /></IconButton>}{!editing && lifecycleActions}</div>{!canManage && <p>담당 학생의 연락처는 마스킹되며 기본정보는 읽기만 가능합니다.</p>}</header>
      {!editing && prominentAccount && accountPanel}
      {!editing && canManage && (student.status === "temporary" || (canManageStatus && student.status === "waiting")) && <StudentRegistrationStatusAction student={student} pending={profilePending} onSave={onSaveProfile} />}
      {!editing && <PageTabs id="student-profile" value={tab} options={profileTabs} controls="student-profile-panel" className={styles.tabs} ariaLabel="학생 프로필 탭" onChange={next => confirmDiscard(() => setTab(next))} />}
      <div className={styles.layout} data-editing={Boolean(editing)}><div className={styles.content} id={editing ? undefined : "student-profile-panel"} role={editing ? undefined : "tabpanel"} aria-labelledby={editing ? undefined : `student-profile-${tab}-tab`}>
      {editing ? <StudentEditPanel student={student} control={editControl} onClose={stopEditing} onSaveProfile={onSaveProfile} onSaveGuardians={onSaveGuardians} /> : <>
        {tab === "overview" && <>{summaryPanel}      <StudentEnrollments student={student}/>
{lifecyclePanel}{!prominentAccount && accountPanel}</>}
        {tab === "overview" && <>{progressPanel}{externalAccountPanel}{certificationPanel}{contestPanel}</>}
        {tab === "records" && <>
          <article className={styles.panel}><div className="section-heading"><h3>보호자</h3>{canManage && <IconButton label="보호자 정보 수정" onClick={() => startEditing("guardians")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
            <GuardianContactList consent={guardianConsent} focusRelationId={focusGuardianId} guardians={student.guardians} studentId={student.id} />
          </article>{notesPanel}{operationPanel}
        </>}
        {tab === "overview" && <article className={styles.panel}><div className="section-heading"><h3>학생 기본정보</h3>{canManage && <IconButton label="기본정보 수정" onClick={() => startEditing("profile")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
          <dl className={styles.readGrid}>{[["이름", student.name], ["상태", student.statusLabel], ["학교", student.schoolName], ["학년", schoolGrade(student.grade ?? "", student.status)], ["생년월일", student.birthDate], ["학생 연락처", student.phone], ["결제 연락처", student.paymentPhone], ["이메일", student.email], ["주소", student.address], ["내부 메모", student.memo]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
        </article>}
        {tab === "portfolio" && portfolioPanel}
        {tab === "attendance" && attendancePanel}
        {tab === "feedback" && feedbackPanel}
      </>}
      </div>{!editing && <StudentProfileSummary student={student} history={historyPanel} parentLink={parentLinkPanel} />}</div>
    </>}
  </section>;
}
