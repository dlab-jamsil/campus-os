import { useEffect, useState } from "react";
import type { MessageTemplate } from "../../entities/messages/message-models";
import type { AttendanceNotificationAccess, AttendanceTemplateState } from "../../entities/messages/notification-models";
import styles from "./AttendanceNotifications.module.css";
const labels = { ARRIVAL: "등원", ABSENCE: "결석", LATE: "지각", DEPARTURE: "하원" };
const states: Record<AttendanceTemplateState, string> = { NOT_CONNECTED: "미연결", READY: "사용 가능", SMS_ONLY_FALLBACK: "대체 문자만 사용", UNAVAILABLE: "사용 불가", UNRECOGNIZED: "알 수 없음" };
export function AttendanceNotifications({ access, templates }: { access: AttendanceNotificationAccess; templates: MessageTemplate[] }) {
  const [draft, setDraft] = useState(access.data);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setDraft(access.data); }, [access.data]);
  if (!draft) return <div className={styles.panel}>{access.error ? <><p role="alert">{access.error.message}</p><button type="button" className="ghost-button" onClick={access.retry}>다시 불러오기</button></> : <p role="status">출석 알림 설정을 불러오는 중…</p>}</div>;
  const valid = draft.startsAt < draft.endsAt && Number.isInteger(draft.absenceAfterMinutes) && draft.absenceAfterMinutes >= 1 && draft.absenceAfterMinutes <= 180 && (!draft.enabled || draft.templates.some(item => item.supported && item.templateId));
  const available = templates.filter(item => item.active && item.purpose !== "ADVERTISING" && (item.channel === "TEXT" || (item.channel === "ALIMTALK" && (item.defaultChannelPolicy === "ALIMTALK_ONLY" ? item.alimtalkSendable : item.fallbackContent))));
  return <form className={styles.panel} onChange={() => setSaved(false)} onSubmit={event => { event.preventDefault(); if (valid && !access.isPending) void access.save(draft).then(() => setSaved(true)).catch(() => undefined); }}>
    <header><h2>출석 알림</h2><p>출결 기록에 맞춰 보호자에게 안내합니다. 같은 학생·날짜·알림 종류는 한 번만 보내며, 출결 수정은 다시 알리지 않습니다.</p></header>
    <fieldset disabled={access.isPending}><label className={styles.toggle}><input type="checkbox" checked={draft.enabled} onChange={event => setDraft({ ...draft, enabled: event.target.checked })} />출석 알림 사용</label>
      <div className={styles.fields}><label>발송 시작<input type="time" required value={draft.startsAt.slice(0, 5)} onChange={event => setDraft({ ...draft, startsAt: `${event.target.value}:00` })} /></label><label>발송 종료<input type="time" required value={draft.endsAt.slice(0, 5)} onChange={event => setDraft({ ...draft, endsAt: `${event.target.value}:00` })} /></label><label>결석 판정 (수업 시작 후 분)<input type="number" min={1} max={180} required value={draft.absenceAfterMinutes} onChange={event => setDraft({ ...draft, absenceAfterMinutes: Number(event.target.value) })} /></label></div>
      <p>캠퍼스 시간대 기준입니다. 발송 시간 밖의 기록은 다음 날 몰아 보내지 않습니다.</p>
      <div className={styles.rows}>{draft.templates.map(item => <div className={styles.row} key={item.kind}><strong>{labels[item.kind]}</strong><label>{labels[item.kind]} 템플릿<select value={item.templateId ?? ""} onChange={event => setDraft({ ...draft, templates: draft.templates.map(row => row.kind === item.kind ? { ...row, templateId: event.target.value || null } : row) })}><option value="">연결 안 함</option>{available.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}{item.templateId && !available.some(template => template.id === item.templateId) && <option value={item.templateId}>현재 연결 (사용 가능 여부 확인 필요)</option>}</select></label><span>{!item.supported ? "하원 기록 기능 후 사용" : access.data?.templates.find(row => row.kind === item.kind)?.templateId === item.templateId ? states[item.state] ?? "알 수 없음" : "저장 후 상태 확인"}</span></div>)}</div>
    </fieldset>
    {!valid && <p role="alert">시작보다 늦은 종료 시각, 1~180분의 결석 판정과 사용할 템플릿을 확인해 주세요.</p>}
    {access.error && <div role="alert"><p>{access.error.message}</p><button type="button" className="ghost-button" onClick={access.retry}>최신 설정 다시 불러오기</button></div>}
    {saved && <p role="status">출석 알림 설정을 저장했습니다.</p>}
    <button type="submit" className="primary-button" disabled={!valid || access.isPending}>{access.isPending ? "저장 중…" : "출석 알림 저장"}</button>
  </form>;
}
