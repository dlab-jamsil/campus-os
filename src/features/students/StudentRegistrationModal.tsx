import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useMemo, useState, type FormEvent } from "react";
import type { GuardianRelationshipDto } from "../../entities/student/api/student-directory-dto";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import type { SeatHoldLoader } from "../../entities/student/api/student-lifecycle-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { SeatHoldNotice } from "./SeatHoldNotice";
import type { StudentOnboardingInput } from "../../entities/student/api/student-directory-repository";
import { Modal } from "../../shared/ui/Modal";
import styles from "./StudentRegistrationModal.module.css";

type ClassOption = { id: string; name: string; courseId: string; courseName: string };
type StageOption = { id: string; courseId: string; label: string };
type GuardianDraft = { phone: string; contactMemo: string; relationship: GuardianRelationshipDto };

const gradeOptions = ["초1", "초2", "초3", "초4", "초5", "초6", "중1", "중2", "중3", "고1", "고2", "고3"];
const relationships: { value: GuardianRelationshipDto; label: string }[] = [
  { value: "MOTHER", label: "모" }, { value: "FATHER", label: "부" }, { value: "GRANDMOTHER", label: "조모" },
  { value: "GRANDFATHER", label: "조부" }, { value: "SIBLING", label: "형제자매" }, { value: "OTHER", label: "기타" },
];
const emptyGuardian = (relationship: GuardianRelationshipDto): GuardianDraft => ({ phone: "", contactMemo: "", relationship });

export function StudentRegistrationModal({ onMultiple, classes, error, isPending, onClose, onSubmit, stages, sessions = [], seatHolds }: {
  onMultiple: () => void; classes: ClassOption[]; error: Error | null; isPending: boolean; onClose: () => void;
  sessions?: ScheduleSession[]; seatHolds?: SeatHoldLoader;
  onSubmit: (input: StudentOnboardingInput) => Promise<void>; stages: StageOption[];
}) {
  const [name, setName] = useState("");
  const [paymentPhone, setPaymentPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [grade, setGrade] = useState("");
  const today = getKoreaDateTimeParts().date;
  const [status, setStatus] = useState<"ACTIVE" | "WAITING">("ACTIVE");
  const [firstClassDate, setFirstClassDate] = useState(today);
  const [classId, setClassId] = useState("");
  const [initialStageId, setInitialStageId] = useState("");
  const [memo, setMemo] = useState("");
  const [primary, setPrimary] = useState<GuardianDraft>(emptyGuardian("MOTHER"));
  const [additional, setAdditional] = useState<GuardianDraft | null>(null);
  const dirty = Boolean(paymentPhone || name || birthDate || schoolName || grade || classId || initialStageId || memo || status !== "ACTIVE" || firstClassDate !== today || primary.phone || primary.contactMemo || primary.relationship !== "MOTHER" || additional);
  const { confirmDiscard } = useUnsavedChanges(dirty);
  const close = () => confirmDiscard(onClose);
  const selectedClass = classes.find((item) => item.id === classId);
  const classSessions = sessions.filter((item) => item.classId === classId && item.type === "regular" && item.status !== "cancelled").sort((a, b) => a.date.localeCompare(b.date));
  const lastSessionDate = classSessions[classSessions.length - 1]?.date;
  const firstIndex = classSessions.findIndex((item) => item.date >= firstClassDate);
  const availableStages = useMemo(() => stages.filter((stage) => stage.courseId === selectedClass?.courseId), [selectedClass?.courseId, stages]);
  const phoneValid = (phone: string) => /^01[016789]-?\d{3,4}-?\d{4}$/.test(phone);
  const additionalValid = !additional || (!additional.contactMemo.trim() && !additional.phone.trim()) || phoneValid(additional.phone);
  const canSubmit = Boolean(name.trim() && grade && classId && firstClassDate >= today && phoneValid(primary.phone) && additionalValid && (!paymentPhone || phoneValid(paymentPhone)));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    const guardianInputs = [primary, ...(additional?.phone.trim() ? [additional] : [])];
    await onSubmit({
      name: name.trim(), birthDate: birthDate ? birthDate as StudentOnboardingInput["birthDate"] : null,
      schoolName: schoolName.trim() || null, grade, paymentPhone: paymentPhone || null, phone: null, email: null, address: null, memo: memo.trim() || null,
      status, classId, initialStageId: initialStageId || null, firstClassDate,
      guardians: guardianInputs.map((guardian, index) => ({ name: null, phone: guardian.phone.trim(),
        contactMemo: guardian.contactMemo.trim() || null,
        relationship: guardian.relationship, primary: index === 0 })),
    });
  };

  const guardianFields = (guardian: GuardianDraft, onChange: (value: GuardianDraft) => void, prefix: string) => <div className={styles.guardianGrid}>
    <label><span>관계</span><select aria-label={`${prefix} 관계`} onChange={(event) => onChange({ ...guardian, relationship: event.target.value as GuardianRelationshipDto })} value={guardian.relationship}>{relationships.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
    <label><span>연락처{prefix === "대표 보호자" ? " (필수)" : ""}</span><input required={prefix === "대표 보호자" || Boolean(guardian.contactMemo.trim())} pattern="01[016789]-?[0-9]{3,4}-?[0-9]{4}" aria-describedby={`${prefix.replace(/ /g, "-")}-phone-help`} aria-invalid={Boolean(guardian.phone) && !phoneValid(guardian.phone)} aria-label={`${prefix} 연락처`} inputMode="tel" onChange={(event) => onChange({ ...guardian, phone: event.target.value })} placeholder="010-0000-0000" value={guardian.phone} /><small id={`${prefix.replace(/ /g, "-")}-phone-help`}>{guardian.phone && !phoneValid(guardian.phone) ? "휴대폰 번호를 확인해 주세요. 예: 010-0000-0000" : "휴대폰 번호를 입력하세요. 예: 010-0000-0000"}</small></label>
    <label className={styles.wide}><span>연락 메모</span><input aria-label={`${prefix} 연락 메모`} onChange={(event) => onChange({ ...guardian, contactMemo: event.target.value })} value={guardian.contactMemo} /></label>
  </div>;

  return <Modal headerAction={<button className="ghost-button" disabled={isPending} onClick={() => confirmDiscard(onMultiple)} type="button">여러 명 등록</button>} ariaLabel="학생 등록" placement="drawer" className={styles.modal} dismissible={!isPending} onClose={close} title="학생 등록">
    <form className={styles.form} onSubmit={(event) => void submit(event).catch(() => undefined)}>
      <fieldset disabled={isPending} className={styles.fields}><div className={styles.profileGrid}>
        <label><span>학생명 (필수)</span><input aria-label="학생명" required autoFocus onChange={(event) => setName(event.target.value)} value={name} /></label>
        <label><span>학년 (필수)</span><select aria-label="학년" required onChange={(event) => setGrade(event.target.value)} value={grade}><option value="">학년 선택</option>{gradeOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label><span>결제 연락처</span><input inputMode="tel" onChange={event => setPaymentPhone(event.target.value)} value={paymentPhone} aria-invalid={!!paymentPhone && !phoneValid(paymentPhone)} />{paymentPhone && !phoneValid(paymentPhone) && <small>휴대폰 번호를 확인해 주세요.</small>}</label>
        <label><span>생년월일</span><input onChange={(event) => setBirthDate(event.target.value)} type="date" value={birthDate} /></label>
        <label><span>학교</span><input onChange={(event) => setSchoolName(event.target.value)} value={schoolName} /></label>
        <label><span>최초 반 (필수)</span><select required aria-label="최초 반" onChange={(event) => { setClassId(event.target.value); setInitialStageId(""); }} value={classId}><option value="">반 선택</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.courseName}</option>)}</select></label>
        <label><span>초기 단계</span><select aria-label="초기 단계" disabled={!classId} onChange={(event) => setInitialStageId(event.target.value)} value={initialStageId}><option value="">진단 필요</option>{availableStages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label><span>등록 상태</span><select value={status} onChange={(event) => setStatus(event.target.value as "ACTIVE" | "WAITING")}><option value="ACTIVE">재원</option><option value="WAITING">대기</option></select></label>
        <label><span>첫 수업일 (필수)</span><input type="date" min={today} required value={firstClassDate} onChange={(event) => setFirstClassDate(event.target.value)} /></label>
      </div>
      {classId && <section className={styles.join} aria-label="학기 중간 합류">
        {classSessions.length > 0 && <label><span>첫 수업 회차 선택</span><select aria-label="첫 수업 회차 선택" value={classSessions.some((session) => session.date === firstClassDate) ? firstClassDate : ""} onChange={(event) => { if (event.target.value) setFirstClassDate(event.target.value); }}><option value="">날짜로 지정</option>{classSessions.map((session, index) => <option key={session.id} value={session.date} disabled={session.date < today}>{index + 1}회차 · {session.date} {session.startsAt.slice(0, 5)}</option>)}</select></label>}
        {firstIndex >= 0 && <p>{firstIndex + 1}회차부터 합류 · 남은 정규 수업 {classSessions.length - firstIndex}회</p>}
        <p>첫 수업일 이전 회차는 출결·출석률에서 제외합니다. 초기 피드백은 첫 수업 14일 뒤로 조정하며, 중간 피드백과 14일 미만으로 겹치면 중간 단계를 건너뜁니다.</p>
        {seatHolds && firstClassDate && <SeatHoldNotice classId={classId} from={firstClassDate} to={lastSessionDate && lastSessionDate > firstClassDate ? lastSessionDate : firstClassDate} load={seatHolds} />}
      </section>}
      <section className={styles.guardianSection}><h3>대표 보호자</h3>{guardianFields(primary, setPrimary, "대표 보호자")}</section>
      <button className="ghost-button" onClick={() => { if (additional && (additional.phone || additional.contactMemo)) confirmDiscard(() => setAdditional(null)); else setAdditional(additional ? null : emptyGuardian("FATHER")); }} type="button">{additional ? "추가 보호자 닫기" : "추가 보호자 입력"}</button>
      {additional && <section className={styles.guardianSection}><h3>추가 보호자</h3>{guardianFields(additional, setAdditional, "추가 보호자")}</section>}
      <label className={styles.memo}><span>학생 메모</span><textarea onChange={(event) => setMemo(event.target.value)} rows={3} value={memo} /></label>
      </fieldset>
      {!additionalValid && <p className={styles.error} role="status">추가 보호자의 휴대폰 번호를 확인해 주세요. 예: 010-0000-0000</p>}
      {classes.length === 0 && <p className={styles.error} role="alert">등록 가능한 반이 없습니다. 먼저 시간표에서 반을 준비해 주세요.</p>}
      {error && <p className={styles.error} role="alert">{error.message}</p>}
      <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={close} type="button">취소</button><button className="primary-button" disabled={classes.length === 0 || isPending} type="submit">{isPending ? "등록 중" : "등록"}</button></div>
    </form>
  </Modal>;
}
