import { guardianRole } from "../../entities/guardian/guardian-display";
import { useEffect, useMemo, useRef, useState } from "react";
import { PhoneCall } from "lucide-react";
import type { FeedbackContact, FeedbackContactChannel, FeedbackPhase, FeedbackTarget } from "../../entities/feedback/api/feedback-mapper";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import { isApiError } from "../../shared/api/api-error";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import styles from "./FeedbackContactRecorder.module.css";

type Guardian = StudentDetail["guardians"][number];
const channels: { value: FeedbackContactChannel; label: string }[] = [
  { value: "phone", label: "전화" },
  { value: "kakao", label: "카카오톡" },
  { value: "inPerson", label: "대면" },
  { value: "other", label: "기타" },
];
const localNow = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function FeedbackContactRecorder({ canWrite, guardians, history, isPending, onRecord, phase, target }: {
  canWrite: boolean;
  guardians: Guardian[];
  history: FeedbackContact[];
  isPending: boolean;
  onRecord: (input: { target: FeedbackTarget; phase: FeedbackPhase; channel: FeedbackContactChannel; guardianRelationId?: string; contactedAt: string; note: string; idempotencyKey: string }) => Promise<FeedbackContact>;
  phase: FeedbackPhase;
  target: FeedbackTarget;
}) {
  const [channel, setChannel] = useState<FeedbackContactChannel>("phone");
  const [guardianRelationId, setGuardianRelationId] = useState(guardians.find((item) => item.primary)?.relationId ?? "");
  const [contactedAt, setContactedAt] = useState(localNow);
  const [note, setNote] = useState("");
  // 학기 피드백 문자 작성기를 없앤 뒤 이 영역에서 남은 유일한 입력이므로 작성 중 내용을 보호한다.
  useUnsavedChanges(note.trim().length > 0);
  const [records, setRecords] = useState(history);
  const [error, setError] = useState("");
  const keyRef = useRef(crypto.randomUUID());
  useEffect(() => setRecords(history), [history]);
  useEffect(() => {
    const primary = guardians.find((item) => item.primary);
    if (guardianRelationId && !guardians.some((item) => item.relationId === guardianRelationId)) setGuardianRelationId(primary?.relationId ?? "");
  }, [guardianRelationId, guardians]);
  const visible = useMemo(() => records
    .filter((record) => record.enrollmentId === target.enrollmentId && record.semesterId === target.semester.id && record.phase === phase)
    .sort((left, right) => right.contactedAt.localeCompare(left.contactedAt)), [phase, records, target.enrollmentId, target.semester.id]);

  const submit = async () => {
    if (!note.trim()) return;
    setError("");
    try {
      const saved = await onRecord({
        target,
        phase,
        channel,
        guardianRelationId: guardianRelationId || undefined,
        contactedAt: new Date(contactedAt).toISOString(),
        note: note.trim(),
        idempotencyKey: keyRef.current,
      });
      setRecords((current) => [saved, ...current.filter((record) => record.id !== saved.id)]);
      setNote("");
      setContactedAt(localNow());
      keyRef.current = crypto.randomUUID();
    } catch (cause) {
      setError(isApiError(cause) && cause.status === 403
        ? "이 학생의 연락 기록을 남길 권한이 없습니다."
        : "연락 기록을 저장하지 못했습니다. 입력 내용은 유지되므로 다시 시도해 주세요.");
    }
  };

  return <section className={styles.recorder} aria-label="별도 연락 기록">
    <div className={styles.history} aria-label="선택한 단계의 연락 기록">
      {visible.length === 0 ? <div className="empty-state">이 단계에 남긴 별도 연락 기록이 없습니다.</div> : visible.map((record) => <article key={record.id}>
        <div><PhoneCall size={15} /><strong>{record.channelLabel}</strong><span>{record.guardianRelationId ? guardianRole(guardians.find((guardian) => guardian.relationId === record.guardianRelationId)) : "학생 또는 대상 미지정"}</span></div>
        <p>{record.note}</p>
        <small>{record.actor.name} · {new Date(record.contactedAt).toLocaleString("ko-KR")}</small>
      </article>)}
    </div>
    <div className={styles.form}>
      <div className={styles.context}><strong>{target.course.name} · {target.phases.find((slot) => slot.phase === phase)?.phaseLabel}</strong><span>저장하면 이 단계가 연락 완료로 처리됩니다.</span></div>
      <div className={styles.fields}>
        <label><span>연락 방법</span><select disabled={!canWrite || isPending} value={channel} onChange={(event) => setChannel(event.target.value as FeedbackContactChannel)}>{channels.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label><span>연락 대상</span><select disabled={!canWrite || isPending} value={guardianRelationId} onChange={(event) => setGuardianRelationId(event.target.value)}><option value="">학생 또는 대상 미지정</option>{guardians.map((guardian) => <option key={guardian.relationId} value={guardian.relationId}>{[guardianRole(guardian), guardian.phone, guardian.primary && "대표"].filter(Boolean).join(" · ")}</option>)}</select></label>
        <label><span>연락 시각</span><input disabled={!canWrite || isPending} max={localNow()} type="datetime-local" value={contactedAt} onChange={(event) => setContactedAt(event.target.value)} /></label>
      </div>
      <label className={styles.note}><span>연락 내용</span><textarea aria-label="별도 연락 내용" disabled={!canWrite || isPending} maxLength={2000} onChange={(event) => setNote(event.target.value)} placeholder="전달한 내용과 다음에 확인할 사항을 남겨 주세요." rows={4} value={note} /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}><button className="primary-button" disabled={!canWrite || isPending || !contactedAt || !note.trim()} onClick={() => void submit()} type="button">{isPending ? "저장 중…" : "연락 기록 저장"}</button></div>
    </div>
  </section>;
}
