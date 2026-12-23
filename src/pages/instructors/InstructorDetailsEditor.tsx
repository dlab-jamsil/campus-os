import { Plus } from "lucide-react";
import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { InstructorClassCandidate, InstructorProfile } from "../../entities/teacher/api/instructor-repository";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { runAsyncAction } from "../../shared/lib/async-action";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./InstructorsPage.module.css";

const dayOptions = [
  ["MONDAY", "월"], ["TUESDAY", "화"], ["WEDNESDAY", "수"], ["THURSDAY", "목"],
  ["FRIDAY", "금"], ["SATURDAY", "토"], ["SUNDAY", "일"],
] as const;

function createDraft(profile: InstructorProfile | null) {
  return profile && {
    ...profile,
    availabilities: profile.availabilities.map((slot, index) => ({ ...slot, rowKey: `saved-${index}` })),
  };
}

export function InstructorDetailsEditor({ classes, classesError, classesLoading, courseOptions, instructorId, isPending, onNotify, onRetryClasses, onRetryProfile, onSaveClasses, onSaveProfile, profile, profileError, profileLoading }: {
  classes: InstructorClassCandidate[] | null;
  classesError: Error | null;
  classesLoading: boolean;
  courseOptions: { id: string; name: string }[];
  instructorId: string;
  isPending: boolean;
  onNotify: (message: string) => void;
  onRetryClasses: () => void;
  onRetryProfile: () => void;
  onSaveClasses: (selectedClassIds: string[]) => Promise<void>;
  onSaveProfile: (profile: InstructorProfile) => Promise<void>;
  profile: InstructorProfile | null;
  profileError: Error | null;
  profileLoading: boolean;
}) {
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingClasses, setEditingClasses] = useState(false);
  const [draft, setDraft] = useState(() => createDraft(profile));
  const nextRow = useRef(0);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);

  useEffect(() => {
    setDraft(createDraft(profile));
  }, [profile]);

  useEffect(() => {
    setSelectedClassIds((classes ?? []).filter((item) => item.instructorId === instructorId).map((item) => item.id));
  }, [classes, instructorId]);

  const addAvailability = () => {
    if (!draft) return;
    const slot = { rowKey: `new-${nextRow.current++}`, dayOfWeek: "MONDAY", startsAt: "09:00", endsAt: "12:00" };
    setDraft({ ...draft, availabilities: [...draft.availabilities, slot] });
  };

  const updateAvailability = (index: number, field: "dayOfWeek" | "startsAt" | "endsAt", value: string) => {
    setDraft((current) => current && ({ ...current, availabilities: current.availabilities.map((slot, slotIndex) => slotIndex === index ? { ...slot, [field]: value } : slot) }));
  };

  return <div className={styles.detailGrid}>
    <section className={styles.editorSection}>
      {(profileLoading || profileError || !draft) ? <div className={styles.detailState}><AsyncStateNotice error={profileError} isLoading={profileLoading} isPending={false} onRetry={profileError ? onRetryProfile : undefined} />{!profileLoading && !profileError && <span>강사 프로필을 준비하고 있습니다.</span>}</div> : <>
      <div className={styles.editorHeading}><div><h4>프로필과 담당 과정</h4></div><div className={styles.headingActions}>{editingProfile ? <><button className="ghost-button" disabled={isPending} onClick={() => { setDraft(createDraft(profile)); setEditingProfile(false); }} type="button">프로필 취소</button><button className="primary-button" disabled={isPending} onClick={() => void runAsyncAction(async () => { await onSaveProfile({ ...draft, availabilities: draft.availabilities.map(({ rowKey, ...slot }) => slot) }); setEditingProfile(false); }, onNotify)} type="button">프로필 저장</button></> : <IconButton label="프로필 편집" disabled={isPending} onClick={() => setEditingProfile(true)} type="button"><Pencil aria-hidden="true" size={17} /></IconButton>}</div></div>
      {editingProfile ? <fieldset className={styles.editFields} disabled={isPending}>
      <div className={styles.formGrid}>
        <label><span>전화번호</span><input maxLength={20} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} value={draft.phone} /></label>
        <label><span>재직 상태</span><select onChange={(event) => setDraft({ ...draft, employmentStatus: event.target.value as InstructorProfile["employmentStatus"] })} value={draft.employmentStatus}><option value="ACTIVE">재직</option><option value="LEAVE">휴직</option><option value="RETIRED">퇴직</option></select></label>
        <label className={styles.fullField}><span>메모</span><textarea maxLength={500} onChange={(event) => setDraft({ ...draft, memo: event.target.value })} rows={3} value={draft.memo} /></label>
      </div>
      <fieldset className={styles.choiceField}><legend>담당 과정</legend><div className={styles.choiceGrid}>{courseOptions.map((course) => <label key={course.id}><input checked={draft.courseIds.includes(course.id)} onChange={(event) => setDraft({ ...draft, courseIds: event.target.checked ? [...draft.courseIds, course.id] : draft.courseIds.filter((id) => id !== course.id) })} type="checkbox" />{course.name}</label>)}</div></fieldset>
      <div className={styles.availabilityHeading}><strong>가능 시간</strong><IconButton label="시간 추가" onClick={addAvailability} type="button"><Plus aria-hidden="true" size={17} /></IconButton></div>
      <div className={styles.availabilityList}>{draft.availabilities.map((slot, index) => <div key={slot.rowKey}>
        <select aria-label={`가능 요일 ${index + 1}`} onChange={(event) => updateAvailability(index, "dayOfWeek", event.target.value)} value={slot.dayOfWeek}>{dayOptions.map(([value, label]) => <option key={value} value={value}>{label}요일</option>)}</select>
        <input aria-label={`시작 시각 ${index + 1}`} onChange={(event) => updateAvailability(index, "startsAt", event.target.value)} type="time" value={slot.startsAt} />
        <span>–</span>
        <input aria-label={`종료 시각 ${index + 1}`} onChange={(event) => updateAvailability(index, "endsAt", event.target.value)} type="time" value={slot.endsAt} />
        <IconButton label={`가능 시간 ${index + 1} 삭제`} onClick={() => setDraft({ ...draft, availabilities: draft.availabilities.filter((_, slotIndex) => slotIndex !== index) })} tone="danger"><Trash2 aria-hidden="true" size={16} /></IconButton>
      </div>)}</div>
      </fieldset> : <dl className={styles.profileFacts}>
        <div><dt>전화번호</dt><dd>{draft.phone || "등록하지 않음"}</dd></div>
        <div><dt>재직 상태</dt><dd>{{ ACTIVE: "재직", LEAVE: "휴직", RETIRED: "퇴직" }[draft.employmentStatus]}</dd></div>
        <div><dt>담당 과정</dt><dd>{draft.courseIds.map((id) => courseOptions.find((course) => course.id === id)?.name ?? "과정명 미확인").join(", ") || "배정된 과정 없음"}</dd></div>
        <div><dt>가능 시간</dt><dd>{draft.availabilities.length ? draft.availabilities.map((slot, index) => <span key={index}>{dayOptions.find(([day]) => day === slot.dayOfWeek)?.[1] ?? slot.dayOfWeek} {slot.startsAt}–{slot.endsAt}</span>) : "등록하지 않음"}</dd></div>
        <div><dt>메모</dt><dd>{draft.memo || "등록하지 않음"}</dd></div>
      </dl>}
      </>}
    </section>

    <section className={styles.editorSection}>
      {(classesLoading || classesError || !classes) ? <div className={styles.detailState}><AsyncStateNotice error={classesError} isLoading={classesLoading} isPending={false} onRetry={classesError ? onRetryClasses : undefined} />{!classesLoading && !classesError && <span>담당 반 정보를 준비하고 있습니다.</span>}</div> : <>
      <div className={styles.editorHeading}><div><h4>담당 반</h4><span>저장 즉시 강사의 시간표와 담당 학생 범위가 바뀝니다.</span></div><div className={styles.headingActions}>{editingClasses ? <><button className="ghost-button" disabled={isPending} onClick={() => { setSelectedClassIds(classes.filter((item) => item.instructorId === instructorId).map((item) => item.id)); setEditingClasses(false); }} type="button">담당 반 취소</button><button className="primary-button" disabled={isPending} onClick={() => void runAsyncAction(async () => { await onSaveClasses(selectedClassIds); setEditingClasses(false); }, onNotify)} type="button">담당 반 저장</button></> : <IconButton label="담당 반 편집" disabled={isPending} onClick={() => setEditingClasses(true)} type="button"><Pencil aria-hidden="true" size={17} /></IconButton>}</div></div>
      <div className={styles.classList}>{classes.filter((item) => editingClasses || item.instructorId === instructorId).map((item) => {
        const checked = selectedClassIds.includes(item.id);
        const anotherInstructor = item.instructorId && item.instructorId !== instructorId;
        return <label key={item.id}>{editingClasses && <input disabled={isPending} checked={checked} onChange={(event) => setSelectedClassIds(event.target.checked ? [...selectedClassIds, item.id] : selectedClassIds.filter((id) => id !== item.id))} type="checkbox" />}<span><strong>{item.name}</strong><small>{dayOptions.find(([day]) => day === item.dayOfWeek)?.[1] ?? item.dayOfWeek} {item.startTime}{item.room ? ` · ${item.room}` : ""}{anotherInstructor ? " · 다른 강사 담당(재배정)" : ""}</small></span></label>;
      })}{(editingClasses ? classes.length === 0 : !classes.some((item) => item.instructorId === instructorId)) && <div className="empty-state">{editingClasses ? "배정할 수 있는 반이 없습니다." : "담당 반이 없습니다."}</div>}</div>
      </>}
    </section>
  </div>;
}
