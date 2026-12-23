import { useState, type ReactNode } from "react";
import { Phone } from "lucide-react";
import type { AttendanceRow, MakeupRow } from "../../../entities/models";
import { StatusBadge } from "../../../shared/ui/StatusBadge";
import { ContactAction, useContactCompletion, type CompleteContact } from "./ContactCompletion";
import { ContactDetail, type LoadContactHistory } from "./ContactDetail";
import styles from "./FollowUpPanels.module.css";

const VISIBLE_CONTACTS = 5;
const addMinutes = (time: string, minutes: number) => {
  const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

// 이미 시작했거나 30분 안에 시작하는 수업의 미도착·지각 학생만 연락 대상으로 본다. 연락 완료한 학생은 뒤로 보낸다.
export function contactTargets(rows: AttendanceRow[], now: string) {
  const cutoff = addMinutes(now, 30);
  return rows
    .filter((row) => (row.status === "미도착" || row.status === "지각") && row.scheduledAt <= cutoff)
    .sort((left, right) => Number(left.contactTask?.status === "COMPLETED") - Number(right.contactTask?.status === "COMPLETED")
      || left.scheduledAt.localeCompare(right.scheduledAt) || left.student.localeCompare(right.student, "ko"));
}

type Reveal = { state: "loading" } | { state: "shown"; phone: string } | { state: "error"; message: string };

// 보호자 번호는 가린 값으로 보여주고, 연락할 때만 눌러서 전체 번호를 불러온다.
function GuardianPhone({ onReveal, row }: { onReveal?: (studentId: string) => Promise<string | null>; row: AttendanceRow }) {
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const masked = row.guardianPhone;
  if (!masked) return <span className={styles.guardian}>보호자 번호 없음</span>;
  if (reveal?.state === "shown") return /^\+?[\d\s()-]{7,}$/.test(reveal.phone)
    ? <a className={styles.call} href={`tel:${reveal.phone.replace(/[^0-9+]/g, "")}`}><Phone aria-hidden="true" size={14} />{reveal.phone}</a>
    : <span className={styles.guardian}>{reveal.phone}</span>;
  const load = async () => {
    if (!onReveal || !row.studentId) return;
    setReveal({ state: "loading" });
    try {
      const phone = await onReveal(row.studentId);
      setReveal(phone ? { state: "shown", phone } : { state: "error", message: "등록된 번호가 없습니다." });
    } catch (cause) {
      setReveal({ state: "error", message: cause instanceof Error ? cause.message : "번호를 불러오지 못했습니다." });
    }
  };
  return (
    <span className={styles.guardian}>
      <span>{row.guardianRole && <span className={styles.guardianName}>{row.guardianRole}</span>}{masked}</span>
      {onReveal && row.studentId && <button aria-label={reveal?.state === "error" ? `${row.student} 보호자 번호 다시 불러오기` : `${row.student} 보호자 번호 보기`} className={styles.reveal} data-error={reveal?.state === "error" || undefined} disabled={reveal?.state === "loading"} onClick={() => void load()} title={reveal?.state === "error" ? reveal.message : undefined} type="button">{reveal?.state === "loading" ? "불러오는 중" : reveal?.state === "error" ? "다시 시도" : "번호 보기"}</button>}
      {reveal?.state === "error" && <span className="sr-only" role="alert">{reveal.message}</span>}
    </span>
  );
}

const detailId = (taskId: string) => `contact-detail-${taskId.replace(/[^A-Za-z0-9_-]/g, "_")}`;

export function ContactPanel({ messageAction, canManageAttendance, error, onRetry, isLoading, isRefreshing = false, now, onComplete, onLoadHistory, onOpenAttendance, onRevealPhone, rows }: { messageAction: ReactNode; canManageAttendance: boolean; error: Error | null; onRetry: () => void; isLoading: boolean; isRefreshing?: boolean; now: string; onComplete?: CompleteContact; onLoadHistory?: LoadContactHistory; onOpenAttendance: () => void; onRevealPhone?: (studentId: string) => Promise<string | null>; rows: AttendanceRow[] }) {
  const targets = contactTargets(rows, now);
  const visible = targets.slice(0, VISIBLE_CONTACTS);
  const pending = targets.filter((row) => row.contactTask?.status !== "COMPLETED").length;
  const completed = targets.length - pending;
  const { attempts, submit, dismiss } = useContactCompletion(onComplete);
  // 메모·이력 영역은 한 번에 한 학생만 연다.
  const [expanded, setExpanded] = useState<string | null>(null);
  // 재조회 뒤 명단에서 빠진 대상의 결과는 행 대신 패널 위에 남긴다.
  const shown = new Set(visible.map((row) => row.contactTask?.id).filter(Boolean));
  const orphaned = Object.entries(attempts).filter(([id, attempt]) => !shown.has(id) && attempt.phase !== "saving");
  return (
    <section aria-labelledby="dashboard-contacts" className={styles.panel}>
      <header>
        <h2 id="dashboard-contacts">연락할 학생</h2>
        {canManageAttendance && !isLoading && !error && targets.length > 0 && <span className={styles.count}>{pending}명</span>}
        {canManageAttendance && !isLoading && !error && completed > 0 && <span className={styles.doneCount}>연락 완료 {completed}명</span>}
        {isRefreshing && <span className={styles.refreshing} role="status">최신 명단 확인 중</span>}
        <div className={styles.actions}>
          {canManageAttendance && <button className={styles.more} onClick={onOpenAttendance} type="button">출결에서 처리</button>}
          {messageAction}
        </div>
      </header>
      {orphaned.map(([id, attempt]) => <div className={styles.orphan} key={id} role={attempt.phase === "stale" ? "status" : "alert"}><span><b>{attempt.student}</b> {"message" in attempt ? attempt.message : ""}</span><button className={styles.more} onClick={() => dismiss(id)} type="button">닫기</button></div>)}
      {!canManageAttendance ? <p className={styles.empty}>출결 관리 권한이 없어 연락할 학생을 조회할 수 없습니다.</p>
        : isLoading ? <p className={styles.empty}>오늘 출결을 불러오는 중입니다.</p>
        : error ? <div className={styles.empty} role="alert">연락할 학생을 확인하지 못했습니다. <button className={styles.more} onClick={onRetry} type="button">출결 다시 불러오기</button></div>
        : targets.length === 0 ? <p className={styles.empty}>지금 연락할 학생이 없습니다.</p>
          : <ul className={styles.contacts}>
            {visible.map((row) => (
              <li data-contact={row.contactTask?.status === "COMPLETED" ? "done" : undefined} key={row.id}>
                <div className={styles.student}>
                  <span className={styles.who}><b>{row.student}</b><small>{row.grade}</small></span>
                  <span className={styles.course}>{row.course}</span>
                  <span className={styles.lesson}><time>{row.scheduledAt}</time> · {row.teacher}</span>
                </div>
                <span className={styles.status}><StatusBadge status={row.status} /><span className={styles.sms} data-failed={row.smsStatus === "발송 실패" || undefined}>문자 {row.smsStatus || "확인 필요"}</span></span>
                <GuardianPhone onReveal={onRevealPhone} row={row} />
                <ContactAction attempt={row.contactTask ? attempts[row.contactTask.id] : undefined} canComplete={Boolean(onComplete)} canReadHistory={Boolean(onLoadHistory)} detailId={row.contactTask ? detailId(row.contactTask.id) : ""} expanded={Boolean(row.contactTask && expanded === row.contactTask.id)} onRetry={(task, student) => void submit(task, student).then((ok) => { if (ok && task.status === "PENDING") setExpanded(null); })} onRetryList={onRetry} onToggle={() => setExpanded((current) => current === row.contactTask?.id ? null : row.contactTask?.id ?? null)} student={row.student} task={row.contactTask} />
                {row.contactTask && expanded === row.contactTask.id && <ContactDetail canWrite={Boolean(onComplete)} id={detailId(row.contactTask.id)} key={row.contactTask.id} loadHistory={onLoadHistory} onClose={() => setExpanded(null)} onSubmit={(note) => submit(row.contactTask!, row.student, note)} saving={attempts[row.contactTask.id]?.phase === "saving"} student={row.student} task={row.contactTask} />}
              </li>
            ))}
          </ul>}
      {canManageAttendance && !error && !isLoading && targets.length > VISIBLE_CONTACTS && <button className={styles.rest} onClick={onOpenAttendance} type="button">나머지 {targets.length - VISIBLE_CONTACTS}명 출결에서 보기</button>}
    </section>
  );
}

const weekday = (iso: string) => ["일", "월", "화", "수", "목", "금", "토"][new Date(`${iso}T12:00:00Z`).getUTCDay()];

export function MakeupContactNotice({ rows, onOpen }: { rows: MakeupRow[]; onOpen: () => void }) {
  const contacts = rows.filter(row => row.contactRequested);
  if (!contacts.length) return null;
  const names = [...new Set(contacts.map(row => row.student))];
  return <button type="button" className={styles.contactRequest} onClick={onOpen}>
    <strong>보강 연락 요청 {contacts.length}건</strong>
    <span>{names.slice(0, 2).join(", ")}{names.length > 2 && ` 외 ${names.length - 2}명`}</span>
  </button>;
}

export function ScheduleChangePanel({ canManageAttendance, error, onRetry, isLoading, makeups, onOpenMakeups, today }: { canManageAttendance: boolean; error: Error | null; onRetry: () => void; isLoading: boolean; makeups: MakeupRow[]; onOpenMakeups: () => void; today: string }) {
  const weekEnd = new Date(`${today}T12:00:00Z`);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const until = weekEnd.toISOString().slice(0, 10);
  const upcoming = makeups
    .filter((row) => row.status === "예정" && row.scheduledDate >= today && row.scheduledDate <= until)
    .sort((left, right) => `${left.scheduledDate} ${left.scheduledTime}`.localeCompare(`${right.scheduledDate} ${right.scheduledTime}`));
  const unscheduled = makeups.filter((row) => row.status === "일정 필요").length;
  return (
    <section aria-labelledby="dashboard-changes" className={styles.panel}>
      <header>
        <h2 id="dashboard-changes">일정 변경</h2>
        {canManageAttendance && <button className={styles.more} onClick={onOpenMakeups} type="button">보강 관리</button>}
      </header>
      {canManageAttendance && !isLoading && !error && unscheduled > 0 && <button className={styles.notice} onClick={onOpenMakeups} type="button"><StatusBadge status="일정 필요" tone="warn" />보강 날짜를 정해야 하는 학생 {unscheduled}명</button>}
      {!canManageAttendance ? <p className={styles.empty}>출결 관리 권한이 없어 보강 일정을 조회할 수 없습니다.</p>
        : isLoading ? <p className={styles.empty}>보강 일정을 불러오는 중입니다.</p>
        : error ? <div className={styles.empty} role="alert">보강 일정을 확인하지 못했습니다. <button className={styles.more} onClick={onRetry} type="button">보강 다시 불러오기</button></div>
        : upcoming.length === 0 ? <p className={styles.empty}>이번 주 예정된 보강이 없습니다.</p>
          : <ul className={styles.changes}>
            {upcoming.map((row) => (
              <li key={row.id}>
                <time dateTime={row.scheduledDate}>{row.scheduledDate === today ? "오늘" : `${Number(row.scheduledDate.slice(5, 7))}/${Number(row.scheduledDate.slice(8, 10))} ${weekday(row.scheduledDate)}`} {row.scheduledTime}</time>
                <span><b>{row.student}</b> 보강 · {row.course}</span>
              </li>
            ))}
          </ul>}
    </section>
  );
}
