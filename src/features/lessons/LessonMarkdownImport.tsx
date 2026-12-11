import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { validateLesson } from "../../entities/lesson/lesson-validation";
import type { LessonAnswerRule } from "../../entities/lesson/learning";
import { LessonQuestionsEditor } from "./LessonQuestionsEditor";
import { LessonValidationContext } from "./LessonValidation";
import { LessonMarkdownGuide } from "./LessonMarkdownGuide";
import { useState } from "react";
import { ArrowDown, ArrowUp, Trash2, Upload } from "lucide-react";
import type { Lesson } from "../../entities/models";
import { importedLesson, markdownChapter, markdownUnits, type MarkdownChapter } from "../../entities/lesson/markdown-import";
import { LessonContentBlocks } from "./LessonContentBlocks";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import styles from "./LessonMarkdownImport.module.css";
import { IconButton } from "../../shared/ui/IconButton";

type Row = MarkdownChapter & { state?: "saving" | "saved" | "failed"; error?: string; answers?: Record<number, LessonAnswerRule[]> };
const toLesson = (row: Row, collectionId: string): Lesson => { const lesson = importedLesson(row, collectionId); return { ...lesson, units: lesson.units?.map((unit, index) => ({ ...unit, answerRules: row.answers?.[index] ?? [] })) }; };
export function LessonMarkdownImport({ collectionId, onAddChapter, onClose }: { collectionId: string; onAddChapter: (input: { collectionId: string; lesson: Lesson }) => Promise<Lesson>; onClose: () => void }) {
  const feedback = useCommandFeedback();
  const [rows, setRows] = useState<Row[]>([]); const [selected, setSelected] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const current = rows.find(r => r.id === selected) ?? rows[0];
  useUnsavedChanges(busy || rows.some(r => r.state !== "saved"));
  const update = (id: string, patch: Partial<Row>) => setRows(values => values.map(row => row.id === id ? { ...row, ...patch } : row));
  const addFiles = async (files: FileList | null) => {
    if (!files) return; setError("");
    if (rows.length + files.length > 30) { setError("한 번에 최대 30개 파일을 가져올 수 있습니다."); return; }
    if ([...files].some(file => !/\.(md|markdown)$/i.test(file.name) || file.size > 1024 * 1024)) { setError("파일당 1MB 이하의 .md 또는 .markdown 파일을 선택해 주세요."); return; }
    try { const next = await Promise.all([...files].map(async file => markdownChapter(file.name, await file.text()))); setRows(old => [...old, ...next]); setSelected(next[0]?.id ?? ""); }
    catch { setError("파일을 읽지 못했습니다. 다시 선택해 주세요."); }
  };
  const move = (index: number, by: number) => setRows(old => { const next = [...old]; [next[index], next[index + by]] = [next[index + by], next[index]]; return next; });
  const save = async () => {
    if (rows.some(row => row.state !== "saved" && validateLesson(toLesson(row, collectionId)).length)) return;
    setBusy(true); setError("");
    for (const row of rows.filter(r => r.state !== "saved")) {
      update(row.id, { state: "saving", error: undefined });
      try { await onAddChapter({ collectionId, lesson: toLesson(row, collectionId) }); update(row.id, { state: "saved" }); }
      catch (cause) { feedback?.handled(cause); update(row.id, { state: "failed", error: cause instanceof Error ? cause.message : "저장하지 못했습니다." }); setError("일부 챕터를 등록하지 못했습니다. 입력 순서를 유지하기 위해 멈췄습니다. 저장되지 않은 항목부터 다시 시도하세요."); break; }
    }
    setBusy(false);
  };
  const rowIssues = new Map(rows.map(row => [row.id, row.state === "saved" ? [] : validateLesson(toLesson(row, collectionId))]));
  const invalid = [...rowIssues.values()].some(issues => issues.length > 0);
  const remaining = rows.filter(r => r.state !== "saved");
  return <section className={styles.workspace} aria-label="Markdown 일괄 등록">
    <header><div><h2>Markdown 가져오기</h2><p>여러 파일을 한 번에 가져오고, 미리보기를 확인한 뒤 초안 챕터로 등록합니다.</p></div><button className="ghost-button" disabled={busy} onClick={() => { onClose(); }} type="button">교안으로 돌아가기</button></header>
    <LessonMarkdownGuide />
    <label className={styles.upload}><Upload size={18} /><span>Markdown 파일 선택 · 여러 파일 가능</span><input className="sr-only" aria-label="Markdown 파일 선택" accept=".md,.markdown" multiple type="file" disabled={busy} onChange={e => { void addFiles(e.target.files); e.target.value = ""; }} /></label>
    {error && <p role="alert">{error}</p>}
    {invalid && <p role="status">등록 전에 아래 파일의 내용을 확인해 주세요. 본문은 원본 파일을 고친 뒤 다시 선택하고, 정답은 나중에 설정해도 됩니다.</p>}
    {rows.length > 0 && <div className={styles.columns}><div className={styles.files}>
      {rows.map((row,index) => <section key={row.id} data-selected={row.id === current?.id}><button className={styles.select} type="button" onClick={() => setSelected(row.id)}><strong>{row.title}</strong><small>{row.fileName} · {markdownUnits(row).length}페이지 · {row.state === "saved" ? "등록 완료" : row.state === "saving" ? "등록 중" : row.state === "failed" ? "등록 실패" : "검토 중"}</small></button><div className={styles.rowActions}><IconButton label={`${row.fileName} 위로`} disabled={busy || index === 0 || row.state === "saved" || rows[index - 1]?.state === "saved"} onClick={() => move(index,-1)}><ArrowUp aria-hidden="true" size={16} /></IconButton><IconButton label={`${row.fileName} 아래로`} disabled={busy || index === rows.length-1 || row.state === "saved"} onClick={() => move(index,1)}><ArrowDown aria-hidden="true" size={16} /></IconButton><IconButton label={`${row.fileName} 제외`} disabled={busy || row.state === "saved"} onClick={() => setRows(old => old.filter(r => r.id !== row.id))}><Trash2 aria-hidden="true" size={16} /></IconButton></div>{row.error && <p role="alert">{row.error}</p>}{(rowIssues.get(row.id) ?? []).length > 0 && <ul className={styles.validation}>{rowIssues.get(row.id)!.map(issue => <li key={issue.key}>{issue.unitIndex === undefined ? "챕터 설정" : `페이지 ${issue.unitIndex + 1}`} · {issue.message}</li>)}</ul>}</section>)}
    </div>{current && <div className={styles.preview}><fieldset disabled={busy || current.state === "saved" || current.state === "failed"}><label>챕터명<input aria-label="가져올 챕터명" maxLength={150} value={current.title} onChange={e => update(current.id,{title:e.target.value})} /></label><label className={styles.split}><input type="checkbox" checked={current.split} onChange={e => update(current.id,{split:e.target.checked, answers:{}})} />## 제목마다 페이지 나누기</label></fieldset>{current.warnings.map(w => <p className={styles.warning} key={w}>{w}</p>)}{markdownUnits(current).map((unit,index) => <section className={styles.page} key={index}><h3>{index+1}. {unit.title}</h3><LessonContentBlocks blocks={unit.blocks} />{unit.blocks.some(block => block.type === "question" && block.kind !== "essay") && <fieldset disabled={busy || current.state === "saved" || current.state === "failed"}><LessonValidationContext.Provider value={{ issues: rowIssues.get(current.id) ?? [], unitIndex: index }}><LessonQuestionsEditor blocks={unit.blocks} rules={current.answers?.[index] ?? []} onChange={rules => update(current.id, { answers: { ...current.answers, [index]: rules } })} /></LessonValidationContext.Provider></fieldset>}</section>)}</div>}</div>}
    {rows.length > 0 && <footer><span aria-live="polite">{rows.filter(r => r.state === "saved").length}/{rows.length}개 챕터 등록</span><button className="primary-button" disabled={busy || !remaining.length || invalid} onClick={() => void save()} type="button">{busy ? "등록 중…" : rows.some(row => row.state === "failed") ? "미등록 항목 다시 시도" : `${remaining.length}개 챕터 등록`}</button></footer>}
  </section>;
}
