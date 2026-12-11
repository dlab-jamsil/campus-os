import { useEffect, useId, useState, type FormEvent } from "react";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import { LOGIN_ID_PATTERN, managedAccountError } from "./managed-account-errors";
import styles from "./ManagedAccountForm.module.css";

export type StudentAccountCreation = {
  search: (keyword: string, signal: AbortSignal) => Promise<StudentDirectoryItem[]>;
  create: { execute: (input: { studentId: string; loginId: string }) => Promise<void>; isPending: boolean };
};
export function StudentAccountCreateForm({ creation, student, onClose }: {
  creation: StudentAccountCreation; student?: { id: string; name: string }; onClose: () => void;
}) {
  const loginIdHint = useId();
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<StudentDirectoryItem[]>([]);
  const [studentId, setStudentId] = useState(student?.id ?? "");
  const [loginId, setLoginId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (student) return;
    const controller = new AbortController();
    setLoading(true); setSearchError(false); setStudentId("");
    const timer = setTimeout(() => {
      creation.search(keyword, controller.signal).then((result) => {
        if (!controller.signal.aborted) setItems(result);
      }).catch(() => { if (!controller.signal.aborted) { setItems([]); setSearchError(true); } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [creation.search, keyword, student, revision]);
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
  return <form className={styles.form} onSubmit={submit}>
    {student ? <p>학생 <strong>{student.name}</strong></p> : <>
      <label><span>학생 검색</span><input disabled={pending} maxLength={100} onChange={(event) => setKeyword(event.target.value)} placeholder="학생 이름 검색" value={keyword} /></label>
      <label><span>학생 선택</span><select disabled={pending || loading || searchError} onChange={(event) => setStudentId(event.target.value)} required value={studentId}><option value="">{loading ? "불러오는 중…" : "학생을 선택해 주세요"}</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.grade} · 학생 번호 {item.id}</option>)}</select></label>
      {searchError ? <p role="alert">학생을 불러오지 못했습니다. <button className="ghost-button" onClick={() => setRevision((value) => value + 1)} type="button">다시 불러오기</button></p> : !loading && items.length === 0 && <p>조건에 맞는 학생이 없습니다. 재원생 관리에서 학생 등록 여부를 확인해 주세요.</p>}
    </>}
    <label><span>로그인 아이디</span><input aria-describedby={loginIdHint} name="loginId" spellCheck={false} autoCapitalize="none" autoComplete="off" disabled={pending} maxLength={100} onChange={(event) => setLoginId(event.target.value)} required value={loginId} /></label>
    <p id={loginIdHint}>영문·숫자로 시작하는 3~100자. 영문, 숫자, 점(.), 밑줄(_), 하이픈(-)을 사용할 수 있습니다.</p>
    <p>임시 비밀번호는 생성 후 한 번 표시됩니다. 이미 계정이 있는 학생은 계정 관리에서 재발급해 주세요.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button className="ghost-button" disabled={pending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={pending || !studentId || !loginId.trim() || (!student && (loading || searchError))} type="submit">{pending ? "생성 중…" : "학생 계정 만들기"}</button></div>
  </form>;
}
