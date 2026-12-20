import { useEffect, useState } from "react";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import type { ScheduleClass } from "../../entities/schedule/api/schedule-repository";
import type { SessionExceptionInput } from "../../entities/schedule/api/session-exception-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import type { BoardEditorCommands } from "./ScheduleInlineClass";
import styles from "./ScheduleSessionEditor.module.css";

export function ScheduleSessionEditor({ commands, session, sessions, fixed = false }: {
  commands: BoardEditorCommands; session: ScheduleSession; sessions: ScheduleSession[]; fixed?: boolean;
}) {
  const today = getKoreaDateTimeParts().date;
  const choices = sessions.filter((item) => item.classId === session.classId).sort((a, b) => a.date.localeCompare(b.date));
  const [selected, setSelected] = useState(fixed ? session.id : choices.find((item) => item.date >= today)?.id ?? session.id);
  const target = choices.find((item) => item.id === selected) ?? session;
  const { confirmDiscard } = useUnsavedChanges(false);
  return <section className={styles.editor} aria-label="회차 변경 및 보강 등록">
    <h4>회차 일정 관리</h4>
    {!fixed && <label>대상 회차<select aria-label="대상 회차" value={target.id} disabled={commands.pending} onChange={(event) => confirmDiscard(() => setSelected(event.target.value))}>
      {choices.map((item) => <option key={item.id} value={item.id}>{item.date} · {item.typeLabel} · {item.statusLabel}</option>)}
    </select></label>}
    <SessionFields key={target.id} commands={commands} session={target} sessions={choices} today={today} />
  </section>;
}

function SessionFields({ commands, session, sessions, today }: {
  commands: BoardEditorCommands; session: ScheduleSession; sessions: ScheduleSession[]; today: string;
}) {
  const [loaded, setLoaded] = useState<ScheduleClass>();
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [mode, setMode] = useState<"time" | "makeup" | "cancel" | "restore" | null>(null);
  const [scope, setScope] = useState<"once" | "remaining">("once");
  const [date, setDate] = useState(session.date >= today ? String(session.date) : today);
  const [start, setStart] = useState(session.startsAt.slice(0, 5));
  const [end, setEnd] = useState(session.endsAt.slice(0, 5));
  const [room, setRoom] = useState(session.room);
  const [day, setDay] = useState<ScheduleClass["dayOfWeek"]>(session.classSlot?.dayOfWeek ?? "SATURDAY");
  const [reason, setReason] = useState("");
  const [original, setOriginal] = useState(session.type === "regular" ? session.id : "");
  const [busy, setBusy] = useState(false);
  const feedback = useActionFeedback();
  useUnsavedChanges(mode !== null);
  const pending = commands.pending || busy;
  useEffect(() => {
    let active = true;
    setLoaded(undefined); setLoadError("");
    commands.loadClass(session.classId).then((value) => { if (active) setLoaded(value); })
      .catch((cause: unknown) => { if (active) setLoadError(cause instanceof Error ? cause.message : "반 정보를 불러오지 못했습니다."); });
    return () => { active = false; };
  }, [commands.loadClass, session.classId, session.classSlot?.version, session.version, attempt]);
  const editable = session.date >= today && session.status !== "completed" && session.version !== undefined;
  const reload = () => { commands.reload(); setAttempt((value) => value + 1); };
  const submit = async () => {
    if (!loaded || pending || !mode) return;
    let input: SessionExceptionInput;
    if (mode === "makeup") input = { kind: "makeup", classId: session.classId, date, startsAt: start, endsAt: end, room: room.trim() || null, reason: reason.trim(), originalSessionId: original || undefined, classVersion: loaded.version };
    else if (mode === "time" && scope === "remaining") input = { kind: "remaining", classId: session.classId, effectiveFrom: date, dayOfWeek: day, startTime: start, room: room.trim() || null, version: loaded.version };
    else {
      if (!editable || session.version === undefined) return;
      const versions = { classId: session.classId, sessionId: session.id, version: session.version, classVersion: loaded.version };
      input = mode === "time"
        ? { kind: "once", ...versions, date: session.date, startsAt: start, endsAt: end, roomOverride: room.trim() || null }
        : { kind: mode, ...versions, ...(mode === "cancel" ? { reason: reason.trim() || undefined } : {}) };
    }
    setBusy(true);
    const saved = await feedback.run(() => commands.changeException(input));
    setBusy(false);
    if (saved) { setMode(null); setReason(""); setAttempt((value) => value + 1); }
  };
  const timeFields = mode === "time" || mode === "makeup";
  const validTime = !timeFields || Boolean(start && ((mode === "time" && scope === "remaining") || (end && end > start)));
  return <>
    {loadError && <p role="alert">{loadError}</p>}
    {!loaded && !loadError && <p role="status">반 정보를 불러오는 중…</p>}
    <div className={styles.actions}>
      {editable && session.status === "scheduled" && session.type === "regular" && <button className="ghost-button" type="button" disabled={pending} onClick={() => setMode("time")}>시간·강의실 변경</button>}
      {editable && <button className="ghost-button" type="button" disabled={pending} onClick={() => setMode(session.status === "cancelled" ? "restore" : "cancel")}>{session.status === "cancelled" ? "회차 복원" : session.type === "makeup" ? "보강 취소" : "회차 휴강"}</button>}
      <button className="ghost-button" type="button" disabled={pending} onClick={() => setMode("makeup")}>보강 추가</button>
    </div>
    {!editable && <p>지난 회차와 완료된 회차는 변경할 수 없습니다.</p>}
    {mode && <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className={styles.form}>
      <fieldset disabled={pending}>
        <legend>{mode === "makeup" ? "반 전체 보강 등록" : mode === "cancel" ? "이 회차를 휴강할까요?" : mode === "restore" ? "이 회차를 복원할까요?" : "시간·강의실 변경"}</legend>
        <p>{session.date} · {session.startsAt.slice(0, 5)}–{session.endsAt.slice(0, 5)} · {session.className}</p>
        {mode === "time" && <fieldset className={styles.scope}><legend>적용 범위</legend>
          <label><input type="radio" name="scope" checked={scope === "once"} onChange={() => setScope("once")} />이번 주만</label>
          <label><input type="radio" name="scope" checked={scope === "remaining"} onChange={() => setScope("remaining")} />학기 끝까지</label>
        </fieldset>}
        {mode === "time" && <p>{scope === "once" ? "선택한 정규 회차 하나만 변경합니다." : "적용 시작일 이후 정규 회차의 요일·시간·강의실을 변경합니다. 이전 회차는 유지하고, 이후 개별 변경은 새 일정으로 바꿉니다. 수업 길이는 유지됩니다."}</p>}
        {(mode === "makeup" || (mode === "time" && scope === "remaining")) && <label>{mode === "makeup" ? "보강 날짜" : "적용 시작일"}<input type="date" required min={today} value={date} onChange={(event) => setDate(event.target.value)} /></label>}
        {mode === "time" && scope === "remaining" && <label>수업 요일<select aria-label="수업 요일" value={day} onChange={(event) => setDay(event.target.value as ScheduleClass["dayOfWeek"])}>
          {(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const).map((value, index) => <option key={value} value={value}>{["월", "화", "수", "목", "금", "토", "일"][index]}요일</option>)}
        </select></label>}
        {timeFields && <><div className={styles.times}>
          <label>시작 시간<input type="time" required value={start} onChange={(event) => setStart(event.target.value)} /></label>
          {(mode === "makeup" || scope === "once") && <label>종료 시간<input type="time" required value={end} onChange={(event) => setEnd(event.target.value)} /></label>}
        </div><label>강의실<input maxLength={100} value={room} onChange={(event) => setRoom(event.target.value)} /></label></>}
        {mode === "makeup" && <label>원래 회차 연결 (선택)<select aria-label="원래 회차 연결 (선택)" value={original} onChange={(event) => setOriginal(event.target.value)}><option value="">연결하지 않음</option>{sessions.filter((item) => item.type === "regular").map((item) => <option key={item.id} value={item.id}>{item.date} · {item.statusLabel}</option>)}</select></label>}
        {(mode === "cancel" || mode === "makeup") && <label>{mode === "makeup" ? "보강 사유" : "휴강 사유 (선택)"}<textarea maxLength={500} required={mode === "makeup"} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
        {mode === "makeup" && <p>보강 날짜에 수강 중인 반 전체 학생을 대상으로 등록합니다.</p>}
        {!validTime && <p role="alert">종료 시간은 시작 시간보다 늦게 입력해 주세요.</p>}
        <div className={styles.actions}><button className="ghost-button" type="button" onClick={() => { setMode(null); feedback.clear(); }}>돌아가기</button>
          <button className="primary-button" type="submit" disabled={!loaded || !validTime || (mode === "makeup" && !reason.trim())}>{pending ? "저장하는 중…" : mode === "makeup" ? "보강 등록" : mode === "cancel" ? "휴강 확인" : mode === "restore" ? "복원 확인" : "변경 저장"}</button></div>
      </fieldset>
    </form>}
    {feedback.notice}
    <button className={`ghost-button ${styles.reload}`} type="button" disabled={pending} onClick={reload}>최신 시간표 불러오기</button>
  </>;
}
