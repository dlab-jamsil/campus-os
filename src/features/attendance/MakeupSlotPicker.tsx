import { useState } from "react";
import type { MakeupCandidate, MakeupCandidates, MakeupSelectionActions } from "../../entities/attendance/makeup-selection";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { exactTime, makeupTime } from "../../shared/lib/makeup-time";
import styles from "./MakeupSlotPicker.module.css";

type Props = {
  data: MakeupCandidates;
  direct: boolean;
  disabled: boolean;
  actions: MakeupSelectionActions;
  onShare: (keys: string[], notice: boolean) => void;
  onConfirm: (item: MakeupCandidate, reason: string, notice: boolean) => void;
};
const day = (value: string) => new Date(value + "T12:00:00").toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });

function DaySchedule({ date, actions }: Pick<Props, "actions"> & { date: string }) {
  const [sessions, setSessions] = useState<ScheduleSession[] | null>(null);
  const [status, setStatus] = useState<"closed" | "loading" | "open" | "error">("closed");
  async function toggle() {
    if (status === "open") { setStatus("closed"); return; }
    setStatus("loading");
    try {
      const rows = await actions.sessions(date);
      setSessions(rows.filter(row => row.status !== "cancelled").sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
      setStatus("open");
    } catch { setStatus("error"); }
  }
  const label = status === "open" ? "시간표 닫기" : status === "loading" ? "조회 중" : status === "error" ? "시간표 다시 보기" : "시간표 보기";
  return <>
    <button type="button" title={label} aria-label={day(date) + " " + label} aria-expanded={status === "open"} disabled={status === "loading"} onClick={() => void toggle()}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18M8 14h3m-3 3h7" />
      </svg>
    </button>
    {status === "error" && <span role="alert">시간표를 불러오지 못했습니다.</span>}
    {status === "open" && <div className={styles.schedule}>
      {sessions?.length ? sessions.map(row => <div key={row.id}><strong>{exactTime(row)}</strong> {row.className} · {row.instructor?.name || "강사 미정"} · {row.room || "교실 미정"}</div>) : "등록된 수업이 없습니다."}
    </div>}
  </>;
}

export function MakeupSlotPicker({ data, direct, disabled, actions, onShare, onConfirm }: Props) {
  const [sharedSlots, setSharedSlots] = useState(() => data.items.filter(item => !item.excluded));
  const [directSlots, setDirectSlots] = useState<MakeupCandidate[]>([]);
  const selected = direct ? directSlots : sharedSlots;
  const setSelected = direct ? setDirectSlots : setSharedSlots;
  const dates = [...new Set(data.items.map(item => item.date))];

  return <fieldset aria-label="보강 시간 선택" disabled={disabled} className={styles.picker}>
    {data.timezone !== "Asia/Seoul" && <span>현지 시간 기준</span>}
    {!direct && <div className={styles.head}>
      <label><input type="checkbox" checked={selected.length === data.items.length}
        ref={node => { if (node) node.indeterminate = selected.length > 0 && selected.length < data.items.length; }}
        onChange={event => setSelected(event.target.checked ? data.items : [])} />
        전체 선택 <span>{selected.length}/{data.items.length}</span>
      </label>
      {data.state === "SHARED" && <span>보호자에게 공개 중</span>}
    </div>}
    {dates.map(date => {
      const slots = data.items.filter(item => item.date === date);
      const replaced = slots[0].replacedDate;
      return <section key={date} className={styles.day}>
        <div className={styles.head}><strong>{day(date)}</strong>
          {replaced && <span>{day(replaced)} 휴강 대체</span>}
          <DaySchedule date={date} actions={actions} />
        </div>
        {[...new Set(slots.map(item => item.sessionId))].map(id => {
          const group = slots.filter(item => item.sessionId === id);
          const first = group[0];
          return <div key={id} className={styles.row}>
            <div><strong>{first.className}</strong><small>{first.instructorName} · {first.room || "교실 미정"}</small></div>
            <div className={styles.options}>{group.map(item => {
              const active = selected.some(value => value.slotKey === item.slotKey);
              return <label key={item.slotKey} title={exactTime(item)} data-active={active}>
                <input type={direct ? "radio" : "checkbox"} name={direct ? "direct-slot" : undefined}
                  aria-label={[day(date), first.className, makeupTime(item)].join(" ")}
                  checked={active} onChange={() => setSelected(direct ? [item] : active ? selected.filter(value => value.slotKey !== item.slotKey) : [...selected, item])} />
                <span>{item.kind === "BEFORE" ? "수업 전" : item.kind === "AFTER" ? "수업 후" : null}<strong>{makeupTime(item)}</strong></span>
              </label>;
            })}</div>
          </div>;
        })}
      </section>;
    })}
    <SlotActions key={direct ? "direct" : "share"} direct={direct} selected={selected} data={data} onConfirm={onConfirm} onShare={onShare} />
  </fieldset>;
}

function SlotActions({ direct, selected, data, onConfirm, onShare }: Pick<Props, "direct" | "data" | "onConfirm" | "onShare"> & { selected: MakeupCandidate[] }) {
  const [verified, setVerified] = useState<MakeupCandidate[] | null>(null);
  const checked = verified === selected;
  const [notice, setNotice] = useState(false);
  const [reason, setReason] = useState("");
  const needsCheck = selected.some(item => item.kind !== "CROSS");
  return <>
    {needsCheck && <label><input type="checkbox" checked={checked} onChange={event => setVerified(event.target.checked ? selected : null)} />수업 전후 강사·교실 확인 완료</label>}
    {direct && selected[0] && makeupTime(selected[0]) !== exactTime(selected[0]) && <span role="status">실제 보강 시간 {exactTime(selected[0])}</span>}
    {direct && <label>확정 사유<input type="text" value={reason} maxLength={500} onChange={event => setReason(event.target.value)} /></label>}
    <div className={styles.footer}>
      <label><input type="checkbox" checked={notice} onChange={event => setNotice(event.target.checked)} />문자 발송 요청</label>
      <button className="primary-button" type="button" disabled={!selected.length || (needsCheck && !checked) || (direct && (selected.length !== 1 || !reason.trim()))}
        onClick={() => direct ? onConfirm(selected[0], reason, notice) : onShare(selected.map(item => item.slotKey!), notice)}>
        {direct ? "보강 확정" : data.state === "SHARED" ? "공개 시간 변경" : "보호자에게 공개"}
      </button>
    </div>
  </>;
}
