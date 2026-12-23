import { studentLabels } from "../../entities/student/student-label";
import { CalendarPlus, Pencil } from "lucide-react";
import type { MakeupRow, PageProps } from "../../entities/models";
import { runAsyncAction } from "../../shared/lib/async-action";
import { IconButton } from "../../shared/ui/IconButton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import styles from "./MakeupList.module.css";

type Props = Pick<PageProps, "onNotify"> & {
  roster: MakeupRow[];
  groups: Map<string, MakeupRow[]>;
  filter: string;
  onFilter: (status: string) => void;
  onEdit: (row: MakeupRow) => void;
  onSave: (row: MakeupRow) => Promise<void>;
};

function shortDate(date: string) {
  const [, month, day] = date.split("-").map(Number);
  return `${month}/${day}`;
}

export function MakeupList({ roster, groups, filter, onFilter, onEdit, onSave, onNotify }: Props) {
  const labelStudent = studentLabels(roster, row => ({ id: row.studentId, name: row.student, grade: row.grade, context: row.course }));
  const confirm = useConfirmation();
  const rows = groups.get(filter) ?? [];

  async function skip(row: MakeupRow) {
    const [, month, day] = row.absentDate.split("-").map(Number);
    if (!await confirm({
      title: `${labelStudent(row)} · ${row.course} · ${month}월 ${day}일 결석 보강을 진행하지 않을까요?`,
      description: "진행 중 목록에서 제외됩니다.",
      confirmLabel: "보강 안 함",
    })) return;
    if (await runAsyncAction(() => onSave({ ...row, status: "보강 안 함", notice: "해당 없음" }), onNotify)) {
      onNotify(`${labelStudent(row)} 보강을 진행하지 않는 것으로 처리했습니다`);
    }
  }

  async function complete(row: MakeupRow) {
    if (await runAsyncAction(() => onSave({ ...row, status: "완료" }), onNotify)) {
      onNotify(`${labelStudent(row)} 보강을 완료 처리했습니다`);
    }
  }

  return <article className={`section-panel ${styles.panel}`}>
    <div className={styles.filters} role="group" aria-label="보강 상태">
      {Array.from(groups, ([status, items]) =>
        status === "연락 요청" && !items.length && filter !== status ? null :
          <button type="button" key={status} aria-pressed={filter === status} onClick={() => onFilter(status)}>
            {status} {items.length}
          </button>
      )}
    </div>
    <div className={styles.scroll}>
      <div role="table" aria-label="보강 관리 목록">
        <div className={styles.head} role="row">
          {["학생", "결석 수업", "결석일 / 사유", "보강 일정 / 담당", "상태 / 보호자 안내", "작업"].map(label =>
            <span role="columnheader" key={label}>{label}</span>
          )}
        </div>
        {rows.map(row => {
          const pending = row.status === "일정 필요";
          return <div className={styles.row} key={row.id} role="row">
            <div role="rowheader"><strong>{labelStudent(row)}</strong> <small>{row.grade}</small></div>
            <div role="cell">{row.course}</div>
            <div role="cell">
              <span className={styles.full}>{row.absentDate}</span>
              <span className={styles.compact}>결석 {shortDate(row.absentDate)} · </span>
              <small>{row.reason}</small>
            </div>
            <div role="cell" className={styles.schedule}>
              {row.contactRequested ? <StatusBadge status="연락 요청" tone="warn" /> : <>
                <span className={styles.full}>{row.scheduledDate === "-" ? "미정" : `${row.scheduledDate} ${row.scheduledTime}`}</span>
                <span className={styles.compact}>보강 {row.scheduledDate === "-" ? "일정 미정" : `${shortDate(row.scheduledDate)} ${row.scheduledTime}`}</span>
              </>}
              <small className={styles.full}>{row.teacher}</small>
              <small className={styles.compact}> · {row.teacher === "미배정" ? "담당 미배정" : `${row.teacher} 선생님`}</small>
            </div>
            <div role="cell" className={styles.badges}>
              <StatusBadge status={row.status} tone={pending ? "action" : undefined} />
              <StatusBadge status={row.notice} tone={row.notice === "안내 필요" ? "action" : undefined} />
            </div>
            <div role="cell" className={styles.actions}>
              {(pending || row.status === "예정") &&
                <IconButton label={labelStudent(row) + (pending ? " 보강 일정 등록" : " 보강 수정")} onClick={() => onEdit(row)}>
                  {pending ? <CalendarPlus aria-hidden="true" size={17} /> : <Pencil aria-hidden="true" size={17} />}
                </IconButton>}
              {pending && <button className="ghost-button" onClick={() => void skip(row)} type="button">보강 안 함</button>}
              {row.status === "예정" && <button className="ghost-button" onClick={() => void complete(row)} type="button">완료</button>}
            </div>
          </div>;
        })}
      </div>
      {!rows.length && <p className={styles.empty}>조건에 맞는 보강이 없습니다.</p>}
    </div>
  </article>;
}
