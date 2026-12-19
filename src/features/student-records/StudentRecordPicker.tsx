import { useEffect, useState } from "react";
import styles from "./StudentRecordPicker.module.css";

type StudentOption = { id: string; name: string; grade: string | null };
export type SearchStudents = (keyword: string, signal?: AbortSignal) => Promise<{ items: StudentOption[]; total: number }>;

export function StudentRecordPicker({ search, value, onChange, disabled }: {
  search: SearchStudents; value: string; onChange: (id: string) => void; disabled: boolean;
}) {
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState<{ name: string } | null>(null);
  const [page, setPage] = useState<Awaited<ReturnType<SearchStudents>> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    void search(query.name, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [query, search]);
  return <>
    <form className={styles.search} onSubmit={(event) => {
      event.preventDefault();
      if (!keyword.trim() || disabled) return;
      onChange(""); setFailed(false); setPage(null); setQuery({ name: keyword.trim() });
    }}>
      <label>학생 이름<input disabled={disabled} value={keyword} onChange={(event) => {
        setKeyword(event.target.value); setQuery(null); setFailed(false); setPage(null); onChange("");
      }} /></label>
      <button className="ghost-button" disabled={disabled || !keyword.trim()} type="submit">검색</button>
    </form>
    {failed ? <p role="alert">학생을 불러오지 못했습니다. 다시 검색해 주세요.</p> :
      query && <p role="status">{!page ? "검색 중…" : !page.total ? "일치하는 학생이 없습니다." :
        page.total > page.items.length ? "이름을 더 입력해 범위를 좁혀 주세요." : page.total + "명 검색됨"}</p>}
    <label>학생 선택<select disabled={disabled || !page?.items.length} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">학생을 검색하고 선택하세요</option>
      {page?.items.map((student) => <option key={student.id} value={student.id}>{student.name} · {student.grade ?? "학년 미등록"} · #{student.id}</option>)}
    </select></label>
  </>;
}
