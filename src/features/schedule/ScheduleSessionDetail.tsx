import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import type { ReactNode } from "react";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { Modal } from "../../shared/ui/Modal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./ScheduleSessionDetail.module.css";

const formatDate = (date: string) => new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
  weekday: "short",
}).format(new Date(`${date}T00:00:00`));

export function ScheduleSessionDetail({ children, pending = false, canAssign = false, canEdit = false, onAssign, onClose, onEdit, rosterVisible, session }: {
  children?: ReactNode;
  pending?: boolean;
  canAssign?: boolean;
  canEdit?: boolean;
  onAssign?: () => void;
  onClose: () => void;
  onEdit?: () => void;
  rosterVisible: boolean;
  session: ScheduleSession;
}) {
  const { confirmDiscard } = useUnsavedChanges(false);
  const close = () => { if (!pending) confirmDiscard(onClose); };
  return <Modal ariaLabel="수업 회차 상세" eyebrow={session.typeLabel} onClose={close} title={session.className}>
    <div className={styles.heading}>
      <div><strong>{session.courseName}</strong><span>{formatDate(session.date)} · {session.startsAt.slice(0, 5)}–{session.endsAt.slice(0, 5)}</span></div>
      <StatusBadge status={session.statusLabel} />
    </div>
    <dl className={styles.details}>
      <div><dt>강사</dt><dd>{session.instructor?.name ?? "미배정"}</dd></div>
      <div><dt>강의실</dt><dd>{session.room || "미정"}</dd></div>
      <div><dt>반 ID</dt><dd>{session.classId}</dd></div>
      <div><dt>회차 ID</dt><dd>{session.id}</dd></div>
    </dl>
    <section className={styles.roster}>
      <h3>수강생</h3>
      {!rosterVisible
        ? <p>전체 시간표에서는 담당 밖 학생 정보를 표시하지 않습니다.</p>
        : session.roster.length === 0
          ? <p>등록된 수강생이 없습니다.</p>
          : <ul>{session.roster.map((student) => <li key={student.id}><strong>{student.name}</strong><span>{student.grade}</span></li>)}</ul>}
    </section>
    {session.type === "makeup" && canAssign && <p>이번 수업 참여 학생은 정규반 배정이 아닌 보강 관리에서 변경해 주세요.</p>}
    {children}
    <div className={styles.actions}><button className="ghost-button" disabled={pending} onClick={close} type="button">닫기</button>{canAssign && session.type === "regular" && <button className="ghost-button" disabled={pending} onClick={() => onAssign && confirmDiscard(onAssign)} type="button">학생 관리</button>}{canEdit && <button className="primary-button" disabled={pending} onClick={() => onEdit && confirmDiscard(onEdit)} type="button">학기 수업 수정</button>}</div>
  </Modal>;
}
