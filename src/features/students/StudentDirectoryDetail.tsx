import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, Pencil, Phone } from "lucide-react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";
import { StudentEditPanel } from "./StudentEditPanel";
import type { StudentEditControl } from "./student-edit-model";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { guardianRealName } from "../../entities/guardian/guardian-display";
import styles from "./StudentDirectoryDetail.module.css";
import { StudentRegistrationStatusAction } from "./StudentRegistrationStatusAction";

type Props = {
  editControl: StudentEditControl; lifecycleActions?: ReactNode;
  prominentAccount?: boolean; canManageStatus?: boolean; lifecyclePanel?: ReactNode; student: StudentDetail | null; canManage: boolean; accountPanel?: ReactNode; certificationPanel?: ReactNode; contestPanel?: ReactNode; externalAccountPanel?: ReactNode; feedbackPanel?: ReactNode; operationPanel?: ReactNode; progressPanel?: ReactNode;
  error: Error | null; isLoading: boolean; profilePending: boolean; guardiansPending: boolean;
  onBack: () => void; onRetry: () => void; onSaveProfile: (input: StudentProfileInput) => Promise<void>;
  onSaveGuardians: (input: { studentId: string; guardians: GuardianRelationInput[] }) => Promise<void>;
};

export function StudentDirectoryDetail({ editControl, lifecycleActions, prominentAccount, canManageStatus, lifecyclePanel, student, canManage, accountPanel, certificationPanel, contestPanel, externalAccountPanel, error, feedbackPanel, operationPanel, progressPanel, isLoading, profilePending, guardiansPending, onBack, onRetry, onSaveProfile, onSaveGuardians }: Props) {
  const [params] = useSearchParams();
  const profileParams = new URLSearchParams(params);
  profileParams.set("view", "profile");
  profileParams.delete("tab");
  const heading = useRef<HTMLHeadingElement>(null);
  const focused = useRef(false);
  const [tab, setTab] = useState<"records" | "learning" | "contacts" | "info">("records");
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
  const primaryGuardian = student?.guardians.find(guardian => guardian.primary) ?? null;
  return <section ref={root} className={styles.page}>
    <button className="back-button" onClick={() => confirmDiscard(onBack)} type="button"><ChevronLeft size={16} /> 학생 목록</button>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={profilePending || guardiansPending} />
    {error && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}
    {student && <>
      <header className={styles.header}><div><h2 ref={heading} tabIndex={-1}>{student.name}</h2><span>{student.grade ?? "학년 미등록"} · {student.statusLabel}</span></div>{canManage && !editing && <button className="primary-button" disabled={editControl.stageLoading} type="button" onClick={() => startEditing("profile")}>편집</button>}{!editing && <PermanentDeleteButton input={{ target: "student", id: student.id }} name={student.name} impact="학생과 보호자 연결을 삭제합니다. 다른 학생의 보호자 정보는 유지됩니다. 출결·수강·상담·발송·작품 등 이력이 하나라도 있으면 삭제할 수 없습니다." onDeleted={onBack} />}{!editing && lifecycleActions}{!canManage && <p>담당 학생의 연락처는 마스킹되며 기본정보는 읽기만 가능합니다.</p>}</header>
      {!editing && <Link className={styles.profileLink} to={`?${profileParams}`}>프로필</Link>}
      {!editing && prominentAccount && accountPanel}
      {!editing && canManage && (student.status === "temporary" || (canManageStatus && student.status === "waiting")) && <StudentRegistrationStatusAction student={student} pending={profilePending} onSave={onSaveProfile} />}
      {!editing && <section className={styles.primaryGuardian} aria-label="대표 보호자 정보">
        <div className={styles.guardianHeading}><span>{primaryGuardian?.relationshipLabel ?? "미등록"}</span><div><small>보호자</small><strong>{primaryGuardian?.displayName ?? "대표 보호자를 등록해 주세요"}</strong></div></div>
        {primaryGuardian && <div className={styles.guardianContacts}><span><Phone aria-hidden="true" size={15} /> {primaryGuardian.phone}</span>{primaryGuardian.contactMemo && <p>{primaryGuardian.contactMemo}</p>}</div>}
      </section>}
      {!editing && <nav className={styles.tabs} aria-label="학생 상세 영역">{([ ["records", "수업·기록"], ["contacts", "보호자 연락"], ["learning", "학습"], ["info", "기본정보"] ] as const).map(([id, label]) => <button aria-pressed={tab === id} key={id} onClick={() => confirmDiscard(() => setTab(id))} type="button">{label}</button>)}</nav>}
      {editing ? <StudentEditPanel student={student} control={editControl} onClose={stopEditing} onSaveProfile={onSaveProfile} onSaveGuardians={onSaveGuardians} /> : <>
        {tab === "records" && <>      <article className={`section-panel ${styles.panel}`}><div className="section-heading"><div><h3>현재 수강과 단계</h3></div></div><div className={styles.enrollments}>{student.enrollments.length === 0 ? <span>현재 수강 중인 반이 없습니다.</span> : student.enrollments.map((item) => <div key={item.id}><strong>{item.courseName}</strong><span>{item.className} · {item.instructor?.name ?? "강사 미배정"}</span></div>)}</div></article>
{lifecyclePanel}{operationPanel}</>}
        {tab === "learning" && <>{progressPanel}{externalAccountPanel}{certificationPanel}{contestPanel}</>}
        {tab === "contacts" && <>
          <article className={styles.panel}><div className="section-heading"><h3>보호자</h3>{canManage && <IconButton label="보호자 정보 수정" disabled={editControl.stageLoading} onClick={() => startEditing("guardians")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
            {student.guardians.length === 0 ? <p>등록된 보호자가 없습니다.</p> : <ul className={styles.contactList}>{student.guardians.map((guardian) => <li key={guardian.guardianId}><div><strong>{guardian.displayName}</strong><span>{[guardianRealName(guardian.name) && guardian.relationshipLabel, guardian.primary && "대표"].filter(Boolean).join(" · ")}</span></div><span>{guardian.phone}</span>{guardian.contactMemo && <p>{guardian.contactMemo}</p>}</li>)}</ul>}
          </article>{feedbackPanel}{operationPanel}
        </>}
        {tab === "info" && <article className={styles.panel}><div className="section-heading"><h3>학생 기본정보</h3>{canManage && <IconButton label="기본정보 수정" disabled={editControl.stageLoading} onClick={() => startEditing("profile")}><Pencil aria-hidden="true" size={17} /></IconButton>}</div>
          <dl className={styles.readGrid}>{[["이름", student.name], ["상태", student.statusLabel], ["학교", student.schoolName], ["학년", student.grade], ["생년월일", student.birthDate], ["학생 연락처", student.phone], ["이메일", student.email], ["주소", student.address], ["내부 메모", student.memo]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
        </article>}
      </>}
    </>}
    {!editing && !prominentAccount && student && accountPanel}
    {guard}
  </section>;
}
