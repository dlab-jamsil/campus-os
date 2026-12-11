import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { guardianDisplayName } from "../../entities/guardian/guardian-display";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { IconButton } from "../../shared/ui/IconButton";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { guardianDraft, profileDraft, relationshipOptions, type StudentEditControl } from "./student-edit-model";
import styles from "./StudentEditPanel.module.css";

type Props = {
  student: StudentDetail; control: StudentEditControl; onClose: () => void;
  onSaveProfile: (input: StudentProfileInput) => Promise<void>;
  onSaveGuardians: (input: { studentId: string; guardians: GuardianRelationInput[] }) => Promise<void>;
};

export function StudentEditPanel({ student, control, onClose, onSaveProfile, onSaveGuardians }: Props) {
  // Keep drafts stable while each independent endpoint refreshes the reading panel.
  const [baseline] = useState(() => ({ profile: profileDraft(student), guardians: guardianDraft(student), stageId: control.currentStageId }));
  const [profile, setProfile] = useState(baseline.profile);
  const [guardians, setGuardians] = useState(baseline.guardians);
  const [stageId, setStageId] = useState(baseline.stageId);
  const [classId, setClassId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(getKoreaDateTimeParts().date);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const [completed, setCompleted] = useState<string[]>([]);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const title = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, [confirming]);
  const profileChanged = JSON.stringify(profile) !== JSON.stringify(baseline.profile);
  const guardiansChanged = JSON.stringify(guardians) !== JSON.stringify(baseline.guardians);
  const stageChanged = stageId !== baseline.stageId && Boolean(stageId);
  const changes = [profileChanged && "기본정보", guardiansChanged && "보호자 관계", stageChanged && "현재 과정·단계", classId && "반 추가"].filter(Boolean) as string[];
  const { confirmDiscard, guard } = useUnsavedChanges(changes.length > 0 || pending);
  const validGuardians = !guardiansChanged || (guardians.length > 0 && guardians.filter(g => g.primary).length === 1 && guardians.every(g => /^01[016789]-?\d{3,4}-?\d{4}$/.test(g.phone ?? "")));
  const updateGuardian = (index: number, next: Partial<GuardianRelationInput>) => setGuardians(items => items.map((item, i) => i === index ? { ...item, ...next } : item));
  const save = async () => {
    if (pending || failure) return;
    setPending(true);
    const saved: string[] = [];
    const run = async (label: string, action: () => Promise<void>) => { if (!mounted.current) throw new Error("편집 화면이 닫혀 저장을 중단했습니다."); await action(); if (!mounted.current) throw new Error("편집 화면이 닫혀 나머지 저장을 중단했습니다."); saved.push(label); setCompleted([...saved]); };
    try {
      if (profileChanged) await run("기본정보", () => onSaveProfile(profile));
      if (guardiansChanged) await run("보호자 관계", () => onSaveGuardians({ studentId: student.id, guardians }));
      if (stageChanged) await run("현재 과정·단계", () => control.onUpdateStage(stageId));
      if (classId) await run("반 추가", () => control.onAddClass({ studentId: student.id, classId, effectiveDate, idempotencyKey }));
      onClose();
    } catch (cause) {
      if (!mounted.current) return;
      control.onReload();
      setFailure(cause instanceof Error ? cause.message : "저장하지 못했습니다.");
    } finally { setPending(false); }
  };
  return <section className={styles.editor} aria-label="학생 편집 패널">
    <header><h3 ref={title} tabIndex={-1}>{confirming ? "변경 내용 확인" : "학생 정보 편집"}</h3><button className="ghost-button" disabled={pending} onClick={() => confirmDiscard(onClose)} type="button">편집 취소</button></header>
    {failure && <div role="alert"><p>{failure}</p><p>{completed.length ? `저장 완료: ${completed.join(", ")}.` : "저장 결과를 최신 정보에서 확인해 주세요."} 나머지 항목은 저장을 중단했습니다.</p><button className="ghost-button" onClick={() => confirmDiscard(onClose)} type="button">최신 정보로 돌아가기</button></div>}
    {confirming ? <div className={styles.review}>
      <p>{student.name} 학생의 다음 항목을 변경합니다.</p>
      <ul>{changes.map(label => <li key={label}>{label}</li>)}</ul>
      {profileChanged && <dl>{([ ["이름", "name"], ["학교", "schoolName"], ["학년", "grade"], ["생년월일", "birthDate"], ["학생 연락처", "phone"], ["이메일", "email"], ["주소", "address"], ["내부 메모", "memo"] ] as const).filter(([, key]) => profile[key] !== baseline.profile[key]).map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{baseline.profile[key] || "미등록"} → {profile[key] || "미등록"}</dd></div>)}</dl>}
      {guardiansChanged && <p>보호자: {guardians.map(g => `${guardianDisplayName(g)}${g.primary ? " (대표)" : ""}`).join(", ")}. 이 학생의 보호자 관계와 연락 정보를 갱신합니다.</p>}
      {stageChanged && <p>현재 단계: {control.stages.find(s => s.id === baseline.stageId)?.label || "미등록"} → {control.stages.find(s => s.id === stageId)?.label}</p>}
      {classId && <p>{control.classes.find(c => c.id === classId)?.name}에 {effectiveDate}부터 수강 등록합니다. 기존 수강은 유지됩니다.</p>}
      <p>항목별로 순서대로 저장합니다. 중간에 실패하면 앞서 저장된 항목은 유지됩니다. 재원 상태와 등록 확정은 별도 작업입니다.</p>
      <footer><button className="ghost-button" disabled={pending || Boolean(failure)} onClick={() => setConfirming(false)} type="button">계속 편집</button><button className="primary-button" disabled={pending || Boolean(failure)} onClick={() => void save()} type="button">{pending ? "저장 중…" : "변경 사항 저장"}</button></footer>
    </div> : <>
      <fieldset disabled={pending}><legend>기본정보</legend><div className={styles.grid}>
        <label>이름<input value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} /></label>
        <label>생년월일<input type="date" value={profile.birthDate ?? ""} onChange={e => setProfile({ ...profile, birthDate: e.target.value as StudentProfileInput["birthDate"] || null })} /></label>
        {([ ["학교", "schoolName"], ["학년", "grade"], ["학생 연락처", "phone"], ["이메일", "email"], ["주소", "address"] ] as const).map(([label, key]) => <label key={key}>{label}<input value={profile[key] ?? ""} onChange={e => setProfile({ ...profile, [key]: e.target.value || null })} /></label>)}
        <label className={styles.wide}>내부 메모<textarea rows={3} value={profile.memo ?? ""} onChange={e => setProfile({ ...profile, memo: e.target.value || null })} /></label>
      </div></fieldset>
      <fieldset disabled={pending}><legend>보호자 관계</legend>
        {guardians.map((guardian, index) => <div className={styles.guardian} key={guardian.guardianId ?? index}>
          <strong>보호자 {index + 1}{guardian.primary ? " · 대표" : ""}</strong>
          <div className={styles.grid}>
            <label>보호자명<input aria-label={`보호자 ${index + 1} 이름`} value={guardian.name ?? ""} onChange={e => updateGuardian(index, { name: e.target.value })} /></label>
            <label>전화번호<input aria-label={`보호자 ${index + 1} 전화번호`} inputMode="tel" value={guardian.phone ?? ""} onChange={e => updateGuardian(index, { phone: e.target.value })} /></label>
            <label>관계<select aria-label={`보호자 ${index + 1} 관계`} value={guardian.relationship} onChange={e => updateGuardian(index, { relationship: e.target.value as GuardianRelationInput["relationship"] })}>{relationshipOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>연락 메모<input aria-label={`보호자 ${index + 1} 연락 메모`} value={guardian.contactMemo ?? ""} onChange={e => updateGuardian(index, { contactMemo: e.target.value || null })} /></label>
          </div>
          <div className={styles.actions}><label className={styles.radio}><input type="radio" name="primary-guardian" checked={guardian.primary} onChange={() => setGuardians(items => items.map((item, i) => ({ ...item, primary: i === index })))} />대표 보호자</label>{!guardian.primary && <IconButton label={`${guardian.name || `새 보호자 ${index + 1}`} 보호자 삭제`} onClick={() => setGuardians(items => items.filter((_, i) => i !== index))}><Trash2 aria-hidden="true" size={16} /></IconButton>}</div>
        </div>)}
        <button className="ghost-button" type="button" onClick={() => setGuardians(items => [...items, { name: "", phone: "", contactMemo: null, relationship: "MOTHER", primary: items.length === 0 }])}>보호자 추가</button>
        {!validGuardians && <p>보호자 휴대전화 번호와 대표 보호자 1명을 확인해 주세요.</p>}
      </fieldset>
      <fieldset disabled={pending}><legend>현재 과정·단계</legend>
        {control.stageError && <p role="alert">단계를 불러오지 못했습니다. 읽기 화면에서 다시 불러와 주세요.</p>}
        <label>현재 단계<select disabled={!control.canUpdateStage || control.stageLoading || Boolean(control.stageError)} value={stageId} onChange={e => setStageId(e.target.value)}><option value="" disabled>단계 미등록</option>{control.stages.map(stage => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></label>
        <ul>{student.enrollments.map(item => <li key={item.id}>{item.courseName} · {item.className} · {item.instructor?.name ?? "강사 미배정"}</li>)}</ul>
      </fieldset>
      <fieldset disabled={pending}><legend>반 추가</legend><div className={styles.grid}>
        <label>추가할 반<select value={classId} onChange={e => setClassId(e.target.value)}><option value="">추가하지 않음</option>{control.classes.filter(item => !student.enrollments.some(enrollment => enrollment.classId === item.id)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {classId && <label>수강 시작일<input type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} /></label>}
      </div></fieldset>
      <footer><span>{changes.length}개 항목 변경</span><button className="primary-button" disabled={!changes.length || !profile.name.trim() || !validGuardians || Boolean(classId && !effectiveDate)} onClick={() => setConfirming(true)} type="button">변경 내용 확인</button></footer>
    </>}{guard}
  </section>;
}
