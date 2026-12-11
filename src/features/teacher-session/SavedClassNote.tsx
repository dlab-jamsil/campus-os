import { useEffect, useRef, useState } from "react";
import type { ClassLogNoteLink } from "../../entities/class-log/models";
import type { ClassStudentNote } from "../../entities/schedule/api/class-student-note-repository";
import { isApiError } from "../../shared/api/api-error";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import styles from "./SavedClassNote.module.css";

type Props = { link: ClassLogNoteLink; studentName?: string; index: number; onLoad: (link: ClassLogNoteLink) => Promise<ClassStudentNote> };

export function SavedClassNote({ link, studentName, index, onLoad }: Props) {
  const [note, setNote] = useState<ClassStudentNote | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const loadRef = useRef(onLoad); loadRef.current = onLoad;
  const feedback = useCommandFeedback();
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setNote(null);
    // StrictMode cleans up its first effect before this microtask; do not issue an abandoned read.
    Promise.resolve().then(() => active ? loadRef.current(link) : null).then(result => { if (active && result) setNote(result); }).catch(cause => {
      feedback?.handled(cause);
      if (!active) return;
      setError(isApiError(cause) && cause.status === 404
        ? "메모를 찾을 수 없거나 현재 담당 범위에서 볼 수 없습니다. 삭제 여부를 단정할 수 없으니 데스크에 확인해 주세요."
        : isApiError(cause) && (cause.status === 401 || cause.status === 403)
          ? "학생 메모를 볼 권한을 확인하지 못했습니다. 계정과 담당 범위를 확인해 주세요."
          : "학생 메모를 불러오지 못했습니다. 수업 기록과 작성 중인 내용은 유지됩니다. 다시 확인해 주세요.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [link.noteId, link.enrollmentId, link.sessionId, revision, feedback]);
  const title = studentName ? `${studentName}의 저장된 메모` : `저장된 학생 메모 ${index + 1}`;
  return <article className={styles.note} aria-label={title}>
    <div className={styles.heading}><h4>{title}</h4><button className="ghost-button" disabled={loading} onClick={() => setRevision(value => value + 1)} type="button">메모 다시 확인</button></div>
    {!studentName && <p className={styles.meta}>현재 명단에서 학생 이름을 확인할 수 없습니다.</p>}
    {loading ? <p role="status">학생 메모를 불러오는 중…</p> : error ? <p role="alert">{error}</p> : note && <>
      <p className={styles.body}>{note.body}</p>
      <p className={styles.meta}>작성자 {note.authorName ?? "정보 없음"} · <time dateTime={note.recordedAt}>{new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(new Date(note.recordedAt))}</time></p>
    </>}
  </article>;
}
