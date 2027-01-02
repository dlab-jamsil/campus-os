import { useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Extension } from "@codemirror/state";
import type { LessonTutoringAccess } from "../../entities/models";
import { StudentSearchSelect, studentSearchOptions } from "../../shared/ui/StudentSearchSelect";
import { useTutoringStudents } from "./useTutoringStudents";
import { useLessonTutoring } from "./useLessonTutoring";
import styles from "./LessonTutoringBar.module.css";

type Props = { access?: LessonTutoringAccess; blockId: string; code: string; initialCode: string; onCodeLoaded: (value: string) => void; onReadyChange: (ready: boolean) => void; onResetBinding: (reset: ((value: string) => void) | null) => void; courseId?: string;
  lessonId: string; unitId?: string;
  children: (binding?: { extension: Extension; value: string; id: string }, readOnly?: boolean, preview?: string) => ReactNode };

export function LessonTutoringBar({ access, blockId, children, initialCode, onCodeLoaded, onReadyChange, onResetBinding, lessonId, unitId }: Props) {
  const workspace = useLessonTutoring({ access, blockId, code: initialCode, lessonId, unitId });
  const { candidates, failed, loading, retry } = useTutoringStudents(access, lessonId);
  const [params] = useSearchParams();
  const [choice, setChoice] = useState(params.get("student") ?? "");
  const studentId = candidates.some(student => student.id === choice) ? choice : candidates[0]?.id ?? "";
  const student = useMemo(() => studentSearchOptions(candidates).find(item => item.value === workspace.studentId), [candidates, workspace.studentId]);
  const readOnly = workspace.selected && !workspace.binding;
  const loadedRef = useRef(onCodeLoaded); loadedRef.current = onCodeLoaded;
  const resetRef = useRef(onResetBinding); resetRef.current = onResetBinding;
  const readyRef = useRef(onReadyChange); readyRef.current = onReadyChange;
  useEffect(() => { readyRef.current(!readOnly); if (readOnly) loadedRef.current(""); }, [readOnly]);
  useEffect(() => { if (workspace.binding) loadedRef.current(workspace.binding.text.toString()); }, [workspace.binding]);
  useEffect(() => {
    const text = workspace.binding?.text;
    resetRef.current(text ? (value) => text.doc?.transact(() => { text.delete(0, text.length); text.insert(0, value); }) : null);
    return () => resetRef.current(null);
  }, [workspace.binding]);
  const teacherPresent = workspace.presence.some(person => person.role === "teacher");
  return <>
    {access?.actor.role === "teacher" && <section aria-label="학생 코드" className={styles.bar}>
      <div className={styles.studentSelect}><span>학생 코드</span>
        <StudentSearchSelect ariaLabel="코드를 볼 학생" students={candidates} value={studentId} onChange={setChoice}
          disabled={!candidates.length} placeholder={loading ? "학생 목록 불러오는 중…" : failed ? "학생 목록을 불러오지 못했습니다" : candidates.length ? "학생 이름 검색" : "담당 학생 없음"} />
      </div>
      <div className={styles.actions}>{failed ? <button className="ghost-button" type="button" onClick={retry}>학생 목록 다시 불러오기</button> : <button className="primary-button" disabled={!studentId || workspace.status === "loading"} onClick={() => workspace.open(studentId)} type="button">학생 코드 열기</button>}
        {workspace.selected && <button className="ghost-button" onClick={() => { workspace.close(); onCodeLoaded(initialCode); }} type="button">교안 예제로 돌아가기</button>}</div>
      <p className={styles.notice}>{workspace.selected ? `${student?.label ?? "선택한 학생"}의 코드입니다. 수정 내용은 학생에게도 자동 저장됩니다.` : "학생이 접속하지 않아도 저장된 코드를 열고 수정할 수 있습니다."}</p>
    </section>}
    {workspace.selected && <p role="status" className={workspace.error ? styles.error : styles.status}>
      {readOnly && workspace.preview !== undefined ? "저장된 코드입니다. 실시간 연결 전까지 읽기 전용입니다." : workspace.error || (readOnly ? "저장된 코드를 불러오는 중…" : workspace.status === "reconnecting" ? "코드를 다시 연결하고 있습니다. 현재 입력은 유지됩니다." : workspace.saving ? "코드 저장 중…" : "코드 저장됨")}
      {access?.actor.role === "student" && teacherPresent && " · 선생님이 함께 보고 있어요"}
    </p>}
    {children(workspace.binding ? { extension: workspace.binding.extension, value: workspace.binding.text.toString(), id: workspace.binding.id } : undefined, readOnly, readOnly ? workspace.preview ?? "" : undefined)}
  </>;
}
