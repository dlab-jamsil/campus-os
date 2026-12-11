import { useEffect, useState } from "react";
import type { LearningProgram } from "../../entities/models";
import type { DefaultLearningProgram } from "../../entities/course/api/default-learning-program-repository";
import styles from "./DefaultLearningProgramControl.module.css";

export function DefaultLearningProgramControl({ programs, value, isLoading, error, onSave }: { programs: LearningProgram[]; value: DefaultLearningProgram | null; isLoading: boolean; error: Error | null; onSave: (id: string | null) => Promise<void> }) {
  const [selected, setSelected] = useState(value?.programId ?? "");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<Error | null>(null);
  useEffect(() => setSelected(value?.programId ?? ""), [value]);
  const save = async () => {
    setPending(true); setNotice(null); setSaveError(null);
    try { await onSave(selected || null); setNotice("캠퍼스 기본 로드맵을 저장했습니다."); }
    catch (cause) { setSaveError(cause instanceof Error ? cause : new Error("기본 로드맵을 저장하지 못했습니다.")); }
    finally { setPending(false); }
  };
  return <div className={styles.control}>
    <label><span>캠퍼스 기본 로드맵</span><select aria-label="캠퍼스 기본 로드맵" disabled={isLoading || pending || !value} value={selected} onChange={(event) => { setSelected(event.target.value); setNotice(null); }}><option value="">기본값 없음</option>{programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}</select></label>
    <button className="ghost-button" disabled={isLoading || pending || !value || selected === (value.programId ?? "")} onClick={() => void save()} type="button">{pending ? "저장 중" : "기본 로드맵 저장"}</button>
    <p>개별 배정과 수강 로드맵이 없는 학생에게 표시합니다.</p>
    {(error || saveError) && <span role="alert">{error?.message ?? saveError?.message}</span>}
    {notice && <span role="status">{notice}</span>}
  </div>;
}
