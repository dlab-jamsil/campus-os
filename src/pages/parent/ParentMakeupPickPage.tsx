import { useState } from "react";
import { Link } from "react-router-dom";
import type { ParentMakeup, ParentMakeupCandidate, ParentMakeupCandidates } from "../../entities/parent/models";
import type { ParentResource } from "../../entities/parent/view-state";
import { parentDate, parentInstant } from "../../entities/parent/config";
import { ParentContact } from "../../features/parent/ParentContact";
import { exactTime } from "../../shared/lib/makeup-time";
import styles from "./ParentMakeupPickPage.module.css";

type Props = { absence?: ParentMakeup; requestContact: () => Promise<void>; query: ParentResource<ParentMakeupCandidates>; pending: boolean; notice: string; confirmed: string | null; select: (sessionId: number, slotKey?: string) => Promise<void> };
export function ParentMakeupPickPage({ absence, query, pending, notice, confirmed, select, requestContact }: Props) {
  const [selected, setSelected] = useState<string | number | null>(null);
  const [submitted, setSubmitted] = useState<{ candidate: ParentMakeupCandidate; absence?: ParentMakeup }>();
  const data = query.data;
  const candidates = data?.state === "SHARED" ? data.items.filter(item => !item.excluded && !item.past).sort((a, b) => `${a.date}T${a.startsAt}`.localeCompare(`${b.date}T${b.startsAt}`)) : [];
  const chosen = candidates.find(item => (item.slotKey ?? item.sessionId) === selected);
  const record = confirmed ? submitted?.absence ?? absence : absence;
  const summary = record && <p><strong>{record.courseName}</strong> · {parentDate(record.absentDate)} {record.absentSessionNumber}회차 결석 보강</p>;
  if (confirmed) {
    const timezone = data?.timezone ?? "Asia/Seoul";
    const slot = submitted?.candidate;
    const parts = new Intl.DateTimeFormat("ko-KR", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hourCycle: "h23", hour: "2-digit", minute: "2-digit",
    }).formatToParts(new Date(confirmed));
    const part = (type: string) => parts.find(item => item.type === type)?.value;
    const matches = slot && slot.date === `${part("year")}-${part("month")}-${part("day")}`
      && slot.startsAt.slice(0, 5) === `${part("hour")}:${part("minute")}`;
    return <section className={styles.page}>
      {summary}
      <h2>보강 일정이 확정되었어요</h2>
      <p role="status">{matches
        ? <>{parentDate(slot.date)} {exactTime(slot)}<br />{slot.className}{slot.room && " · " + slot.room}</>
        : parentInstant(confirmed, timezone)}</p>
      <Link className="primary-button" to="/parent/schedule">일정 확인하기</Link>
      <ParentContact message="변경이나 취소는 학원으로 문의해 주세요." />
    </section>;
  }
  return <section className={styles.page} aria-label="보강 시간 선택">
    {summary}
    {notice && <p role="alert" className={styles.notice} ref={node => node?.scrollIntoView({ block: "center" })}>{notice}</p>}
    {query.isLoading && <p role="status">보강 시간을 확인하고 있어요.</p>}
    {query.error && <div role="alert"><p>보강 시간을 불러오지 못했어요. 다시 시도하거나 학원에 문의해 주세요.</p><button type="button" onClick={() => { setSelected(null); query.retry(); }}>다시 불러오기</button></div>}
    {!query.isLoading && !query.error && data && <>
      {data.state === "PREPARING" ? <p role="status">{data.message || "학원에서 보강 시간을 정리하고 있어요"}</p>
        : data.state === "CLOSED" ? <p role="status">이미 확정되었거나 더 이상 선택할 수 없는 보강입니다. 홈과 일정에서 확인하고, 변경은 학원에 문의해 주세요.</p>
        : !candidates.length && data.contactRequested ? <p role="status">학원에서 별도로 연락드리겠습니다.</p>
        : candidates.length === 0 ? <div className={styles.notice}><p>지금 선택할 수 있는 보강 시간이 없어요.</p>
            <button type="button" disabled={pending} onClick={query.retry}>다시 불러오기</button>
            <button type="button" disabled={pending} onClick={() => void requestContact()}>맞는 시간이 없어요</button>
          </div>
        : <>
          {data.timezone !== "Asia/Seoul" && <p className={styles.meta}>현지 시간 기준</p>}
          <fieldset aria-label="참여할 보강 시간" className={styles.options} disabled={pending}>
            {[...new Set(candidates.map(item => item.date))].map(date => {
              const day = candidates.filter(item => item.date === date);
              const replaced = day[0].replacedDate;
              return <section className={styles.day} key={date}>
                <h2>{parentDate(date)}</h2>
                {replaced && <span className={styles.meta}>{parentDate(replaced)} 휴강 대체</span>}
                {[...new Set(day.map(item => item.sessionId))].map(id => {
                  const slots = day.filter(item => item.sessionId === id);
                  const first = slots[0];
                  return <div className={styles.session} key={id}>
                    <div className={styles.info}>
                      <span>{first.className}</span>
                      <span className={styles.meta}>{first.instructorName} 선생님{first.room && " · " + first.room}</span>
                    </div>
                    <div className={styles.times}>
                      {slots.map(item => {
                        const key = item.slotKey ?? item.sessionId;
                        const time = exactTime(item);
                        return <label className={styles.option} key={key} data-selected={selected === key}>
                          <input type="radio" name="makeup-time" checked={selected === key}
                            aria-label={[parentDate(item.date), item.className, time].join(" ")}
                            onChange={() => setSelected(key)} />
                          {time}
                        </label>;
                      })}
                    </div>
                  </div>;
                })}
              </section>;
            })}
            <button type="button" className={styles.option} data-selected={data.contactRequested && !chosen}
              disabled={data.contactRequested && !chosen}
              onClick={() => { setSelected(null); if (!data.contactRequested) void requestContact(); }}>
              맞는 시간이 없어요
            </button>
          </fieldset>
          {data.contactRequested && !chosen
            ? <div role="status" className={styles.contact} ref={node => node?.scrollIntoView({ block: "nearest" })}>학원에서 별도로 연락드리겠습니다.</div>
            : <button type="button" className="primary-button button-brand" disabled={!chosen || pending}
                onClick={() => {
                  if (!chosen) return;
                  setSubmitted({ candidate: chosen, absence });
                  setSelected(null);
                  void select(chosen.sessionId, chosen.slotKey);
                }}>
                {pending ? "확정하고 있어요" : "보강 확정하기"}
              </button>}
        </>}
    </>}
    {!query.isLoading && (query.error || (!candidates.length && !data?.contactRequested)) && <ParentContact />}
  </section>;
}
