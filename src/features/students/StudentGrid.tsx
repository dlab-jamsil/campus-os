import { X } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import type { SendStudentChange } from "../../entities/student/api/student-grid-repository";
import type { SeatHoldLoader } from "../../entities/student/api/student-lifecycle-repository";
import { isApiError } from "../../shared/api/api-error";
import { Modal } from "../../shared/ui/Modal";
import { useDiscardConfirmation, useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { SeatHoldNotice } from "./SeatHoldNotice";
import { relationshipOptions } from "./student-edit-model";
import { blank, createFields, editFields, fromStudent, grades, headings, onboarding, saveChanges, validate, type Cells } from "./student-grid";
import styles from "./StudentGrid.module.css";

type Row = {
  id: string; student?: StudentDirectoryItem; before: Cells; cells: Cells;
  saved?: boolean; uncertain?: boolean; partial?: boolean; error?: string;
};
type Props = {
  students?: StudentDirectoryItem[];
  classes: { id: string; name: string; courseId: string; courseName: string; lastSessionDate: string }[];
  stages: { id: string; courseId: string; label: string }[];
  seatHolds?: SeatHoldLoader;
  send: SendStudentChange;
  onClose: (refresh: boolean) => void;
};
const newRow = (student?: StudentDirectoryItem): Row => {
  const cells = student ? fromStudent(student) : blank();
  return { student, cells, before: cells, id: student?.id ?? crypto.randomUUID() };
};
const dirty = (row: Row) => !row.saved && Object.keys(row.cells).some(key => row.cells[key as keyof Cells] !== row.before[key as keyof Cells]);
const identity = (row: Row) => [row.cells.name.trim(), row.cells.guardian.replace(/\D/g, ""), row.cells.birthDate].join("|");

export function StudentGrid({ students, classes, stages, seatHolds, send, onClose }: Props) {
  const [rows, setRows] = useState(() => students?.map(newRow) ?? [newRow(), newRow()]);
  const [pending, setPending] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const changes = rows.filter(row => dirty(row) && !row.uncertain);
  const { confirmDiscard: removeRow } = useDiscardConfirmation();
  const { rememberField, confirmDiscard } = useUnsavedChanges(pending || rows.some(dirty));
  const title = students ? "학생 정보 수정" : "여러 명 등록";
  const patch = useCallback((id: string, value: Partial<Row>) =>
    setRows(current => current.map(item => item.id === id ? { ...item, ...value } : item)), []);
  const remove = useCallback((row: Row) => {
    const discard = () => setRows(current => current.filter(item => item.id !== row.id));
    if (dirty(row)) removeRow(discard);
    else discard();
  }, [removeRow]);
  const save = async () => {
    if (pending || !changes.length) return;
    setPending(true);
    let failed = rows.some(row => row.uncertain);
    for (const row of changes) {
      if (!mounted.current) return;
      const { cells, student, before, id } = row;
      const duplicate = !student && rows.some(other => other !== row && identity(row) === identity(other));
      const error = validate(cells, student ? before : undefined) || (duplicate ? "같은 이름과 연락처, 생년월일이 중복됩니다." : "");
      if (error) { patch(id, { error }); failed = true; continue; }
      setAttempted(true);
      try {
        if (student) {
          await saveChanges(before, cells, student, send, () => patch(id, { before: { ...cells, guardian: before.guardian }, partial: true }));
        } else {
          await send({ kind: "create", input: onboarding(cells) });
        }
        patch(id, { saved: true, error: "", partial: false });
      } catch (cause) {
        failed = true;
        const uncertain = !student && !(isApiError(cause) && cause.status && [400, 403, 409, 422].includes(cause.status));
        patch(id, { uncertain, error: uncertain ? "등록 여부를 알 수 없어 다시 보내지 않습니다. 학생 목록을 확인하세요." : cause instanceof Error ? cause.message : "저장하지 못했습니다." });
      }
    }
    setPending(false);
    if (!failed && mounted.current) onClose(true);
  };
  return <Modal onFocusCapture={rememberField} className={styles.modal} title={title} dismissible={!pending} onClose={() => confirmDiscard(() => onClose(attempted))}>
    <div className={styles.grid}>
      {!students && <p>학생명, 학년, 대표 보호자 연락처, 최초 반, 첫 수업일을 입력하세요. 빈 행은 등록하지 않습니다.</p>}
      <div className={styles.scroll}>
        <table aria-label={title}>
          <thead><tr><th scope="col">행</th>{(students ? editFields : createFields).map(key => <th scope="col" key={key}>{headings[key]}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <GridRow key={row.id} row={row} index={index} pending={pending}
            classes={classes} stages={stages} patch={patch} remove={remove} />)}</tbody>
        </table>
      </div>
      {seatHolds && !students && rows.map((row, i) => {
        const item = classes.find(option => option.id === row.cells.classId);
        const from = row.cells.firstClassDate;
        return item && from && !row.saved && <div key={row.id} aria-label={`${i + 1}행 자리 유지`}><SeatHoldNotice classId={item.id} from={from} to={item.lastSessionDate > from ? item.lastSessionDate : from} load={seatHolds} /></div>;
      })}
      {rows.some(row => row.error || row.partial) && <div className={styles.errors} role="alert">{rows.map((row, i) => (row.error || row.partial) && <p key={row.id}>{i + 1}행 {row.partial && "기본정보는 저장했습니다. "}{row.error}</p>)}</div>}
      <div className={styles.actions}>
        {!students && <button className="ghost-button" type="button" disabled={pending} onClick={() => setRows([...rows, newRow()])}>행 추가</button>}
        <span role="status">{changes.length}명 {students ? "수정" : "등록"} 예정</span>
        <button className="primary-button" disabled={pending || !changes.length} onClick={() => void save()} type="button">{pending ? "저장 중" : students ? "변경 저장" : "한 번에 등록"}</button>
      </div>
    </div>
  </Modal>;
}

type RowProps = Pick<Props, "classes" | "stages"> & {
  row: Row; index: number; pending: boolean;
  patch: (id: string, value: Partial<Row>) => void;
  remove: (row: Row) => void;
};
const GridRow = memo(function GridRow({ row, index, pending, classes, stages, patch, remove }: RowProps) {
  const cell = (key: keyof Cells) => {
    const value = row.cells[key];
    const props = {
      value, "aria-label": `${index + 1}행 ${headings[key]}`,
      disabled: pending || row.saved || row.uncertain || (key === "guardian" && !!row.student && !row.student.primaryGuardian),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        patch(row.id, { cells: { ...row.cells, [key]: e.target.value, ...(key === "classId" && { initialStageId: "" }) }, error: "" }),
    };
    if (key === "grade") return <select {...props}><option value="">학년 선택</option>{value && !grades.includes(value) && <option>{value}</option>}{grades.map(item => <option key={item}>{item}</option>)}</select>;
    if (key === "relationship" || key === "additionalRelationship") return <select {...props}>{relationshipOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>;
    if (key === "status") return <select {...props}><option value="ACTIVE">재원</option><option value="WAITING">대기</option></select>;
    if (key === "classId") return <select {...props} className={styles.wide}><option value="">반 선택</option>{classes.map(item => <option key={item.id} value={item.id}>{item.name} · {item.courseName}</option>)}</select>;
    if (key === "initialStageId") {
      const courseId = classes.find(item => item.id === row.cells.classId)?.courseId;
      return <select {...props} disabled={props.disabled || !courseId} className={styles.wide}><option value="">진단 필요</option>{stages.filter(item => item.courseId === courseId).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>;
    }
    if (key === "memo") return <textarea {...props} rows={1} />;
    return <input {...props} className={key === "name" ? styles.name : undefined} type={key.endsWith("Date") ? "date" : headings[key].includes("연락처") ? "tel" : "text"} />;
  };
  return <tr data-saved={row.saved}>
    <th scope="row">{index + 1}{row.saved ? " 완료" : row.error ? " 확인" : ""}
      {!row.student && !row.saved && !row.uncertain &&
        <IconButton plain label={`${index + 1}행 삭제`} disabled={pending} onClick={() => remove(row)}><X aria-hidden="true" size={16} /></IconButton>}
    </th>
    {(row.student ? editFields : createFields).map(key => <td key={key}>{cell(key)}</td>)}
  </tr>;
});
