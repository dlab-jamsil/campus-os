import { lessonPreviewDocument } from "./lesson-preview";
import { CodeSessionOptions, CodeSessionWorkspace } from "./CodeSessionPanel";
import { useCodeSession } from "./useCodeSession";
import { CheckCircle2, Play, RefreshCw, RotateCcw, TerminalSquare } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LessonCodeLanguage, LessonCodeRunInput, LessonCodeRunResult, LessonCodeRuntimeQuery, LessonCodeSubmissionInput, LessonCodeSubmissionResult, LessonTutoringAccess } from "../../entities/models";
import { LessonCodeEditor } from "./LessonCodeEditor";
import { LessonTutoringBar } from "./LessonTutoringBar";
import styles from "./LessonContentBlocks.module.css";

type Props = {
  autoFocus?: boolean;
  blockId: string;
  fillAvailableSpace?: boolean;
  courseId?: string;
  initialCode: string;
  language: LessonCodeLanguage;
  lessonId: string;
  onRun?: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
  onSubmit?: (input: LessonCodeSubmissionInput) => Promise<LessonCodeSubmissionResult>;
  onSubmitted?: (result: LessonCodeSubmissionResult) => void;
  runtimeQuery?: LessonCodeRuntimeQuery;
  tutoring?: LessonTutoringAccess;
  unitId?: string;
};

const labels: Record<LessonCodeLanguage, string> = { python: "Python", javascript: "JavaScript", typescript: "TypeScript", html: "HTML", css: "CSS", text: "Text" };

const isExecutionLanguage = (language: LessonCodeLanguage): language is LessonCodeRunInput["language"] => language === "python" || language === "javascript" || language === "typescript";
const runtimeFailureMessage = (failureCode?: string | null) => failureCode === "RUNTIME_NOT_CONFIGURED"
  ? "이 언어 실행기는 아직 연결되지 않았습니다."
  : "코드 실행기에 연결할 수 없습니다. 다시 확인해 주세요.";

export function ExecutableCodeBlock({ autoFocus, fillAvailableSpace = false, blockId, courseId, initialCode, language, lessonId, onRun, onSubmit, onSubmitted, runtimeQuery, tutoring, unitId }: Props) {
  const session = useCodeSession();
  const [guiOverride, setGuiOverride] = useState<boolean | null>(null);
  const [screenSize, setScreenSize] = useState("1024,768");
  const busy = useRef(false);
  const sharedReset = useRef<((value: string) => void) | null>(null);
  const revision = useRef(0);
  const [codeReady, setCodeReady] = useState(!(language === "python" && tutoring?.actor.role === "student"));
  const [code, setCode] = useState(initialCode);
  const gui = guiOverride ?? /\b(?:turtle|tkinter)\b/.test(code);
  const [previewCode, setPreviewCode] = useState(initialCode);
  const [input, setInput] = useState("");
  const [result, setResult] = useState<LessonCodeRunResult | null>(null);
  const [error, setError] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submission, setSubmission] = useState<LessonCodeSubmissionResult | null>(null);
  const [submissionId, setSubmissionId] = useState("");
  const run = async () => {
    if (!codeReady || busy.current || !onRun || !unitId || !isExecutionLanguage(language)) return;
    busy.current = true; const currentRevision = revision.current;
    setIsRunning(true); setError(""); setResult(null);
    try { const request = { lessonId, unitId, blockId, language, code, input }; const next = interactive ? await session.start({ ...request, gui, screen: screenSize.split(",").map(Number) as [number, number] }) : await onRun(request); if (revision.current === currentRevision) setResult(next); }
    catch (cause) { if (revision.current !== currentRevision) return; setResult(null); setError(cause instanceof Error ? cause.message : "코드를 실행하지 못했습니다."); }
    finally { busy.current = false; setIsRunning(false); }
  };
  const reset = () => { sharedReset.current?.(initialCode); revision.current += 1; setCode(initialCode); setPreviewCode(initialCode); setResult(null); setError(""); setSubmission(null); setSubmissionId(""); };
  const submit = async () => {
    if (!codeReady || busy.current || !code.trim() || !onSubmit || !unitId || language !== "python") return;
    busy.current = true; const currentRevision = revision.current;
    const requestId = submissionId || crypto.randomUUID();
    setSubmissionId(requestId); setIsSubmitting(true); setError("");
    try {
      const next = await onSubmit({ lessonId, unitId, submissionId: requestId, blockId, language: "python", code });
      if (revision.current === currentRevision) { setSubmission(next); setSubmissionId(""); }
      onSubmitted?.(next);
    } catch (cause) {
      if (revision.current === currentRevision) setError(cause instanceof Error ? cause.message : "답안을 제출하지 못했습니다.");
    } finally {
      busy.current = false; setIsSubmitting(false);
    }
  };

  const runtime = runtimeQuery?.data.find((candidate) => candidate.language === language);
  const executable = isExecutionLanguage(language) && Boolean(onRun && unitId && runtime?.mode === "execution" && runtime.available && !runtimeQuery?.error);
  const interactive = language === "python" && runtime?.interactive === true && session.available;
  const previewable = (language === "html" || language === "css") && runtime?.mode === "preview" && runtime.available;
  const [previewVersion, setPreviewVersion] = useState(0);
  const [autoPreview, setAutoPreview] = useState(true);
  useEffect(() => {
    if (!previewable || !autoPreview || code === previewCode) return;
    const timer = window.setTimeout(() => setPreviewCode(code), 300);
    return () => window.clearTimeout(timer);
  }, [autoPreview, code, previewable, previewCode]);
  const refreshPreview = () => {
    setPreviewCode(code);
    setPreviewVersion(version => version + 1);
  };
  const previewDocument = useMemo(() => previewable
    ? lessonPreviewDocument(language, previewCode)
    : undefined, [language, previewCode, previewable]);
  const runtimeMessage = runtimeQuery?.isLoading ? "코드 실행 환경을 확인하고 있습니다."
    : runtimeQuery?.error ? "코드 실행 환경을 확인하지 못했습니다."
      : runtime && !runtime.available ? runtimeFailureMessage(runtime.failureCode)
        : previewable ? "스크립트와 외부 통신이 차단된 미리보기입니다."
          : !runtime && language !== "text" ? "이 언어의 실행 환경 정보가 없습니다." : "실행 결과가 여기에 표시됩니다.";
  const loadWorkspace = (value: string) => {
    revision.current += 1;
    setCode(value); setResult(null); setSubmission(null); setSubmissionId(""); setError("");
    if (tutoring?.actor.role === "teacher") { session.clear(); setInput(""); }
  };
  const editor = <LessonTutoringBar access={language === "python" ? tutoring : undefined} blockId={blockId} code={code} initialCode={initialCode} onCodeLoaded={loadWorkspace} onReadyChange={setCodeReady} onResetBinding={(reset) => { sharedReset.current = reset; }} courseId={courseId} lessonId={lessonId} unitId={unitId}>
      {(collaboration, readOnly, preview) => <LessonCodeEditor autoFocus={autoFocus} fillAvailableSpace={fillAvailableSpace || interactive} readOnly={readOnly || isRunning} key={collaboration?.id ?? (readOnly ? "preview" : "individual")} extensions={collaboration ? [collaboration.extension] : []} language={language} onChange={(value) => { revision.current += 1; setCode(value); setResult(null); setSubmission(null); setSubmissionId(""); }} value={collaboration?.value ?? preview ?? code} />}
    </LessonTutoringBar>;
  const actions = <div className={styles.runnerActions}>
      {previewable && <label className={styles.autoPreview}>
        <input type="checkbox" checked={autoPreview} onChange={event => setAutoPreview(event.target.checked)} />
        자동 미리보기
      </label>}
      {interactive && <CodeSessionOptions gui={gui} onGui={setGuiOverride} screen={screenSize} onScreen={setScreenSize} disabled={isRunning || isSubmitting} />}
      <button className="ghost-button" disabled={!codeReady || isRunning || isSubmitting || code === initialCode} onClick={reset} type="button"><RotateCcw size={15} /> 초기화</button>
      {previewable ? <button className={styles.runButton} disabled={isSubmitting} aria-label="미리보기 새로고침" onClick={refreshPreview} type="button"><RefreshCw aria-hidden="true" size={15} /> 새로고침</button>
        : <button className={styles.runButton} disabled={!codeReady || !executable || isRunning || isSubmitting || !code.trim()} onClick={() => void run()} title={executable ? undefined : runtimeMessage} type="button"><Play aria-hidden="true" size={15} /> {isRunning ? "실행 중…" : "실행"}</button>}
      {interactive && isRunning && <button type="button" onClick={session.stop}>중지</button>}
      {onSubmit && <button className="primary-button" disabled={!codeReady || !executable || !code.trim() || isRunning || isSubmitting} onClick={() => void submit()} type="button"><CheckCircle2 aria-hidden="true" size={15} /> {isSubmitting ? "채점 중…" : "채점하기"}</button>}
      {runtimeQuery?.error && <button className="ghost-button" onClick={runtimeQuery.retry} type="button">실행기 다시 확인</button>}
    </div>;
  const feedback = <>
    {onSubmit && !interactive && <p className={styles.gradingHint}>채점하기를 누르면 선생님이 설정한 테스트로 정답을 확인합니다.</p>}
    {submission && <section aria-label="제출 결과" aria-live="polite" className={styles.submission} data-correct={submission.correct}><strong>{submission.correct ? "정답" : submission.executionSuccess ? "다시 풀기" : "실행 오류"}</strong><span>{submission.message}</span></section>}</>;
  if (interactive) return <section data-code-session="true" aria-label="Python 코드 실행기" className={styles.runner} data-tutoring={Boolean(tutoring)}>
    <CodeSessionWorkspace editor={editor} actions={actions} feedback={feedback} session={session} gui={gui} running={isRunning} output={isRunning ? session.output : result?.output ?? session.output} status={error || (isRunning ? session.status : result?.message) || runtimeMessage} error={Boolean(error) || Boolean(result && session.failed)} />
  </section>;
  return <section aria-label={`${labels[language]} 코드 ${executable ? "실행기" : "편집기"}`} className={`${styles.runner} ${fillAvailableSpace ? styles.workspaceRunner : ""}`} data-tutoring={Boolean(language === "python" && tutoring)}>
    {actions}
    {editor}
    <div className={styles.runnerOutput} role="region" aria-label="실행 입력과 결과" tabIndex={0}>
    {executable && <details className={styles.standardInput}><summary data-disclosure>표준 입력이 필요해요</summary><textarea aria-label={`${labels[language]} 표준 입력`} onChange={(event) => setInput(event.target.value)} placeholder="프로그램에 전달할 값을 줄마다 입력하세요." value={input} /></details>}
    {feedback}
    {previewable && <iframe key={previewVersion} referrerPolicy="no-referrer" className={styles.codePreview} sandbox="" srcDoc={previewDocument} title={`${labels[language]} 미리보기`} />}
    <section aria-label="터미널" aria-live="polite" className={styles.terminal} hidden={executable && !result && !error && !isRunning} data-ok={Boolean(result?.ok)}>
      <div><TerminalSquare aria-hidden="true" size={15} /><strong>{previewable ? "미리보기 상태" : "터미널"}</strong><span>{error || (result ? result.ok ? "실행을 마쳤습니다." : "코드 실행에 실패했습니다." : runtimeMessage)}</span></div>
      {!previewable && <pre>{error ? error : (result ? result.output || "(출력 없음)" : (executable ? "> 실행 버튼을 눌러 코드를 확인하세요." : `> ${runtimeMessage}`))}</pre>}
      {result && Object.keys(result.state).length > 0 && <dl>{Object.entries(result.state).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
    </section>
    </div>
  </section>;
}
