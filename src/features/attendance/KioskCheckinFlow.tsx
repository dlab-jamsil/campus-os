import { ArrowLeft, CheckCircle2, Delete, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  KioskCandidate,
  KioskGuardianMatch,
} from "../../entities/attendance/api/attendance-repository";
import { guardianDisplayName, guardianRealName, guardianRelationshipDisplay } from "../../entities/guardian/guardian-display";
import styles from "./KioskCheckinFlow.module.css";

const keypad = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

type KioskCheckinFlowProps = {
  isPending: boolean;
  onCheckIn: (token: string) => Promise<unknown>;
  onLookup: (phoneLastFour: string) => Promise<KioskGuardianMatch[]>;
  onResolveGuardian: (token: string) => Promise<KioskCandidate[]>;
};

export function KioskCheckinFlow({
  isPending,
  onCheckIn,
  onLookup,
  onResolveGuardian,
}: KioskCheckinFlowProps) {
  const [phone, setPhone] = useState("");
  const [guardians, setGuardians] = useState<KioskGuardianMatch[] | null>(null);
  const [candidates, setCandidates] = useState<KioskCandidate[] | null>(null);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState("");

  const reset = () => {
    setPhone("");
    setGuardians(null);
    setCandidates(null);
    setError("");
    setCompleted("");
  };

  useEffect(() => {
    if (!completed) return;
    const timer = window.setTimeout(reset, 5_000);
    return () => window.clearTimeout(timer);
  }, [completed]);

  const updatePhone = (value: string) => {
    setPhone(value.replace(/\D/g, "").slice(0, 4));
    setGuardians(null);
    setCandidates(null);
    setError("");
  };

  const lookup = async () => {
    if (phone.length !== 4) return;
    setError("");
    try {
      const matches = await onLookup(phone);
      if (matches.length === 1) {
        setCandidates(await onResolveGuardian(matches[0].guardianSelectionToken));
      } else {
        setGuardians(matches);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "보호자를 찾지 못했습니다.");
    }
  };

  const selectGuardian = async (guardian: KioskGuardianMatch) => {
    setError("");
    try {
      setCandidates(await onResolveGuardian(guardian.guardianSelectionToken));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "오늘 수업을 확인하지 못했습니다.");
    }
  };

  const checkIn = async (candidate: KioskCandidate) => {
    setError("");
    try {
      await onCheckIn(candidate.candidateToken);
      setCompleted(candidate.maskedStudentName);
      setCandidates(null);
      setGuardians(null);
      setPhone("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "출석을 처리하지 못했습니다.");
    }
  };

  if (completed) {
    return (
      <section className={styles.completed} role="status">
        <CheckCircle2 aria-hidden="true" size={56} />
        <h1>{completed} 학생, 등원 확인됐어요.</h1>
        <p>잠시 후 다음 학생 화면으로 돌아갑니다.</p>
        <button className={styles.nextButton} onClick={reset} type="button">다음 학생</button>
      </section>
    );
  }

  if (candidates) {
    return (
      <section className={styles.flow}>
        <div className={styles.heading}>
          <p>출석할 학생을 선택해 주세요.</p>
          <h1>{candidates.length ? "오늘 수업을 확인했어요" : "출석할 수업이 없어요"}</h1>
        </div>
        {candidates.length > 0 ? (
          <div aria-label="출석할 학생 선택" className={styles.candidates}>
            {candidates.map((candidate) => (
              <button disabled={isPending} key={candidate.candidateToken} onClick={() => void checkIn(candidate)} type="button">
                <span><strong>{candidate.maskedStudentName}</strong><small>{candidate.grade} · {candidate.courseName}</small></span>
                <time>{candidate.scheduledAt.slice(0, 5)}</time>
              </button>
            ))}
          </div>
        ) : <p className={styles.empty} role="status">오늘 출석 가능한 수업이 없습니다. 선생님에게 문의해 주세요.</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.backButton} disabled={isPending} onClick={reset} type="button"><ArrowLeft size={18} /> 다시 입력</button>
      </section>
    );
  }

  if (guardians) {
    return (
      <section className={styles.flow}>
        <div className={styles.heading}>
          <p>{guardians.length ? "같은 번호가 여러 명 확인됐어요." : "입력하신 번호로 확인했어요."}</p>
          <h1>{guardians.length ? "보호자를 선택해 주세요" : "출석할 수업이 없어요"}</h1>
        </div>
        {guardians.length > 0 ? (
          <div aria-label="보호자 선택" className={styles.guardians}>
            {guardians.map((guardian) => (
              <button
                disabled={isPending}
                key={guardian.guardianSelectionToken}
                onClick={() => void selectGuardian(guardian)}
                type="button"
              >
                <strong>{guardianDisplayName({ name: guardian.guardianName, relationship: guardian.relationship })}</strong>
                {guardianRealName(guardian.guardianName) && <small>{guardianRelationshipDisplay(guardian.relationship) ?? "보호자"}</small>}
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.empty} role="status">
            오늘 출석 가능한 수업이 없습니다. 선생님에게 문의해 주세요.
          </p>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.backButton} disabled={isPending} onClick={reset} type="button">
          <ArrowLeft size={18} /> 다시 입력
        </button>
      </section>
    );
  }

  return (
    <form className={styles.flow} onSubmit={(event) => { event.preventDefault(); void lookup(); }}>
      <div className={styles.heading}>
        <p>안녕하세요!</p>
        <h1>보호자 전화번호 뒤 4자리를 입력해 주세요</h1>
      </div>
      <input
        aria-label="보호자 전화번호 뒤 4자리"
        autoComplete="off"
        className={styles.phoneInput}
        inputMode="numeric"
        onChange={(event) => updatePhone(event.target.value)}
        maxLength={4}
        placeholder="뒤 4자리"
        type="tel"
        value={phone}
      />
      <div aria-label="전화번호 숫자 키패드" className={styles.keypad} role="group">
        {keypad.map((digit) => <button disabled={isPending || phone.length >= 4} key={digit} onClick={() => updatePhone(`${phone}${digit}`)} type="button">{digit}</button>)}
        <button disabled={isPending || phone.length === 0} onClick={() => updatePhone("")} type="button">입력 지우기</button>
        <button disabled={isPending || phone.length >= 4} onClick={() => updatePhone(`${phone}0`)} type="button">0</button>
        <button aria-label="한 자리 지우기" disabled={isPending || phone.length === 0} onClick={() => updatePhone(phone.slice(0, -1))} type="button"><Delete size={26} /></button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={styles.lookupButton} disabled={phone.length !== 4 || isPending} type="submit"><Search size={20} /> {isPending ? "확인 중" : "출석 확인"}</button>
    </form>
  );
}
