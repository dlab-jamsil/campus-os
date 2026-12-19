import { useEffect, useState } from "react";
import type { KioskNotice } from "../api/dashboard-repository";
import s from "./KioskNoticeCard.module.css";

type Card = Omit<KioskNotice, "expiresAt">;

export function KioskNoticeCard({ notices }: { notices: Card[] }) {
  const [index, select] = useState(0);
  const [lastScroll, setLastScroll] = useState(0);
  const active = index % notices.length;
  const item = notices[active];
  useEffect(() => {
    if (notices.length < 2) return;
    const timer = window.setTimeout(() => select((active + 1) % notices.length), 7000);
    return () => window.clearTimeout(timer);
  }, [active, notices.length, lastScroll]);
  if (!item) return null;
  return <section aria-label="태블릿 공지" className={s.card}>
    <div className={s.body} key={active}>
      <div className={s.copy} onScroll={event => setLastScroll(event.timeStamp)}>
        <span>{item.tag}</span>
        <strong>{item.title}</strong>
        <p>{item.content}</p>
      </div>
      {item.image && <img key={item.image} src={item.image} alt="" onError={event => { event.currentTarget.hidden = true; }} />}
    </div>
    {notices.length > 1 && <div className={s.pages}>
      {notices.map((_, i) => <button type="button" key={i} aria-label={String(i + 1) + "번째 공지"} aria-pressed={i === active} onClick={() => select(i)} />)}
    </div>}
  </section>;
}
