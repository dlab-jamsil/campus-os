import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, GripVertical, Search } from "lucide-react";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { schoolGrade } from "../../entities/student/school-year";
import { StudentLink } from "../../entities/StudyLinks";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./StudentSpreadsheetView.module.css";

type Props = {
  error: Error | null;
  isLoading: boolean;
  onRetry: () => void;
  onEdit?: (students: StudentDirectoryItem[]) => void;
  onSelect: (id: string) => void;
  rows: StudentDirectoryItem[];
};

const join = (values: (string | null | undefined)[], fallback = "-") => values.filter(Boolean).join(", ") || fallback;

const studentColumns = ["학생명", "학교명", "학년", "보호자 연락처", "수업 시간", "담당 선생님", "수강 반", "결제 연락처", "학생 연락처", "학생 이메일", "스크래치 아이디", "깃허브 주소", "비고"] as const;
function studentValues(student: StudentDirectoryItem): Record<typeof studentColumns[number], string> {
  return {
    학생명: student.name, 학교명: student.schoolName || "-", 학년: schoolGrade(student.grade, student.status),
    "보호자 연락처": student.primaryGuardian?.phone ?? "-",
    "수업 시간": join(student.enrollments.flatMap(item => item.classTimes)),
    "담당 선생님": join(student.enrollments.map(item => item.instructor?.name)),
    "수강 반": join(student.enrollments.map(item => item.className), "수강 없음"),
    "결제 연락처": student.paymentPhone || "-", "학생 연락처": student.phone || "-", "학생 이메일": student.email || "-",
    "스크래치 아이디": student.scratchId || "-", "깃허브 주소": student.githubUrl || "-", 비고: student.memo || "-",
  };
}

type Column = typeof studentColumns[number];
type Point = { x: number; y: number };
type Selection = { start: Point; end: Point };
const sequence = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
const collator = new Intl.Collator("ko", { numeric: true });
function sortValue(column: Column, value: string) {
  if (column === "학년") return value.replace("예비 ", "").replace(/^[초중고]/, level => String("초중고".indexOf(level)));
  if (column === "수업 시간") return value.replace(/^[월화수목금토일]/, day => String("월화수목금토일".indexOf(day)));
  return value;
}
function move<T>(order: readonly T[], from: number, to: number) {
  const next = [...order];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
function copyText(value: string) {
  // Do not interpret imported notes or names as spreadsheet formulas.
  const text = value.replace(/[\r\n\t]/g, " ");
  return /^\s*[=+@-]/.test(text) && text !== "-" ? "'" + text : text;
}

export function StudentSpreadsheetView({ error, isLoading, onRetry, onEdit, onSelect, rows }: Props) {
  const [columns, setColumns] = useState<readonly Column[]>(studentColumns);
  const [order, setOrder] = useState<string[]>([]);
  const [sort, setSort] = useState<{ column: Column; desc: boolean }>();
  const [selection, select] = useState<Selection>();
  const dragging = useRef(false);
  const source = useRef<{ kind: "row" | "column"; index: number } | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const data = useMemo(() => {
    const records = rows.map(student => ({ student, values: studentValues(student) }));
    const positions = new Map(order.map((id, i) => [id, i]));
    if (sort) records.sort((a, b) => {
      const value = (record: typeof a) => sortValue(sort.column, record.values[sort.column]);
      return collator.compare(value(a), value(b)) * (sort.desc ? -1 : 1);
    });
    else if (order.length) records.sort((a, b) => (positions.get(a.student.id) ?? Infinity) - (positions.get(b.student.id) ?? Infinity));
    return records;
  }, [rows, order, sort]);

  useLayoutEffect(() => { select(undefined); setOrder([]); }, [rows]);
  useLayoutEffect(() => {
    const sheet = table.current!, track = top.current!, frame = shell.current!;
    const resize = () => {
      (track.firstElementChild as HTMLElement).style.width = sheet.offsetWidth + "px";
    };
    const observer = new ResizeObserver(resize);
    observer.observe(sheet);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  const [left, right] = sequence(selection?.start.x ?? -1, selection?.end.x ?? -1);
  const [first, last] = sequence(selection?.start.y ?? -1, selection?.end.y ?? -1);
  function reorder(kind: "row" | "column", from: number, to: number) {
    if (from === to || to < 0 || to >= (kind === "row" ? data.length : columns.length)) return;
    select(undefined);
    if (kind === "row") {
      setOrder(move(data.map(item => item.student.id), from, to));
      setSort(undefined);
    } else setColumns(move(columns, from, to));
  }
  function handle(kind: "row" | "column", index: number) {
    return {
      draggable: true,
      onDragStart(event: React.DragEvent) {
        source.current = { kind, index };
        event.dataTransfer.setData("text/plain", String(index));
      },
      onDragEnd() { source.current = null; },
      onDragOver(event: React.DragEvent) { if (source.current?.kind === kind) event.preventDefault(); },
      onDrop(event: React.DragEvent) {
        event.preventDefault();
        if (source.current?.kind === kind) reorder(kind, source.current.index, index);
        source.current = null;
      },
      onKeyDown(event: React.KeyboardEvent) {
        if (!event.altKey) return;
        const [back, next] = kind === "row" ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
        if (event.key !== back && event.key !== next) return;
        event.preventDefault();
        event.stopPropagation();
        reorder(kind, index, index + (event.key === back ? -1 : 1));
      },
    };
  }
  return <div className={styles.region}>
    <div className={styles.guide} id="spreadsheet-copy-guide">
      <span role="status">{isLoading ? "학생 정보를 불러오는 중…" : selection ? (last - first + 1) + "줄 선택됨" : "드래그 또는 Shift + 방향키로 선택한 뒤 ⌘ C 또는 Ctrl C로 복사하세요."}</span>
      {error && <span className={styles.error} role="alert">학생 정보를 불러오지 못했습니다.<button onClick={onRetry} type="button">다시 불러오기</button></span>}
      <button type="button" className="ghost-button" disabled={!order.length && !sort && columns === studentColumns}
        onClick={() => { setSort(undefined); setOrder([]); setColumns(studentColumns); select(undefined); }}>초기화</button>
      {onEdit && data.length > 0 && !isLoading && !error &&
        <button className="ghost-button" type="button" onClick={() => onEdit(data.map(row => row.student))}>수정하기</button>}
    </div>
    <div className={styles.track} ref={top} onScroll={e => { shell.current!.scrollLeft = e.currentTarget.scrollLeft; }}><div /></div>
    <div className={styles.shell} ref={shell} onMouseUpCapture={() => { dragging.current = false; }} tabIndex={0} aria-describedby="spreadsheet-copy-guide"
      onScroll={e => { top.current!.scrollLeft = e.currentTarget.scrollLeft; }}
      onCopy={event => {
        if (!selection || event.target !== event.currentTarget) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", data.slice(first, last + 1).map(({ values }) =>
          columns.slice(left, right + 1).map(column => copyText(values[column])).join("\t")).join("\n"));
      }}
      onKeyDown={event => {
        if (event.key === "Escape") select(undefined);
        if (event.target !== event.currentTarget || !data.length || !event.key.startsWith("Arrow")) return;
        event.preventDefault();
        const end = { ...(selection?.end ?? { x: 0, y: 0 }) };
        if (selection) {
          if (event.key === "ArrowLeft") end.x = Math.max(0, end.x - 1);
          if (event.key === "ArrowRight") end.x = Math.min(columns.length - 1, end.x + 1);
          if (event.key === "ArrowUp") end.y = Math.max(0, end.y - 1);
          if (event.key === "ArrowDown") end.y = Math.min(data.length - 1, end.y + 1);
        }
        select({ start: event.shiftKey && selection ? selection.start : end, end });
        table.current!.tBodies[0].rows[end.y].cells[end.x + 1].scrollIntoView({ block: "nearest", inline: "nearest" });
      }}>
      <table ref={table} className={styles.table} aria-label="학생 정보 엑셀 모드">
        <thead><tr>
          <th scope="col">열기</th>
          {columns.map((column, x) => {
            const active = sort?.column === column;
            const Arrow = active ? (sort.desc ? ArrowDown : ArrowUp) : ArrowUpDown;
            return <th key={column} scope="col" aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined} {...handle("column", x)}>
              <button type="button" title="정렬 · 열 이동은 드래그 또는 Alt + 좌우 방향키" onClick={() => {
                setSort({ column, desc: active && !sort.desc }); setOrder([]); select(undefined);
              }}>{column}<Arrow size={14} aria-hidden="true" /></button>
            </th>;
          })}
        </tr></thead>
        <tbody>{data.map(({ student, values }, y) => <tr key={student.id}>
          <td>
            <button type="button" {...handle("row", y)} aria-label={student.name + " 행 이동"} title="드래그 또는 Alt + 위아래 방향키"><GripVertical aria-hidden="true" size={16}/></button>
            <IconButton label={student.name + " 상세 열기"} onClick={() => onSelect(student.id)}><Search aria-hidden="true" size={16} /></IconButton>
          </td>
          {columns.map((column, x) => {
            const Cell = column === "학생명" ? "th" : "td";
            return <Cell key={column} scope={Cell === "th" ? "row" : undefined} title={values[column]}
              data-selected={x >= left && x <= right && y >= first && y <= last || undefined}
              onMouseDown={event => {
                if (event.button || (event.target as HTMLElement).closest("a")) return;
                event.preventDefault();
                window.getSelection()?.removeAllRanges();
                shell.current?.focus({ preventScroll: true });
                dragging.current = true;
                select({ start: event.shiftKey && selection ? selection.start : { x, y }, end: { x, y } });
              }} onMouseEnter={event => {
                if (!(event.buttons & 1)) dragging.current = false;
                if (dragging.current) select(current => current && { ...current, end: { x, y } });
              }}>
              {column === "학생명" ? <><StudentLink id={student.id} name={student.name}/>{student.status !== "active" && <StatusBadge status={student.statusLabel}/>}</> : values[column]}
            </Cell>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
