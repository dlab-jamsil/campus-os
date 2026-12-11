import { StudentProfileSummary } from "./StudentProfileSummary";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useSearchParams } from "react-router-dom";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, Pencil } from "lucide-react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";
import { StudentEditPanel } from "./StudentEditPanel";
import type { StudentEditControl } from "./student-edit-model";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { guardianRealName } from "../../entities/guardian/guardian-display";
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
};

export function StudentFullProfile({ summaryPanel, editControl, lifecycleActions, prominentAccount, canManageStatus, lifecyclePanel, attendancePanel, portfolioPanel, notesPanel, historyPanel, parentLinkPanel, student, canManage, accountPanel, certificationPanel, contestPanel, externalAccountPanel, error, feedbackPanel, operationPanel, progressPanel, isLoading, profilePending, guardiansPending, onBack, onRetry, onSaveProfile, onSaveGuardians }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const focused = useRef(false);
  const [params, setParams] = useSearchParams();
  const tabs = [["overview", "개요"], ["portfolio", "포트폴리오"], ["attendance", "출결"], ["feedback", "피드백"], ["records", "기록·상담"]] as const;
  const tab = tabs.some(([id]) => id === params.get("tab")) ? params.get("tab") : "overview";
  const setTab = (id: string) => { const next = new URLSearchParams(params); next.set("tab", id); setParams(next); };
  const [editing, setEditing] = useState<"profile" | "guardians" | null>(null);
  const { confirmDiscard, guard } = useUnsavedChanges(false);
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
  }, [editing, editControl.stageLoading, student]);
  useEffect(() => { if (heading.current && !focused.current) { heading.current.focus({ preventScroll: true }); focused.current = true; } }, [student]);
  return <section ref={root} className={styles.page}>
    <button className="back-button" onClick={() => confirmDiscard(onBack)} type="button"><ChevronLeft size={16} /> 학생 목록</button>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={profilePending || guardiansPending} />
    {error && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}
    {student && <>
      <header className={styles.header}><div><div className={styles.title}><h2 ref={heading} tabIndex={-1}>{student.name}</h2><StatusBadge status={student.statusLabel} /></div><span>{student.grade ?? "학년 미등록"} · {student.schoolName ?? "학교 미등록"} · 담당 {Array.from(new Set(student.enrollments.map(item => item.instructor?.name).filter(Boolean))).join(", ") || "미배정"}</span></div><div className={styles.headerActions}>{canManage && !editing && <button className="primary-button" disabled={editControl.stageLoading} type="button" onClick={() => startEditing("profile")}>편집</button>}{!editing && lifecycleActions}</div>{!canManage && <p>담당 학생의 연락처는 마스킹되며 기본정보는 읽기만 가능합니다.</p>}</header>
      {!editing && prominentAccount && accountPanel}
      {!editing && canManage && (student.status === "temporary" || (canManageStatus && student.status === "waiting")) && <StudentRegistrationStatusAction student={student} pending={profilePending} onSave={onSaveProfile} />}
      {!editing && <nav className={styles.tabs} aria-label="학생 프로필 탭">{tabs.map(([id, label]) => <button aria-pressed={tab === id} key={id} onClick={() => confirmDiscard(() => setTab(id))} type="button">{label}</button>)}</nav>}
      <div className={styles.layout} data-editing={Boolean(editing)}><div className={styles.content}>
      {editing ? <StudentEditPanel student={student} control={editControl} onClose={stopEditing} onSaveProfile={onSaveProfile} onSaveGuardians={onSaveGuardians} /> : <>
        {tab === "overview" && <>{summaryPanel}      <article className={`section-panel ${styles.panel}`}><div className="section-heading"><div><h3>현재 수강과 단계</h3></div></div><div className={styles.enrollments}>{student.enrollments.length === 0 ? <span>현재 수강 중인 반이 없습니다.</span> : student.enrollments.map((item) => <div key={item.id}><strong>{item.courseName}</strong><span>{item.className} · {item.instructor?.name ?? "강사 미배정"}</span></div>)}</div></article>
{lifecyclePanel}{!prominentAccount && accountPanel}</>}
        {tab === "overview" && <>{progressPanel}{externalAccountPanel}{certificationPanel}{contestPanel}</>}
        {tab === "records" && <>
          <article className={styles.panel}><div className="section-heading"><h3>보호자</h3>{canManage && <IconButton label="보호자 정보 수정" disabled={editControl.stageLoading} onClick={() => startEditing("guardians")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
            {student.guardians.length === 0 ? <p>등록된 보호자가 없습니다.</p> : <ul className={styles.contactList}>{student.guardians.map((guardian) => <li key={guardian.guardianId}><div><strong>{guardian.displayName}</strong><span>{[guardianRealName(guardian.name) && guardian.relationshipLabel, guardian.primary && "대표"].filter(Boolean).join(" · ")}</span></div><span>{guardian.phone || "연락처 미등록"}</span>{guardian.contactMemo && <p>{guardian.contactMemo}</p>}</li>)}</ul>}
          </article>{notesPanel}{operationPanel}
        </>}
        {tab === "overview" && <article className={styles.panel}><div className="section-heading"><h3>학생 기본정보</h3>{canManage && <IconButton label="기본정보 수정" disabled={editControl.stageLoading} onClick={() => startEditing("profile")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
          <dl className={styles.readGrid}>{[["이름", student.name], ["상태", student.statusLabel], ["학교", student.schoolName], ["학년", student.grade], ["생년월일", student.birthDate], ["학생 연락처", student.phone], ["이메일", student.email], ["주소", student.address], ["내부 메모", student.memo]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
        </article>}
        {tab === "portfolio" && portfolioPanel}
        {tab === "attendance" && attendancePanel}
        {tab === "feedback" && feedbackPanel}
      </>}
      </div>{!editing && <StudentProfileSummary student={student} history={historyPanel} parentLink={parentLinkPanel} />}</div>
    </>}
    {guard}
  </section>;
}
