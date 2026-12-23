import { studentLabels, type StudentLabeler } from "../../entities/student/student-label";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import { LOGIN_ID_PATTERN, managedAccountError } from "./managed-account-errors";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import styles from "./ManagedAccountForm.module.css";

export type StudentAccountCreation = {
  search: (keyword: string, signal: AbortSignal) => Promise<StudentDirectoryItem[]>;
  create: { execute: (input: { studentId: string; loginId: string }) => Promise<void>; isPending: boolean };
};
export function StudentAccountCreateForm({ creation, student, onClose }: {
  creation: StudentAccountCreation; student?: { id: string; name: string }; onClose: () => void;
}) {
  const loginIdHint = useId();
  const studentLabel = useId();
  const changeButton = useRef<HTMLButtonElement>(null);
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<StudentDirectoryItem[]>([]);
  const [chosen, setChosen] = useState<StudentDirectoryItem | null>(null);
  const [focusTarget, setFocusTarget] = useState<"change" | "search" | null>(null);
  const [loginId, setLoginId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [labelStudent, setLabelStudent] = useState(() => studentLabels([]));
  const directory = useRef<StudentLabeler | null>(null);
  useEffect(() => { directory.current = null; }, [creation.search]);
  const studentId = student?.id ?? chosen?.id ?? "";
  useEffect(() => {
    if (student) return;
    const controller = new AbortController();
    setLoading(true); setSearchError(false);
    // 입력을 잠시 모아서 보내고, 다음 입력이 오면 이전 요청을 취소해 늦게 온 응답을 버린다.
    const timer = setTimeout(() => {
      creation.search(keyword, controller.signal).then(async (result) => {
        if (controller.signal.aborted) return;
        const labels = !keyword ? studentLabels(result)
          : directory.current ?? await creation.search("", controller.signal).then(studentLabels, () => null);
        if (controller.signal.aborted) return;
        directory.current = labels;
        setLabelStudent(() => labels ?? studentLabels([]));
        setItems(result);
      }).catch(() => { if (!controller.signal.aborted) { setItems([]); setSearchError(true); } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [creation.search, keyword, student, revision]);
  useEffect(() => {
    if (focusTarget === "change") changeButton.current?.focus();
  }, [focusTarget]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = loginId.trim().toLowerCase();
    if (!LOGIN_ID_PATTERN.test(normalized)) { setError("아이디는 영문·숫자로 시작하는 3~100자이며 영문, 숫자, 점, 밑줄, 하이픈만 사용할 수 있습니다."); return; }
    if (!studentId) return;
    setError("");
    try { await creation.create.execute({ studentId, loginId: normalized }); onClose(); }
    catch (cause) { setError(managedAccountError(cause)); }
  };
  const pending = creation.create.isPending;
  const choose = (id: string) => {
    const item = items.find((candidate) => candidate.id === id);
    if (!item) return;
    setChosen(item); setFocusTarget("change");
  };
  return <form className={styles.form} onSubmit={submit}>
    {student ? <p>학생 <strong>{student.name}</strong></p> : <div aria-labelledby={studentLabel} className={styles.field} role="group">
      <span id={studentLabel}>학생</span>
      {chosen ? <div className={styles.chosen}>
        <span role="status"><strong>{chosen.name}</strong> · {labelStudent(chosen).detail}</span>
        <button aria-label={`선택한 학생 ${labelStudent(chosen).text} 변경`} className="ghost-button" disabled={pending} onClick={() => { setChosen(null); setFocusTarget("search"); }} ref={changeButton} type="button">변경</button>
      </div> : <SearchableSelect
        ariaLabel="학생 검색"
        autoFocus={focusTarget === "search"}
        disabled={pending}
        emptyText="조건에 맞는 학생이 없습니다. 학생 관리에서 등록 여부를 확인해 주세요."
        listPlacement="inline"
        onChange={choose}
        options={items.map((item) => ({ value: item.id, label: item.name, description: labelStudent(item).detail }))}
        placeholder="학생 이름을 입력하세요"
        remote={{ query: keyword, onQueryChange: setKeyword, status: loading ? "loading" : searchError ? "error" : "ready", loadingText: "학생을 불러오는 중…", errorText: "학생을 불러오지 못했습니다.", onRetry: () => setRevision((value) => value + 1) }}
        value=""
      />}
    </div>}
    <label><span>로그인 아이디</span><input aria-describedby={loginIdHint} name="loginId" spellCheck={false} autoCapitalize="none" autoComplete="off" disabled={pending} maxLength={100} onChange={(event) => setLoginId(event.target.value)} required value={loginId} /></label>
    <p id={loginIdHint}>영문·숫자로 시작하는 3~100자. 영문, 숫자, 점(.), 밑줄(_), 하이픈(-)을 사용할 수 있습니다.</p>
    <p>임시 비밀번호는 계정을 만든 직후 한 번만 표시됩니다.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button className="ghost-button" disabled={pending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={pending || !studentId || !loginId.trim()} type="submit">{pending ? "생성 중…" : "학생 계정 만들기"}</button></div>
  </form>;
}
