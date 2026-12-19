import type { KioskNotice } from "../../entities/dashboard/api/dashboard-repository";
import { KioskNoticeCard } from "../../entities/dashboard/ui/KioskNoticeCard";
import { isApiError } from "../../shared/api/api-error";
import { CheckCircle2, ChevronDown, Delete, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { KioskCandidate, KioskGuardianMatch } from "../../entities/attendance/api/attendance-repository";
import { guardianDisplayName, guardianRealName, guardianRelationshipDisplay } from "../../entities/guardian/guardian-display";
import s from "./KioskCheckinFlow.module.css";

const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", timeStyle: "medium", hourCycle: "h23" });
const date = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "long" });
const labels = { CHECK_IN: "등원", CHECK_OUT: "하원", DONE: "하원 완료" };
type Recent = { name: string; at: string; action: KioskCandidate["action"] };

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const value = time.format(now);
  return <div>
    <div className={s.clock}>{value.slice(0, 5)}<span>{value.slice(5)}</span></div>
    <div className={s.date}>{date.format(now)}</div>
  </div>;
}

type KioskCheckinFlowProps = {
  notices: KioskNotice[];
  isPending: boolean;
  onRecord: (candidate: KioskCandidate) => Promise<unknown>;
  onLookup: (phoneLastFour: string) => Promise<KioskGuardianMatch[]>;
  onResolveGuardian: (token: string) => Promise<KioskCandidate[]>;
};

export function KioskCheckinFlow({ notices, isPending, onRecord, onLookup, onResolveGuardian }: KioskCheckinFlowProps) {
  const [phone, setPhone] = useState("");
  const [guardians, setGuardians] = useState<KioskGuardianMatch[] | null>(null);
  const [candidates, setCandidates] = useState<KioskCandidate[] | null>(null);
  const [checkout, setCheckout] = useState<KioskCandidate | null>(null);
  const [completed, setCompleted] = useState<KioskCandidate | null>(null);
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<Recent[]>([]);
  const [expanded, setExpanded] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = !!(guardians || candidates);

  function reset() {
    setPhone("");
    setGuardians(null);
    setCandidates(null);
    setCheckout(null);
    setError("");
    setCompleted(null);
  }

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  useEffect(() => {
    if (isPending || (!phone && !guardians && !candidates && !error)) return;
    const timer = window.setTimeout(reset, completed ? 5000 : 30000);
    return () => window.clearTimeout(timer);
  }, [phone, guardians, candidates, checkout, completed, error, isPending]);

  function update(value: string) {
    setError("");
    setPhone(value);
  }

  async function resolve(guardian: KioskGuardianMatch) {
    setError("");
    try {
      setCandidates(await onResolveGuardian(guardian.guardianSelectionToken));
      setGuardians(null);
    } catch {
      reset();
      setError("오늘 수업을 확인하지 못했어요. 번호를 다시 입력해 주세요.");
    }
  }

  async function lookup() {
    if (isPending || phone.length !== 4) return;
    update("");
    try {
      const matches = await onLookup(phone);
      if (matches.length === 1) await resolve(matches[0]);
      else setGuardians(matches);
    } catch (cause) {
      if (isApiError(cause) && cause.status === 429) {
        setError("조회 횟수를 초과했어요. 선생님께 말씀해 주세요.");
        return;
      }
      setError("번호를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  }

  async function record(candidate: KioskCandidate) {
    if (isPending || candidate.action === "DONE") return;
    try {
      await onRecord(candidate);
      const entry = { name: candidate.maskedStudentName, at: time.format(new Date()).slice(0, 5), action: candidate.action };
      setRecent(previous => [entry, ...previous].slice(0, 2));
      setCompleted(candidate);
      setCheckout(null);
      setCandidates(candidates?.filter(other => other.studentKey !== candidate.studentKey && other.action !== "DONE") ?? []);
    } catch {
      reset();
      setError("처리 결과를 확인하지 못했어요. 선생님께 확인해 주세요.");
    }
  }

  const completion = notices.find(item => item.completion)?.completion;
  const options = candidates ?? guardians;
  return (
    <div className={s.flow}>
      <section className={s.left}>
        <Clock />
        {!!notices.length && <KioskNoticeCard notices={notices} />}
        <div className={s.pinbox}>
          <h1 className={s.label}>보호자 전화번호 뒤 4자리를 입력해 주세요</h1>
          <div className={s.pinrow}>
            <div className={s.cells} role="status" aria-label={`전화번호 ${phone.length}자리 입력`}>
              {[0,1,2,3].map(i => <span key={i} className={i < phone.length ? s.on : i === phone.length ? s.next : undefined} />)}
            </div>
            <button className={s.clr} disabled={isPending || !phone} onClick={reset} type="button"><RotateCcw size={20} />전체 지우기</button>
          </div>
          <div className={s.msg} role="alert">{error}</div>
        </div>
        {!notices.length && <div className={s.recent}>
          <button className={s.rhead} aria-expanded={expanded} onClick={() => setExpanded(!expanded)} type="button">최근 등하원<ChevronDown /></button>
          {expanded && <ul className={s.rlist}>
            {recent.map((entry, i) => <li key={i}>
              <span className={entry.action === "CHECK_IN" ? s.arrival : s.departure}>{labels[entry.action]}</span>
              <b>{entry.name}</b><time>{entry.at}</time>
            </li>)}
          </ul>}
        </div>}
      </section>
      <div className={s.pad} aria-label="전화번호 숫자 키패드" role="group">
        {["1","2","3","4","5","6","7","8","9","delete","0"].map(key => key === "delete" ?
          <button key={key} aria-label="한 자리 지우기" disabled={!phone || isPending} onClick={() => update(phone.slice(0,-1))} type="button"><Delete size={32} /></button> :
          <button key={key} disabled={isPending || phone.length === 4} onClick={() => update(phone + key)} type="button">{key}</button>)}
        <button aria-label="출석 확인" disabled={phone.length !== 4 || isPending} type="button" onClick={() => void lookup()}>{isPending ? "확인 중" : "확인"}</button>
      </div>
      <dialog className={s.card} ref={dialog} aria-labelledby="visit-title" onCancel={e => { e.preventDefault(); if (!isPending) reset(); }}>
        {completed ? <div className={s.center} role="status">
          <CheckCircle2 className={s.check} size={78} />
          <h2 id="visit-title">{completed.studentName} 학생, {labels[completed.action]} 확인됐어요.</h2>
          {completion && <p>{completion}</p>}
          <div className={s.btns}>
            <button type="button" onClick={reset}>다음 학생</button>
            {!!candidates?.length && <button className={s.primary} type="button" onClick={() => setCompleted(null)}>형제자매 이어서 하기</button>}
          </div>
        </div> : checkout ? <div className={s.center}>
          <h2 id="visit-title">{checkout.studentName} 학생, 하원할까요?</h2>
          <p>{checkout.scheduledAt} · {checkout.courseName}</p>
          <div className={s.btns}>
            <button disabled={isPending} onClick={() => setCheckout(null)} type="button">돌아가기</button>
            <button className={s.dark} disabled={isPending} onClick={() => void record(checkout)} type="button">하원하기</button>
          </div>
        </div> : <>
          <h2 id="visit-title">{!options?.length ? "확인할 수업이 없어요" : guardians ? "보호자를 선택해 주세요" : "오늘 수업을 확인했어요"}</h2>
          {!options?.length && <p>번호를 다시 확인하거나 선생님께 말씀해 주세요.</p>}
          <div className={s.rows}>
            {guardians?.map(g => <button className={s.row} disabled={isPending} key={g.guardianSelectionToken} onClick={() => void resolve(g)} type="button">
              <b>{guardianDisplayName({ name: g.guardianName, relationship: g.relationship })}</b>
              {guardianRealName(g.guardianName) && <small>{guardianRelationshipDisplay(g.relationship) ?? "보호자"}</small>}
            </button>)}
            {candidates?.map(c => <button className={s.row} disabled={isPending || c.action === "DONE"} key={c.candidateToken}
              onClick={() => c.action === "CHECK_OUT" ? setCheckout(c) : void record(c)} type="button">
              <span><b>{c.studentName}</b><small>{c.grade} · {c.courseName} · {c.scheduledAt}</small></span>
              <strong className={c.action === "CHECK_IN" ? s.primary : c.action === "CHECK_OUT" ? s.dark : undefined}>{labels[c.action]}</strong>
            </button>)}
          </div>
          <div className={s.btns}><button disabled={isPending} onClick={reset} type="button">다시 입력</button></div>
        </>}
      </dialog>
    </div>
  );
}
