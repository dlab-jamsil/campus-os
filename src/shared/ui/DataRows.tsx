import { StatusBadge } from "./StatusBadge";

export type DataRowItem = { title: string; meta: string; tag: string; note: string };

function DataRow({ title, meta, tag, note }: DataRowItem) {
  return (
    <article className="data-row">
      <div><strong>{title}</strong><span>{meta}</span></div>
      <p>{note}</p>
      <StatusBadge status={tag} />
    </article>
  );
}

export function DataRows({ rows, query = "" }: { rows: DataRowItem[]; query?: string }) {
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery ? rows.filter((row) => `${row.title} ${row.meta} ${row.tag} ${row.note}`.toLowerCase().includes(normalizedQuery)) : rows;
  if (filtered.length === 0) return <div className="empty-state">검색 결과가 없습니다.</div>;
  return <div className="table-list">{filtered.map((row) => <DataRow key={`${row.title}-${row.meta}`} {...row} />)}</div>;
}

export function SelectableRows({ rows, query = "", onSelect }: { rows: DataRowItem[]; query?: string; onSelect: (row: DataRowItem) => void }) {
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery ? rows.filter((row) => `${row.title} ${row.meta} ${row.tag} ${row.note}`.toLowerCase().includes(normalizedQuery)) : rows;
  if (filtered.length === 0) return <div className="empty-state">검색 결과가 없습니다.</div>;
  return <div className="table-list">{filtered.map((row) => <button className="selectable-row" key={`${row.title}-${row.meta}`} onClick={() => onSelect(row)} type="button"><DataRow {...row} /></button>)}</div>;
}
