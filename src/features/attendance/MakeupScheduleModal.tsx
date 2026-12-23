import { useCallback, useEffect, useState } from "react";
import type { MakeupRow } from "../../entities/models";
import type { MakeupCandidates, MakeupCandidateHistory, MakeupSelectionActions } from "../../entities/attendance/makeup-selection";
import { DraftModal } from "../../shared/ui/DraftModal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { MakeupSlotPicker } from "./MakeupSlotPicker";
import { MakeupRegistrationForm } from "./MakeupRegistrationForm";
import { makeupError } from "./makeup-error";
import styles from "./MakeupScheduleModal.module.css";

export function MakeupScheduleModal({ actions, makeup, studentLabel, sourceDate, onClose, onSaved }: {
  actions: MakeupSelectionActions; makeup?: MakeupRow; studentLabel?: string; sourceDate: string; onClose: () => void; onSaved: (message: string) => void;
}) {
  const [data, setData] = useState<MakeupCandidates | null>(null);
  const [history, setHistory] = useState<MakeupCandidateHistory[]>([]);
  const [mode, setMode] = useState<"candidates" | "direct" | "register">(makeup?.status === "일정 필요" ? "candidates" : "register");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const loadHistory = useCallback(async () => {
    if (!makeup) return;
    try { setHistory(await actions.history(makeup.id)); setHistoryError(""); }
    catch { setHistoryError("이력을 불러오지 못했습니다. 다시 불러오기를 눌러 주세요."); }
  }, [actions, makeup]);
  const reload = useCallback(async () => {
    if (!makeup) return;
    setBusy(true); setError("");
    try {
      const next = await actions.candidates(makeup.id);
      setData(next);
      if (!next.items.some(item => item.slotKey)) setMode(current => current === "direct" ? "candidates" : current);
      setStale(false);
      await loadHistory();
    }
    catch (error) { setError(makeupError(error)); setStale(true); }
    finally { setBusy(false); }
  }, [actions, makeup, loadHistory]);
  useEffect(() => { void reload(); }, [reload]);
  const mutate = async (command: () => Promise<void>) => {
    if (busy || stale) return;
    setBusy(true); setError("");
    try { await command(); }
    catch (error) { setError(makeupError(error)); setStale(true); }
    finally { setBusy(false); }
  };
  const disabled = busy || stale || !!makeup && !data;
  const hourly = data?.items.some(item => item.slotKey);
  return <DraftModal draft={reason} ariaLabel={makeup ? "보강 후보와 일정" : "미리 보강 등록"} className={styles.modal} dismissible={!busy} onClose={onClose} eyebrow={makeup ? `${studentLabel ?? makeup.student} · ${makeup.course} · ${sourceDate}` : `원래 수업 ${sourceDate}`} title={makeup ? "보강 후보와 일정" : "미리 보강 등록"}>
    {makeup && <div className={styles.tabs} role="group" aria-label="보강 업무">
      <button type="button" disabled={busy} aria-pressed={mode === "candidates"} onClick={() => setMode("candidates")}>보호자 안내</button>
      {hourly && <button type="button" disabled={busy} aria-pressed={mode === "direct"} onClick={() => setMode("direct")}>직접 확정</button>}
      <button type="button" disabled={busy} aria-pressed={mode === "register"} onClick={() => setMode("register")}>{hourly ? "다른 수업" : "직접 등록·변경"}</button>
    </div>}
    {error && <div className={styles.error} role="alert">{error}<button type="button" disabled={busy} onClick={() => makeup ? void reload() : (setStale(false), setError(""))}>최신 내용 다시 불러오기</button></div>}
    {busy && <p role="status">처리 중입니다.</p>}
    {mode !== "register" && data && makeup && (hourly ?
      <MakeupSlotPicker direct={mode === "direct"} key={JSON.stringify([data.makeupId, data.version, data.items.map(item => item.slotKey)])} data={data} disabled={disabled} actions={actions}
        onShare={(keys, send) => void mutate(async () => {
          setData(await actions.share(makeup.id, send, data.version, keys));
          onSaved("선택한 시간을 보호자에게 공개했습니다.");
        })}
        onConfirm={(item, reason, sendNotice) => void mutate(async () => {
          await actions.register(makeup.id, { replacementSessionId: item.sessionId, slotKey: item.slotKey, reason, sendNotice }, data.version);
          onSaved("보강 일정을 확정했습니다."); onClose();
        })} /> : <>
      <div className={styles.summary}><StatusBadge status={data.state === "PREPARING" ? "준비 중" : data.state === "SHARED" ? "안내 완료" : "예정"} /><p>{data.state === "PREPARING" ? "안내 전에는 학부모에게 ‘학원에서 보강 시간을 정리하고 있어요’만 표시됩니다." : data.state === "SHARED" ? "안내한 후보는 학부모가 승인 대기 없이 선택할 수 있습니다. 제외·복구는 즉시 반영됩니다." : "확정된 보강입니다. 직접 등록·변경에서 일정을 바꾸거나 취소할 수 있습니다."}</p></div>
      <p className={styles.note}>{data.from} ~ {data.through} · {data.timezone}</p>
      {data.items.length === 0 && <p role="status">선택할 후보가 없습니다. 직접 등록·변경에서 다른 날짜의 같은 과정 수업을 확인해 주세요.</p>}
      {data.items.length > 0 && <label className={styles.field}><span>제외·복구 사유</span><textarea maxLength={500} disabled={disabled} value={reason} onChange={event => setReason(event.target.value)} placeholder="해당 학생에게 이 회차를 제외하거나 복구하는 이유" /></label>}
      <ul className={styles.candidates}>{data.items.map(item => <li key={item.sessionId} data-excluded={item.excluded}>
        <div><strong>{item.date} · {item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}</strong><span>{item.className} · {item.instructorName} · {item.room || "교실 미정"}</span><div className={styles.badges}>{item.past && <StatusBadge status="지난 회차" />}{item.excluded && <StatusBadge status="안내 제외" />}</div></div>
        <button type="button" aria-label={`${item.className} ${item.date} ${item.excluded ? "복구" : "제외"}`} disabled={disabled || !reason.trim()} onClick={() => void mutate(async () => { setData(await actions.exclude(makeup.id, item.sessionId, !item.excluded, reason, data.version)); setReason(""); await loadHistory(); })}>{item.excluded ? "복구" : "제외"}</button>
      </li>)}</ul>
      {data.state !== "CLOSED" && <div className={styles.section}><label className={styles.noticeOption}><input type="checkbox" checked={notice} disabled={disabled} onChange={event => setNotice(event.target.checked)} />후보 안내 문자도 요청</label><button className="primary-button" disabled={disabled || !data.items.some(item => !item.excluded && !item.past)} type="button" onClick={() => void mutate(async () => { setData(await actions.share(makeup.id, notice, data.version)); onSaved("학부모에게 보강 후보를 안내했습니다."); await loadHistory(); })}>학부모에게 후보 안내</button><p className={styles.note}>문자를 선택하지 않아도 학부모 화면에 후보가 공개됩니다.</p></div>}
      <details><summary data-disclosure="">제외·복구 이력 ({history.length})</summary>{historyError ? <p role="alert">{historyError}</p> : history.length ? <ol className={styles.history}>{history.map(item => <li key={item.id}><strong>{item.sessionId === null ? "후보 안내" : `${data.items.find(candidate => candidate.sessionId === item.sessionId)?.className ?? "목록에 없는 회차"} · ${item.excluded ? "제외" : "복구"}`}</strong><span>{item.reason}</span><small>{new Date(item.occurredAt).toLocaleString("ko-KR", { timeZone: data.timezone })}</small></li>)}</ol> : <p>변경 이력이 없습니다.</p>}<button type="button" disabled={busy} onClick={() => void loadHistory()}>이력 다시 불러오기</button></details>
    </>)}
    {mode === "register" && <MakeupRegistrationForm actions={actions} sourceDate={sourceDate} makeup={makeup} version={data?.version} disabled={disabled} onRegister={(source, replacementSessionId, reason, sendNotice, version) => void mutate(async () => {
      const input = { replacementSessionId, reason, sendNotice };
      if (makeup && version !== undefined) await actions.register(makeup.id, input, version);
      else await actions.direct({ ...input, studentId: source.studentId!, enrollmentId: source.enrollmentId!, absentSessionId: source.sessionId! });
      onSaved("보강 일정을 확정했습니다. 출결은 수업 후 처리해 주세요."); onClose();
    })} />}
    {makeup?.status === "예정" && mode === "register" && <details><summary data-disclosure>확정 일정 취소</summary><label className={styles.field}><span>취소 사유</span><textarea maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label><p>일정 필요 상태로 돌아가며 후보는 다시 안내해야 합니다. 이미 발송된 문자는 취소되지 않습니다.</p><button type="button" disabled={disabled || !reason.trim()} onClick={() => void mutate(async () => { await actions.cancel(makeup.id, reason, data!.version); onSaved("보강 확정을 취소했습니다."); onClose(); })}>확정 취소</button></details>}
  </DraftModal>;
}
