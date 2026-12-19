import { useEffect, useRef, useState } from "react";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import styles from "./StudentRecordPicker.module.css";

type StudentOption = { id: string; name: string; grade: string | null };
export type SearchStudents = (keyword: string, signal?: AbortSignal) => Promise<{ items: StudentOption[]; total: number }>;

export function StudentRecordPicker({ search, value, onChange, disabled }: {
  search: SearchStudents; value: string; onChange: (id: string) => void; disabled: boolean;
}) {
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState<Awaited<ReturnType<SearchStudents>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const changeButton = useRef<HTMLButtonElement>(null);
  const chosen = page?.items.find(item => item.id === value);
  useEffect(() => {
    if (value) changeButton.current?.focus();
  }, [value]);
  useEffect(() => {
    if (!keyword.trim() || value) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void search(keyword.trim(), controller.signal).then(result => {
        if (!controller.signal.aborted) setPage(result);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [keyword, search, revision, value]);
  const update = (next: string) => {
    setKeyword(next); setFailed(false); setPage(null);
  };
  const description = (item: StudentOption) => (item.grade || "학년 미등록") + " · #" + item.id;
  return <div className={styles.field} role="group" aria-label="학생">
    <span>학생</span>
    {chosen ? <div className={styles.chosen}>
      <span role="status"><strong>{chosen.name}</strong> · {description(chosen)}</span>
      <button ref={changeButton} type="button" className="ghost-button" disabled={disabled}
        aria-label={`선택한 학생 ${chosen.name} 변경`} onClick={() => { update(""); onChange(""); }}>변경</button>
    </div> : <SearchableSelect ariaLabel="학생 검색" autoFocus disabled={disabled} listPlacement="inline"
      placeholder="학생 이름을 입력하세요" value="" onChange={onChange}
      emptyText={keyword.trim() ? "일치하는 학생이 없습니다." : "학생 이름을 입력하세요."}
      options={(page?.items ?? []).map(item => ({ value: item.id, label: item.name, description: description(item) }))}
      remote={{ query: keyword, onQueryChange: update, status: failed ? "error" : keyword.trim() && !page ? "loading" : "ready",
        errorText: "학생을 불러오지 못했습니다.", onRetry: () => { setFailed(false); setRevision(n => n + 1); } }} />}
    {!chosen && page && page.total > page.items.length && <p role="status">이름을 더 입력해 범위를 좁혀 주세요.</p>}
  </div>;
}
