import { useState } from "react";
import { Link } from "react-router-dom";
import type { ParentMakeupCandidates } from "../../entities/parent/models";
import type { ParentResource } from "../../entities/parent/view-state";
import { parentDate, parentInstant } from "../../entities/parent/config";
import styles from "./ParentMakeupPickPage.module.css";

type Props = { query: ParentResource<ParentMakeupCandidates>; pending: boolean; notice: string; confirmed: string | null; select: (sessionId: number) => Promise<void> };
export function ParentMakeupPickPage({ query, pending, notice, confirmed, select }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const data = query.data;
  const candidates = data?.state === "SHARED" ? data.items.filter(item => !item.excluded && !item.past).sort((a, b) => `${a.date}T${a.startsAt}`.localeCompare(`${b.date}T${b.startsAt}`)) : [];
  const chosen = candidates.find(item => item.sessionId === selected);
  if (confirmed) return <section className={styles.page}><h2>보강 일정이 확정되었어요</h2><p role="status">{parentInstant(confirmed, data?.timezone ?? "Asia/Seoul")}</p><p>홈과 일정에서 다시 확인할 수 있어요. 변경이나 취소는 학원으로 문의해 주세요.</p><Link className="primary-button" to="/parent/schedule">일정 확인하기</Link></section>;
  return <section className={styles.page} aria-label="보강 시간 선택">
    <p>참여할 시간을 선택하면 바로 확정됩니다. 같은 과정의 다른 반 수업도 선택할 수 있어요.</p>
    {notice && <p role="alert" className={styles.notice}>{notice}</p>}
    {query.isLoading && <p role="status">보강 시간을 확인하고 있어요.</p>}
    {query.error && <div role="alert"><p>보강 시간을 불러오지 못했어요. 다시 시도하거나 학원에 문의해 주세요.</p><button type="button" onClick={() => { setSelected(null); query.retry(); }}>다시 불러오기</button></div>}
    {!query.isLoading && !query.error && data && <>
      {data.state === "PREPARING" ? <p role="status">{data.message || "학원에서 보강 시간을 정리하고 있어요"}</p>
        : data.state === "CLOSED" ? <p role="status">이미 확정되었거나 더 이상 선택할 수 없는 보강입니다. 홈과 일정에서 확인하고, 변경은 학원에 문의해 주세요.</p>
        : candidates.length === 0 ? <div className={styles.notice}><p>지금 선택할 수 있는 보강 시간이 없어요. 학원에 가능한 일정을 문의해 주세요.</p><button type="button" onClick={query.retry}>다시 불러오기</button></div>
        : <><p className={styles.meta}>{parentDate(data.from)}–{parentDate(data.through)}{data.timezone !== "Asia/Seoul" && " · 현지 시간 기준"}</p><fieldset className={styles.options} disabled={pending}><legend>참여할 보강 시간</legend>{candidates.map(item => <label className={styles.option} key={item.sessionId} data-selected={selected === item.sessionId}><input type="radio" name="makeup-time" checked={selected === item.sessionId} onChange={() => setSelected(item.sessionId)} /><span><strong>{parentDate(item.date)} {item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}</strong><span>{item.className} · {item.instructorName} 선생님</span>{item.room && <span>{item.room}</span>}</span></label>)}</fieldset><button type="button" className="primary-button button-brand" disabled={!chosen || pending} onClick={() => { if (chosen) { setSelected(null); void select(chosen.sessionId); } }}>{pending ? "확정하고 있어요" : "선택한 시간으로 확정하기"}</button></>}
    </>}
    {!pending && <Link className={styles.textLink} to="/parent/home">나중에 선택하기</Link>}
    <Link className={styles.textLink} to="/parent/schedule">전체 일정 보기</Link>
  </section>;
}
