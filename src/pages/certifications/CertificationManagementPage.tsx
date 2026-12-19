import { CertificationRecordEditor, type StudentEditor } from "./CertificationRecordEditor";
import { Power } from "lucide-react";
import { PowerOff } from "lucide-react";
import { BadgePlus } from "lucide-react";
import { ExternalLink, Link2, Pencil, Plus } from "lucide-react";
import { CertificationCoursesEditor, type CertificationCoursesProps } from "./CertificationCoursesEditor";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useState } from "react";
import type { CertificationMaster } from "../../entities/student/api/student-certification-mapper";
import type { CertificationMasterInput } from "../../entities/student/api/student-certification-repository";
import type { CertificationLearningData } from "../../entities/student/api/certification-learning-data";
import type { KeyedResources } from "../../shared/lib/keyed-resources";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { Modal } from "../../shared/ui/Modal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import styles from "./CertificationPages.module.css";

type Draft = CertificationMasterInput & { id: string | null; active: boolean; version: number };
const emptyDraft = (): Draft => ({ id: null, name: "", issuer: null, description: null, informationUrl: null, active: true, version: 0 });

export function CertificationManagementPage({ studentEditor, masters, learning, error, saveError, isLoading, isPending, onRetry, onCreate, onUpdate, canManage, ...courseProps }: CertificationCoursesProps & {
  studentEditor: StudentEditor;
  canManage: boolean;
  masters: CertificationMaster[];
  /** BE #407 연결 과정·준비 학생 수. 관리자와 직원만 편집합니다. */
  learning?: KeyedResources<CertificationLearningData>;
  error: Error | null;
  saveError: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onRetry: () => void;
  onCreate: (input: CertificationMasterInput) => Promise<void>;
  onUpdate: (input: CertificationMasterInput & { id: string; active: boolean; version: number }) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const activeMasters = masters.filter(master => master.active);
  const [courseMaster, setCourseMaster] = useState<CertificationMaster | null>(null);
  const [courseSnapshot, setCourseSnapshot] = useState<CertificationLearningData | null>(null);
  const feedback = useActionFeedback();
  const confirm = useConfirmation();
  const [activeOnly, setActiveOnly] = useState(false);
  const visibleMasters = masters.filter((master) => !activeOnly || master.active);
  const [draft, setDraft] = useState<Draft | null>(null);
  const save = async () => {
    if (!draft?.name.trim()) return;
    const input = { name: draft.name.trim(), issuer: draft.issuer?.trim() || null, description: draft.description?.trim() || null, informationUrl: draft.informationUrl?.trim() || null };
    if (draft.id) await onUpdate({ ...input, id: draft.id, active: draft.active, version: draft.version });
    else await onCreate(input);
    setDraft(null);
  };
  const changeActive = (master: CertificationMaster) => onUpdate({ id: master.id, name: master.name, issuer: master.issuer, description: master.description, informationUrl: master.informationUrl, active: !master.active, version: master.version });

  const toggleActive = async (master: CertificationMaster) => {
    if (master.active && !await confirm({ title: "자격증을 보관할까요?", description: `${master.name} 자격증을 새 학생 기록에서 고를 수 없게 됩니다. 기존 준비·취득 기록은 그대로 남고, 언제든 다시 사용으로 되돌릴 수 있습니다.`, confirmLabel: "보관", destructive: false })) return;
    await feedback.run(() => changeActive(master));
  };

  return <section className={styles.page}>
    <div className={styles.intro}><div aria-label="자격증 상태" className={styles.filters} role="group"><button aria-pressed={!activeOnly} onClick={() => setActiveOnly(false)} type="button">전체 {masters.length}</button><button aria-pressed={activeOnly} onClick={() => setActiveOnly(true)} type="button">사용 중 {masters.filter((master) => master.active).length}</button></div>{canManage && <div className={styles.toolbar}>
      <button type="button" className="primary-button" disabled={!activeMasters.length} onClick={() => setSelected("")}>학생 신청·취득 등록</button>
      <IconButton label="자격증 추가" onClick={() => setDraft(emptyDraft())} type="button"><BadgePlus aria-hidden="true" size={17} /></IconButton></div>}</div>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={false} onRetry={onRetry} />
    {feedback.notice}
    {!!learning?.failed.length && <p role="alert">일부 학습 데이터를 불러오지 못했습니다. <button className="ghost-button" onClick={learning.retry} type="button">학습 데이터 다시 불러오기</button></p>}
    {!error && !isLoading && visibleMasters.length === 0 && <div className="empty-state">{activeOnly ? "사용 중인 자격증이 없습니다." : "등록된 자격증이 없습니다."}</div>}
    {visibleMasters.length > 0 && <div aria-label="자격증 관리 목록" className={styles.managementTable} role="table">
      <div className={styles.tableHeader} role="row">
        <span role="columnheader">자격증</span><span role="columnheader">연결 과정</span><span role="columnheader">준비 학생</span><span role="columnheader">소개</span><span role="columnheader">상태</span><span role="columnheader">공식 안내</span><span className={styles.actionsHeader} role="columnheader">관리</span>
      </div>
      <div className={styles.tableBody} role="rowgroup">{visibleMasters.map((master) => <div className={styles.managementRow} key={master.id} role="row">
        <div className={styles.nameCell} role="cell"><span className={styles.mobileLabel}>자격증</span><strong>{master.name}</strong><span>{master.issuer || "발급 기관 미등록"}</span>
          {canManage && master.active && <button type="button" className={styles.recordButton} onClick={() => setSelected(master.id)}>신청·취득 등록</button>}
        </div>
        <LearningCells learning={learning} id={master.id} />
        <div className={`${styles.cell} ${styles.descriptionCell}`} role="cell"><span className={styles.mobileLabel}>소개</span><p>{master.description || "소개가 없습니다."}</p></div>
        <div className={styles.cell} role="cell"><span className={styles.mobileLabel}>상태</span><StatusBadge status={master.active ? "사용 중" : "보관됨"} /></div>
        <div className={`${styles.cell} ${styles.linkCell}`} role="cell"><span className={styles.mobileLabel}>공식 안내</span>{master.informationUrl ? <a className="icon-button" aria-label={master.name + " 공식 안내 열기 (새 창)"} title="공식 안내 열기 (새 창)" href={master.informationUrl} rel="noreferrer" target="_blank"><ExternalLink aria-hidden="true" size={17} /></a> : <span className={styles.muted}>미등록</span>}</div>
        <div className={`${styles.cell} ${styles.rowActions}`} role="cell"><span className={styles.mobileLabel}>관리</span>{canManage ? <div><IconButton label={master.name + " 과정 연결"} disabled={!learning?.data[master.id] || learning.isLoading} onClick={() => { setCourseSnapshot(learning!.data[master.id]); setCourseMaster(master); }} type="button"><Link2 aria-hidden="true" size={17} /></IconButton><IconButton label={master.name + " 수정"} onClick={() => setDraft({ id: master.id, name: master.name, issuer: master.issuer, description: master.description, informationUrl: master.informationUrl, active: master.active, version: master.version })}><Pencil aria-hidden="true" size={17} /></IconButton><IconButton label={`${master.name} ${master.active ? "보관" : "다시 사용"}`} disabled={isPending} onClick={() => void toggleActive(master)}>
          {master.active ? <PowerOff size={17} aria-hidden="true" /> : <Power size={17} aria-hidden="true" />}
        </IconButton><PermanentDeleteButton input={{ target: "certification", id: master.id }} name={master.name} impact="자격증 종류를 삭제합니다. 취득 기록이 있으면 삭제할 수 없습니다." /></div> : <span className={styles.muted}>조회 전용</span>}</div>
      </div>)}</div>
    </div>}
    {selected !== null && <CertificationRecordEditor initialId={selected} masters={activeMasters} actions={studentEditor} onClose={() => setSelected(null)} />}
    {courseMaster && courseSnapshot && <CertificationCoursesEditor key={courseMaster.id} {...courseProps} name={courseMaster.name} initial={learning?.data[courseMaster.id] ?? courseSnapshot} onClose={() => setCourseMaster(null)} />}
    {draft && <Modal ariaLabel={draft.id ? "자격증 수정" : "자격증 추가"} className={styles.modal} dismissible={!isPending} onClose={() => setDraft(null)} title={draft.id ? "자격증 수정" : "자격증 추가"}><p className={styles.modalDescription}>저장한 내용은 학생 자격증 안내에 표시됩니다.</p><div className={styles.form}>
      <label><span>자격증 이름</span><input autoComplete="off" name="certificationName" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
      <label><span>발급 기관</span><input autoComplete="organization" name="issuer" value={draft.issuer ?? ""} onChange={(event) => setDraft({ ...draft, issuer: event.target.value || null })} /></label>
      <label className={styles.wide}><span>소개</span><textarea name="description" rows={5} value={draft.description ?? ""} onChange={(event) => setDraft({ ...draft, description: event.target.value || null })} /></label>
      <label className={styles.wide}><span>공식 안내 주소</span><input autoComplete="url" name="informationUrl" placeholder="https://example.com/…" type="url" value={draft.informationUrl ?? ""} onChange={(event) => setDraft({ ...draft, informationUrl: event.target.value || null })} /></label>
    </div><div aria-live="polite" className={styles.modalStatus}>{saveError && <span role="alert">요청을 처리하지 못했습니다. {saveError.message}</span>}{!saveError && isPending && <span>변경 사항을 저장하는 중</span>}</div><div className={styles.modalActions}><button className="ghost-button" disabled={isPending} onClick={() => setDraft(null)} type="button">취소</button><button className="primary-button" disabled={!draft.name.trim() || isPending} onClick={() => void save().catch(() => undefined)} type="button">{isPending ? "저장 중…" : "저장"}</button></div></Modal>}
  </section>;
}

function LearningCells({ learning, id }: { learning?: KeyedResources<CertificationLearningData>; id: string }) {
  const data = learning?.data[id];
  const unavailable = !learning || learning.failed.includes(id) ? "확인 불가" : !data ? (learning.isLoading ? "확인 중" : "—") : null;
  const courses = data?.courses ?? [];
  return <>
    <div className={styles.cell} role="cell"><span className={styles.mobileLabel}>연결 과정</span>{unavailable ? <span className={styles.muted}>{unavailable}</span> : courses.length ? <span className={styles.courseNames}>{courses.map((course) => course.name).join(", ")}</span> : <span className={styles.muted}>연결 없음</span>}</div>
    <div className={`${styles.cell} ${styles.countCell}`} role="cell"><span className={styles.mobileLabel}>준비 학생</span>{unavailable ? <span className={styles.muted}>{unavailable}</span> : <span>{data!.preparingStudentCount}명<small className={styles.scope}>{data!.scope === "ASSIGNED_STUDENTS" ? "담당 학생 기준" : "캠퍼스 전체 기준"}</small></span>}</div>
  </>;
}
