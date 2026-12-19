import { StudentLink } from "../../entities/StudyLinks";
import { Pencil, UserPlus } from "lucide-react";
import { useState } from "react";
import { ContestRegistrationEditor, type RegistrationActions } from "./ContestRegistrationEditor";
import { contestRegistrationStatusLabel, contestResultText, type ContestRegistration } from "../../entities/contest/contest-registrations";
import type { KeyedResources } from "../../shared/lib/keyed-resources";
import { IconButton } from "../../shared/ui/IconButton";
import { StatusBadge, type StatusTone } from "../../shared/ui/StatusBadge";
import styles from "./ContestRegistrationsPanel.module.css";

type Registrations = KeyedResources<ContestRegistration[]>;
const statusTone: Record<ContestRegistration["registrationStatus"], StatusTone> = { PREPARING: "warn", SUBMITTED: "done", CANCELLED: "neutral" };
const active = (items: ContestRegistration[]) => items.filter((item) => item.registrationStatus !== "CANCELLED");

/** 대회 선택 목록의 참가 수입니다. 취소한 접수는 세지 않습니다. */
export function ContestRegistrationCount({ registrations, contestId }: { registrations: Registrations; contestId: string }) {
  const items = registrations.data[contestId];
  const text = registrations.failed.includes(contestId) ? "참가 확인 불가" : !items ? (registrations.isLoading ? "참가 확인 중" : null) : active(items).length ? `참가 ${active(items).length}명` : "참가 학생 없음";
  return text ? <small className={styles.count}>{text}</small> : null;
}

/** 선택한 대회의 참가 학생과 접수 상태·결과 연결을 읽습니다. 관리자와 직원은 접수와 결과 연결을 편집합니다. */
export function ContestRegistrationsPanel({ registrations, contestId, contestName, actions }: { registrations: Registrations; contestId: string; contestName: string; actions?: RegistrationActions }) {
  const [editing, setEditing] = useState<ContestRegistration | null | undefined>(undefined);
  const items = registrations.data[contestId];
  const failed = registrations.failed.includes(contestId);
  const sorted = items ? [...active(items), ...items.filter((item) => item.registrationStatus === "CANCELLED")] : [];
  return <section aria-labelledby="contest-registrations-heading" className={styles.panel}>
    <header><h3 id="contest-registrations-heading">{contestName} 참가 학생 {items ? `${active(items).length}명` : ""}</h3>{actions && <button className="ghost-button" disabled={failed || !items} onClick={() => setEditing(null)} type="button"><UserPlus aria-hidden="true" size={18} />참가 학생 추가</button>}</header>
    {failed && <div className={styles.error} role="alert"><span>참가 명단을 불러오지 못했습니다.</span><button className="ghost-button" onClick={registrations.retry} type="button">다시 불러오기</button></div>}
    {!failed && !items && <p className={styles.note} role="status">{registrations.isLoading ? "참가 명단을 불러오는 중입니다." : "참가 명단이 없습니다."}</p>}
    {items && !items.length && <p className={styles.note}>아직 접수 명단에 등록한 학생이 없습니다.</p>}
    {sorted.length > 0 && <ul aria-label={`${contestName} 참가 학생`}>{sorted.map((item) => <li data-status={item.registrationStatus} key={item.id}>
      <div><strong><StudentLink id={item.studentId} name={item.studentName}/></strong>{item.grade && <span>{item.grade}</span>}</div>
      <span className={styles.result}>{contestResultText(item) ?? "결과 미연결"}</span>
      <StatusBadge status={contestRegistrationStatusLabel[item.registrationStatus]} tone={statusTone[item.registrationStatus]} />{actions && <IconButton label={`${item.studentName} 접수 수정`} onClick={() => setEditing(item)}><Pencil aria-hidden="true" size={16} /></IconButton>}
    </li>)}</ul>}
    <p className={styles.note}>학생을 추가하거나 수정할 때 예선 통과, 본선 진출, 수상 결과도 기록할 수 있습니다.</p>
    {editing !== undefined && actions && <ContestRegistrationEditor key={editing?.id ?? "new"} initial={editing} openExisting={(id) => {
      const existing = items?.find((item) => item.studentId === id);
      if (existing) setEditing(existing);
      return !!existing;
    }} contestId={contestId} actions={actions} onClose={() => setEditing(undefined)} />}
  </section>;
}
