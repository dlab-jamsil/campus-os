import { CalendarDays } from "lucide-react";
import { UserPlus } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PageId, TeacherPermissions } from "../../entities/models";
import type { InstructorAccount, InstructorClassCandidate, InstructorProfile, IssuedInstructorAccount } from "../../entities/teacher/api/instructor-repository";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import styles from "./InstructorsPage.module.css";
import { runAsyncAction } from "../../shared/lib/async-action";
import { InstructorDetailsEditor } from "./InstructorDetailsEditor";
import { InstructorCreateModal, InstructorSecretModal, InstructorStatusModal } from "./InstructorAccountModals";
import { DeleteAccountAction } from "../../features/accounts/DeleteAccountAction";

export function InstructorsPage({ courseOptions, details, error, instructors, isLoading, isPending, onChangeStatus, onCreate, onDelete, onLoadDetail, onNavigate, onNotify, onRetry, onRetryDetailPart, onSaveClasses, onSaveProfile, onSetPermission, permissions, query = "" }: {
  courseOptions: { id: string; name: string }[];
  details: Record<string, { profile: InstructorProfile | null; classes: InstructorClassCandidate[] | null; profileError: Error | null; classesError: Error | null; profileLoading: boolean; classesLoading: boolean }>;
  error: Error | null;
  instructors: InstructorAccount[];
  isLoading: boolean;
  isPending: boolean;
  onChangeStatus: (input: { instructorId: string; active: boolean }) => Promise<void>;
  onCreate: (input: { loginId: string; displayName: string }) => Promise<IssuedInstructorAccount>;
  onDelete: (input: { accountId: string; version: number }) => Promise<void>;
  onLoadDetail: (instructorId: string) => Promise<void>;
  onNavigate: (page: PageId) => void;
  onNotify: (message: string) => void;
  onRetry: () => void;
  onRetryDetailPart: (instructorId: string, part: "profile" | "classes") => Promise<void>;
  onSaveClasses: (input: { instructorId: string; selectedClassIds: string[] }) => Promise<void>;
  onSaveProfile: (input: { instructorId: string; profile: InstructorProfile }) => Promise<void>;
  onSetPermission: (input: { instructorId: string; permission: keyof TeacherPermissions; enabled: boolean }) => Promise<void>;
  permissions: Record<string, TeacherPermissions>;
  query?: string;
}) {
  const [params, setParams] = useSearchParams();
  const selectedInstructorId = params.get("instructor");
  const setSelectedInstructorId = (id: string | null) => {
    setStatusOpen(false);
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set("instructor", id); else next.delete("instructor");
      return next;
    });
  };
  const [createOpen, setCreateOpen] = useState(false);
  const [issued, setIssued] = useState<IssuedInstructorAccount | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const selectedInstructor = instructors.find((item) => item.id === selectedInstructorId) ?? null;
  const detail = selectedInstructorId ? details[selectedInstructorId] : undefined;

  useEffect(() => {
    if (selectedInstructor && selectedInstructorId && !details[selectedInstructorId]) void onLoadDetail(selectedInstructorId);
  }, [details, onLoadDetail, selectedInstructorId, selectedInstructor]);

  const keyword = query.trim().toLowerCase();
  const filtered = instructors.filter((item) => `${item.displayName} ${item.loginId} ${item.statusLabel}`.toLowerCase().includes(keyword));
  return <section className={styles.directory}>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={isPending} onRetry={error ? onRetry : undefined} />
    <div className={`section-heading ${styles.toolbar}`}><div><h3>강사 목록</h3></div><IconButton label="강사 추가" tone="primary" className="button-brand" disabled={isPending} onClick={() => setCreateOpen(true)} type="button"><UserPlus aria-hidden="true" size={17} /></IconButton></div>
    <div className={styles.workspace}>
      <article aria-label="강사 목록" className={`section-panel ${styles.listPanel}`}>
        <div className="section-heading"><h4>전체 강사 <span>{instructors.length}명</span></h4><span>검색 결과 {filtered.length}명</span></div>
        <div className={styles.instructorList}>{filtered.map((item) => <button className="selected-row" aria-current={selectedInstructorId === item.id ? "true" : undefined} key={item.id} onClick={() => setSelectedInstructorId(item.id)} type="button"><strong>{item.displayName}<small>{item.loginId}</small></strong><span>{item.capabilities.length}개 지원 권한<small>{item.statusLabel}</small></span></button>)}</div>
        {!isLoading && !error && filtered.length === 0 && <div className="empty-state">{keyword ? "검색한 강사가 없습니다. 이름이나 아이디를 확인해 주세요." : "등록된 강사가 없습니다. 강사를 추가해 계정을 발급하세요."}</div>}
      </article>
      <div className={styles.selectedDetail}>
      {selectedInstructor ? <>
      <article className={`section-panel ${styles.permissionPanel}`}>
        <div className="section-heading"><div><p className="eyebrow">선택한 강사</p><h3>{selectedInstructor.displayName}</h3><span>{selectedInstructor.loginId} · {selectedInstructor.statusLabel}</span></div><div className={styles.headingActions}><IconButton label="시간표 보기" onClick={() => onNavigate("schedule")} type="button"><CalendarDays aria-hidden="true" size={17} /></IconButton><button className={selectedInstructor.active ? `ghost-button ${styles.danger}` : "primary-button"} disabled={isPending} onClick={() => setStatusOpen(true)} type="button">{selectedInstructor.active ? "계정 비활성화" : "계정 복구"}</button></div></div>
        {!selectedInstructor.active && <p className={styles.inactiveNotice}>이 계정은 로그인할 수 없습니다. 담당 반과 과거 기록은 보존되어 있습니다.</p>}
        <p className={styles.permissionNote}>권한을 바꾸면 바로 저장됩니다.</p>
        <div className={styles.permissionList}>{([
          ["attendanceManage", "담당 수업 출결", "수업 중 출석·지각·결석을 직접 설정합니다."],
          ["studentRecords", "담당 학생 기록", "담당 학생의 기본 정보와 수업 메모를 봅니다."],
          ["feedbackWrite", "보호자 피드백", "학기별 피드백을 저장하고 전송합니다."],
          ["scheduleEdit", "시간표 수정", "전체 시간표 구조를 수정합니다. 일반 강사는 꺼두는 것을 권장합니다."],
          ["materialsEdit", "교안 수정", "공용 교안과 자료를 변경합니다."],
        ] as [keyof TeacherPermissions, string, string][]).map(([key, label, description]) => <label key={key}><div><strong>{label}</strong><span>{description}</span></div><input checked={permissions[selectedInstructor.id]?.[key] ?? false} disabled={isPending || !selectedInstructor.active} onChange={(event) => void runAsyncAction(() => onSetPermission({ instructorId: selectedInstructor.id, permission: key, enabled: event.target.checked }), onNotify)} type="checkbox" /></label>)}</div>
      </article>
      <article className={`section-panel ${styles.managementPanel}`}>
        <InstructorDetailsEditor key={selectedInstructor.id} classes={detail?.classes ?? null} classesError={detail?.classesError ?? null} classesLoading={detail?.classesLoading ?? !detail} courseOptions={courseOptions} instructorId={selectedInstructor.id} isPending={isPending || !selectedInstructor.active} onNotify={onNotify} onRetryClasses={() => onRetryDetailPart(selectedInstructor.id, "classes")} onRetryProfile={() => onRetryDetailPart(selectedInstructor.id, "profile")} onSaveClasses={(selectedClassIds) => onSaveClasses({ instructorId: selectedInstructor.id, selectedClassIds })} onSaveProfile={(profile) => onSaveProfile({ instructorId: selectedInstructor.id, profile })} profile={detail?.profile ?? null} profileError={detail?.profileError ?? null} profileLoading={detail?.profileLoading ?? !detail} />
      </article>
      <article aria-label="강사 계정 삭제" className={`section-panel ${styles.deletePanel}`}>
        <h3>계정 삭제</h3>
        <p>더 이상 근무하지 않는 강사의 로그인 계정을 지웁니다. 잠시 막기만 하려면 계정 비활성화를 사용하세요.</p>
        <DeleteAccountAction accountId={selectedInstructor.id} version={selectedInstructor.version} name={selectedInstructor.displayName} loginId={selectedInstructor.loginId} disabled={isPending} onDelete={onDelete} onDeleted={() => setSelectedInstructorId(null)} />
      </article>
      {statusOpen && <InstructorStatusModal active={selectedInstructor.active} displayName={selectedInstructor.displayName} isPending={isPending} onClose={() => setStatusOpen(false)} onConfirm={() => onChangeStatus({ instructorId: selectedInstructor.id, active: !selectedInstructor.active })} />}
      </> : <article className={`section-panel ${styles.selectionNotice}`}><h3>{selectedInstructorId && !isLoading && !error ? "강사를 찾을 수 없습니다" : "강사를 선택하세요"}</h3><p>목록에서 강사를 선택하면 지원 권한과 프로필·담당 반을 확인할 수 있습니다.</p></article>}
      </div>
    </div>
    {createOpen && <InstructorCreateModal isPending={isPending} onClose={() => setCreateOpen(false)} onCreate={onCreate} onIssued={(secret) => { setCreateOpen(false); setIssued(secret); }} />}
    {issued && <InstructorSecretModal issued={issued} onClose={() => setIssued(null)} onNotify={onNotify} />}
  </section>;
}
