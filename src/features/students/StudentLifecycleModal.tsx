import type { ReactNode } from "react";
import { useRef, useState, type FormEvent } from "react";
import type { LifecycleInput, SeatHoldLoader, StudentLifecycle, StudentStatusPeriod } from "../../entities/student/api/student-lifecycle-repository";
import { lifecycleFailureLabels } from "../../entities/student/student-lifecycle-labels";
import { isApiError } from "../../shared/api/api-error";
import { parseApiErrorDto, WireContractError } from "../../shared/api/wire-contract";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { Modal } from "../../shared/ui/Modal";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import type { LifecycleClassOption } from "./StudentLifecyclePanel";
import { SeatHoldNotice } from "./SeatHoldNotice";
import styles from "./StudentLifecycleModal.module.css";

const titles = { pauses: "휴원 등록", withdrawals: "퇴원 처리", returns: "복귀 처리", "status-cancellations": "예약 취소" };
const shiftDate = (value: string, days: number) => { const date = new Date(`${value}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10); };
const resultUncertain = (cause: unknown) => cause instanceof WireContractError || (isApiError(cause) && ["network", "timeout", "invalid-response", "server"].includes(cause.kind));
function explainError(cause: unknown) {
  if (resultUncertain(cause)) return "처리 결과를 확인하지 못했습니다. 같은 내용으로 다시 시도하면 중복 등록하지 않습니다. 상태를 새로고침해 먼저 확인할 수 있습니다.";
  if (isApiError(cause)) {
    if (cause.status === 409) {
      try {
        const details = parseApiErrorDto(cause.details);
        if (details.code === "STUDENT_RETURN_CONFLICT" && details.message in lifecycleFailureLabels) return lifecycleFailureLabels[details.message as keyof typeof lifecycleFailureLabels];
      } catch { /* Use the safe conflict message. */ }
      return "다른 변경이나 예약과 겹칩니다. 최신 상태를 확인한 뒤 다시 처리해 주세요. 입력은 유지됩니다.";
    }
    if (cause.status === 403) return "재원 상태를 변경할 권한이 없습니다.";
    if (cause.status === 400 || cause.status === 422) return "날짜와 입력 내용을 확인해 주세요. 입력은 유지됩니다.";
  }
  return "재원 상태를 변경하지 못했습니다. 입력을 유지했으니 잠시 후 다시 시도해 주세요.";
}

export function StudentLifecycleModal({ semesterSummary, action, data, period, name, classes, onClose, onReload, onSubmit, isPending, seatHolds }: {
  semesterSummary?: ReactNode;
  action: LifecycleInput["action"]; data: StudentLifecycle; period?: StudentStatusPeriod; name: string; classes: LifecycleClassOption[];
  onClose: () => void; onReload: () => void; onSubmit: (input: LifecycleInput) => Promise<void>; isPending: boolean;
  seatHolds: SeatHoldLoader;
}) {
  const today = getKoreaDateTimeParts().date;
  const [startDate, setStartDate] = useState(today);
  const [returnDate, setReturnDate] = useState("");
  const [holdSeat, setHoldSeat] = useState(true);
  const [reason, setReason] = useState("");
  const [transfers, setTransfers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const lastRequest = useRef<{ fingerprint: string; input: LifecycleInput } | null>(null);
  const sharedFeedback = useCommandFeedback();
  const { confirmDiscard } = useUnsavedChanges(Boolean(reason || returnDate || startDate !== today || !holdSeat || Object.values(transfers).some(Boolean)));
  const close = () => confirmDiscard(onClose);
  const title = action === "returns" && period?.kind === "WITHDRAWAL" ? "재등록" : titles[action];
  const badReturnDate = action === "pauses" && Boolean(returnDate && returnDate <= startDate);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending || badReturnDate) return;
    const common = { studentId: data.studentId, idempotencyKey: "" };
    let input: LifecycleInput;
    if (action === "pauses") input = { ...common, action, studentVersion: data.version, startDate, returnDate: returnDate || null, holdSeat, reason: reason.trim() || null };
    else if (action === "withdrawals") input = { ...common, action, studentVersion: data.version, lastClassDate: shiftDate(startDate, -1), reason: reason.trim() || null };
    else if (period && action === "returns") input = { ...common, action, periodId: period.id, version: period.version, returnDate: today, transfers: Object.entries(transfers).filter(([, value]) => value).map(([enrollmentId, targetClassId]) => ({ enrollmentId, targetClassId })) };
    else if (period && action === "status-cancellations") input = { ...common, action, periodId: period.id, version: period.version };
    else return;
    const fingerprint = JSON.stringify(input);
    if (uncertain && lastRequest.current) input = lastRequest.current.input;
    else if (lastRequest.current?.fingerprint === fingerprint) input = lastRequest.current.input;
    else { input.idempotencyKey = crypto.randomUUID(); lastRequest.current = { fingerprint, input }; }
    setError("");
    try { await onSubmit(input); onClose(); }
    catch (cause) {
      sharedFeedback?.handled(cause); setError(explainError(cause));
      setUncertain(resultUncertain(cause));
    }
  };
  return <Modal title={`${name} 학생 ${title}`} ariaLabel={`${name} 학생 ${title}`} placement={action === "pauses" ? "drawer" : "center"} dismissible={!isPending} onClose={close}>
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <fieldset className={styles.fields} disabled={isPending || uncertain}>
        {(action === "pauses" || action === "withdrawals") && <>
          <div className={styles.dates}><label><span>{action === "pauses" ? "쉬는 첫 수업일" : "퇴원일"}</span><input autoFocus required type="date" min={today} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
            {action === "pauses" && <label><span>복귀 예정일</span><input type="date" min={shiftDate(startDate, 1)} aria-invalid={badReturnDate} aria-describedby="return-date-help" value={returnDate} onChange={(event) => setReturnDate(event.target.value)} /><small id="return-date-help">{badReturnDate ? "쉬는 첫 수업일보다 뒤여야 합니다." : "비워 두면 직접 복귀 처리합니다."}</small></label>}
          </div>
          {action === "pauses" && <div><label className={styles.check}><input type="checkbox" checked={holdSeat} onChange={(event) => setHoldSeat(event.target.checked)} /> 반 자리 유지</label><p>유지 기간에 다른 학생을 배정할 때 경고합니다. 정원 제한으로 배정을 막지는 않습니다.</p></div>}
          <label><span>사유 (선택)</span><textarea maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        </>}
        {action === "returns" && period?.kind === "PAUSE" && period.enrollments.map((enrollment) => <div key={enrollment.id}>
          <label><span>{enrollment.className} 복귀할 반</span><select value={transfers[enrollment.id] ?? ""} onChange={(event) => setTransfers({ ...transfers, [enrollment.id]: event.target.value })}><option value="">기존 반으로 복귀</option>{classes.filter((c) => c.id !== enrollment.classId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {transfers[enrollment.id] && <SeatHoldNotice classId={transfers[enrollment.id]} from={today} to={[today, classes.find((c) => c.id === transfers[enrollment.id])?.lastSessionDate || today].sort().reverse()[0]} load={seatHolds} />}
        </div>)}
      </fieldset>
      {action === "pauses" && semesterSummary}
      <dl className={styles.impact}>
        {action === "pauses" && <><dt>쉬는 동안</dt><dd>{startDate}부터 {returnDate ? `${returnDate} 전날까지` : "실제 복귀일까지"} 출결·문자 대상에서 제외합니다. 해당 기간의 미작성 피드백도 건너뜁니다.</dd><dt>남는 것</dt><dd>수강 기록과 로그인 계정은 유지됩니다.</dd><dt>복귀</dt><dd>{returnDate ? `${returnDate}에 서버가 자동 복귀를 처리합니다. 반 종료나 수업 충돌이 있으면 휴원을 유지하고 확인을 요청합니다.` : "복귀할 날에 직접 복귀 처리해 주세요."}</dd></>}
        {action === "withdrawals" && <><dt>적용일</dt><dd>{startDate === today ? "오늘" : startDate || "퇴원일"}부터 시간표와 출결·문자 대상에서 제외합니다.</dd><dt>남는 것</dt><dd>출결, 피드백, 작품과 수강 이력은 남습니다. 로그인 계정은 별도로 삭제해야 합니다.</dd><dt>다시 오면</dt><dd>재등록 후 새 수강을 배정합니다. 기존 기록은 이어집니다.</dd></>}
        {action === "returns" && <><dt>복귀일</dt><dd>{today}부터 적용합니다. 지난 휴원 기간은 그대로 남습니다.</dd><dt>수강</dt><dd>{period?.kind === "WITHDRAWAL" ? "재원 상태만 복구합니다. 종료된 수강은 되살리지 않으므로 시간표에서 새 반을 배정해 주세요." : "반 운영과 수업 시간 겹침을 확인한 뒤 복귀합니다. 실패하면 현재 휴원을 유지합니다."}</dd></>}
        {action === "status-cancellations" && <><dt>취소 대상</dt><dd>{period?.startDate}부터 적용 예정인 {period?.kind === "PAUSE" ? "휴원" : "퇴원"}입니다. 현재 상태와 기존 기록은 유지합니다.</dd></>}
      </dl>
      {error && <div><p className={styles.error} role="alert">{error}</p><button className="ghost-button" disabled={isPending} onClick={onReload} type="button">최신 상태 확인</button></div>}
      <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={close} type="button">취소</button><button className={styles.submit} disabled={isPending || badReturnDate} type="submit">{isPending ? "처리 중" : uncertain ? "같은 요청 다시 확인" : action === "withdrawals" && startDate > today ? "퇴원 예약" : title}</button></div>
    </form>
  </Modal>;
}
