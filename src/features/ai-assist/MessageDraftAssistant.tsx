import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type Ref } from "react";
import { PenLine, X } from "lucide-react";
import { aiAssistFailure } from "../../entities/ai-assist/api/ai-assist-repository";
import {
  messagePurposeHints, type AiAssistAccess, type AiAssistFailure, type MessageDraftLength, type MessageDraftMode,
  type MessageDraftResult, type MessageDraftTone, type MessagePurposeHint,
} from "../../entities/ai-assist/models";
import { IconButton } from "../../shared/ui/IconButton";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import { AiAssistNotice } from "./AiAssistNotice";
import { assistAvailability, blocksRetry, failureMessage, modeLabels, modePurpose, purposeHintLabels } from "./message-assist-copy";
import { MessageDraftResults } from "./MessageDraftResults";
import styles from "./MessageDraftAssistant.module.css";

type FreeMode = Exclude<MessageDraftMode, "ALIMTALK_FALLBACK">;
type Inserted = { text: string; previous: string };
const KEY_POINTS_MAX = 500;
// 받침에 맞는 목적격 조사(본문을, 대체 문자를).
const objectOf = (word: string) => { const code = word.charCodeAt(word.length - 1) - 0xac00; return `${word}${code >= 0 && code <= 11171 && code % 28 !== 0 ? "을" : "를"}`; };
// 자유 문자 다듬기는 자동 변수만 받는다(그 밖의 `{{name}}`은 서버가 400으로 거절한다).
const unsupportedVariable = (text: string) => [...text.matchAll(/\{\{([^{}]*)\}\}/g)].some(([, name]) => !["student", "guardian", "학생이름", "보호자이름"].includes(name));

/**
 * 문자 본문(또는 알림톡 대체 문자) 아래의 작성 도우미. 결과는 고칠 수 있는 초안으로만 보여 주고, `본문에 넣기`를 눌렀을 때만
 * `onInsert`로 편집기를 바꾼다. 저장·발송은 하지 않는다. 입력과 초안은 화면 로그·오류 리포트에 남기지 않는다.
 */
export function MessageDraftAssistant({ assist, text, onInsert, templateId = null, target = "본문", disabled = false, children }: {
  assist: AiAssistAccess | null | undefined;
  /** 지금 편집기 내용. 다듬기·줄이기의 입력이고, 되돌리기를 보여 줄지 판단한다. */
  text: string;
  onInsert: (text: string) => void;
  /** 알림톡 대체 문자 모드. 템플릿 ID가 있으면 이 템플릿과 같은 내용의 문자를 만든다. */
  templateId?: string | null;
  target?: string;
  disabled?: boolean;
  /** 도우미 버튼과 같은 줄 왼쪽에 놓을 글자 수 표시. 도우미를 숨겨도 그대로 보인다. */
  children?: ReactNode;
}) {
  const id = useId();
  const fallback = templateId !== null;
  const status = assist?.status.data ?? null;
  const freeModes = (["DRAFT", "REWRITE", "SHORTEN"] as const).filter(mode => status?.purposes.includes(modePurpose[mode]));
  const availability = assistAvailability(status, fallback ? ["ALIMTALK_FALLBACK"] : freeModes.map(mode => modePurpose[mode]));
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<"first" | "review" | null>(null);
  const [mode, setMode] = useState<FreeMode>("DRAFT");
  const [purposeHint, setPurposeHint] = useState<MessagePurposeHint>("GENERAL");
  const [keyPoints, setKeyPoints] = useState("");
  const [length, setLength] = useState<MessageDraftLength>("LMS");
  const [tone, setTone] = useState<MessageDraftTone>("POLITE");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<AiAssistFailure | null>(null);
  const [hidden, setHidden] = useState(false);
  const [result, setResult] = useState<MessageDraftResult | null>(null);
  const [edits, setEdits] = useState<string[]>([]);
  const [inserted, setInserted] = useState<Inserted | null>(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const entryButton = useRef<HTMLButtonElement>(null);
  const failureNotice = useRef<HTMLParagraphElement>(null);
  // 패널을 닫으면 연 버튼으로, 실패로 만들기 버튼이 막히면 실패 안내로 초점을 옮긴다(초점이 body로 사라지지 않게).
  const generateButton = useRef<HTMLButtonElement>(null);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const undoneNotice = useRef<HTMLParagraphElement>(null);
  // 초점이 있던 요소가 사라지거나 막히는 모든 경로(닫기·실패·버리기·되돌리기·안내 확인)에서 다음 초점을 정한다.
  const [focusTarget, setFocusTarget] = useState<"entry" | "failure" | "generate" | "panel" | "undone" | null>(null);
  const [undone, setUndone] = useState<string | null>(null);
  const insertedNotice = useRef<HTMLParagraphElement>(null);
  const resultRef = useRef<MessageDraftResult | null>(null);
  resultRef.current = result;
  const recordOutcome = assist?.recordOutcome;
  const activeMode: MessageDraftMode = fallback ? "ALIMTALK_FALLBACK" : freeModes.includes(mode) ? mode : freeModes[0] ?? "DRAFT";

  // 넣지 않은 초안은 버린 것으로 한 번 기록한다(사용량의 삽입률).
  const discard = useCallback(() => {
    const current = resultRef.current;
    if (current) void recordOutcome?.(current.requestId, "DISCARDED");
    resultRef.current = null;
    setResult(null); setEdits([]);
  }, [recordOutcome]);
  useEffect(() => () => { controller.current?.abort(); discard(); }, [discard]);
  useEffect(() => {
    if (!waitUntil) return;
    const timer = window.setTimeout(() => setWaitUntil(0), Math.max(0, waitUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [waitUntil]);
  useEffect(() => { if (inserted) insertedNotice.current?.focus(); }, [inserted]);
  useEffect(() => {
    if (!focusTarget) return;
    const targets = { entry: entryButton, failure: failureNotice, generate: generateButton, panel: panelHeading, undone: undoneNotice };
    const element = targets[focusTarget].current;
    // 만들기 버튼이 막혀 있으면 패널 제목으로 옮긴다.
    (element instanceof HTMLButtonElement && element.disabled ? panelHeading.current : element)?.focus();
    setFocusTarget(null);
  }, [focusTarget]);
  // 템플릿을 바꾸면 이전 템플릿의 초안은 쓰지 않는다.
  // 진행 중인 요청도 취소해 늦게 온 이전 템플릿 응답이 새 템플릿에 들어가지 않게 한다(화면도 템플릿마다 새로 그린다).
  useEffect(() => {
    controller.current?.abort(); controller.current = null;
    discard(); setFailure(null); setInserted(null); setPending(false);
  }, [discard, templateId]);

  if (!assist || hidden || availability.state === "hidden") return <div className={styles.toolbar}>{children}</div>;

  const close = () => { controller.current?.abort(); discard(); setFailure(null); setOpen(false); setFocusTarget("entry"); };
  const start = () => {
    if (open) return close();
    // 막힌 입구는 disabled 대신 aria-disabled라 초점을 잃지 않는다. 누르면 아무 일도 하지 않는다.
    if (availability.state === "blocked") return;
    if (status && !status.noticeAcknowledged) return setNotice("first");
    setOpen(true);
  };
  const generate = async () => {
    if (pending) return;
    discard(); setInserted(null); setUndone(null); setFailure(null); setPending(true);
    const request = new AbortController();
    controller.current = request;
    try {
      const next = await assist.draftMessage({ mode: activeMode, purposeHint, keyPoints, existingText: text, length, tone, templateId }, request.signal);
      if (request.signal.aborted) return;
      assist.setRemainingToday(next.remainingToday);
      resultRef.current = next;
      setResult(next); setEdits(next.drafts.map(draft => draft.content));
    } catch (cause) {
      if (request.signal.aborted) return;
      const next = aiAssistFailure(cause);
      if (next.kind === "forbidden") { setHidden(true); return; }
      if (next.kind === "notice-required") { assist.status.retry(); setOpen(false); setNotice("first"); return; }
      if ((next.kind === "rate-limited" || next.kind === "daily-limit") && next.retryAfterSeconds) setWaitUntil(Date.now() + next.retryAfterSeconds * 1000);
      if (next.kind === "daily-limit") assist.setRemainingToday(0);
      setFailure(next);
      if (blocksRetry(next) || ((next.kind === "rate-limited" || next.kind === "daily-limit") && next.retryAfterSeconds)) setFocusTarget("failure");
    } finally {
      if (controller.current === request) { controller.current = null; setPending(false); }
    }
  };
  const insert = (index: number) => {
    const current = resultRef.current;
    const next = edits[index];
    if (!current || next === undefined) return;
    void assist.recordOutcome(current.requestId, "INSERTED");
    resultRef.current = null;
    setResult(null); setEdits([]);
    setInserted({ text: next, previous: text }); setUndone(null);
    // 넣은 뒤 패널을 접어 바뀐 본문과 되돌리기를 한 화면에서 보게 한다.
    setOpen(false); setFailure(null);
    onInsert(next);
  };
  const undo = () => {
    if (!inserted) return;
    onInsert(inserted.previous);
    setInserted(null); setUndone(inserted.previous); setFocusTarget("undone");
  };

  const blocked = availability.state === "blocked" ? availability.reason : failure && blocksRetry(failure) ? failureMessage(failure) : null;
  const needsText = activeMode === "REWRITE" || activeMode === "SHORTEN";
  const inputProblem = activeMode === "DRAFT" && !keyPoints.trim() ? "꼭 들어갈 내용을 입력해 주세요."
    : needsText && !text.trim() ? `${objectOf(target)} 먼저 써 주세요. 쓴 내용을 ${activeMode === "SHORTEN" ? "줄여" : "다듬어"} 드려요.`
      : needsText && unsupportedVariable(text) ? "학생 이름·보호자 이름 말고 다른 변수가 있으면 다듬을 수 없어요." : null;
  const waiting = waitUntil > Date.now();
  const canGenerate = !pending && !blocked && !inputProblem && !waiting && !disabled;
  // 한도가 막혀도 이미 받은 초안의 넣기·되돌리기는 계속 쓸 수 있게 패널을 닫지 않는다.
  const generateHint = blocked && !failure ? blocked : inputProblem;
  const insertedVisible = inserted && inserted.text === text;
  const panelId = `${id}-panel`;

  return <>
    <div className={styles.toolbar}>
      {children}
      <button ref={entryButton} aria-controls={open ? panelId : undefined} aria-describedby={availability.state === "blocked" ? `${id}-blocked` : undefined} aria-expanded={open}
        aria-disabled={availability.state === "blocked" && !open ? true : undefined} className={`ghost-button ${styles.entry}`} disabled={disabled} onClick={start} type="button">
        <PenLine aria-hidden="true" size={16} />{fallback ? "대체 문자 작성 도우미" : "작성 도우미"}
      </button>
    </div>
    {availability.state === "blocked" && !open && <p className={styles.note} id={`${id}-blocked`}>{availability.reason}</p>}
    {insertedVisible && !open && <InsertedNotice ref={insertedNotice} onUndo={undo} target={target} />}
    {undone !== null && undone === text && !inserted && !open && <p className={styles.note} ref={undoneNotice} tabIndex={-1}>되돌렸어요. 초안을 넣기 전 {target} 내용이에요.</p>}
    {open && <section className={styles.panel} id={panelId} aria-labelledby={`${id}-title`} aria-busy={pending}>
      <div className={styles.panelHeading}>
        <h4 id={`${id}-title`} ref={panelHeading} tabIndex={-1}>{fallback ? "대체 문자 작성 도우미" : "작성 도우미"}</h4>
        <span className={styles.remaining}>오늘 남은 횟수 {status?.remainingToday ?? 0}회</span>
        <IconButton label="작성 도우미 닫기" onClick={close}><X aria-hidden="true" size={18} /></IconButton>
      </div>
      {fallback
        ? <p className={styles.note}>선택한 알림톡 템플릿과 같은 내용으로 문자 길이에 맞는 대체 문자를 만들어요. 승인된 템플릿 본문은 바뀌지 않아요.</p>
        : freeModes.length > 1 && <SegmentedControl ariaLabel="작성 도우미 작업" value={activeMode as FreeMode} onChange={next => { setMode(next); setFailure(null); }}
          options={freeModes.map(value => ({ value, label: modeLabels[value] }))} />}
      <div className={styles.fields}>
        {activeMode === "DRAFT" && <>
          <label className={styles.field}><span>안내 종류</span>
            <select value={purposeHint} onChange={event => setPurposeHint(event.target.value as MessagePurposeHint)}>
              {messagePurposeHints.map(value => <option key={value} value={value}>{purposeHintLabels[value]}</option>)}
            </select>
          </label>
          <label className={`${styles.field} ${styles.wide}`}><span>꼭 들어갈 내용 *</span>
            <textarea aria-describedby={`${id}-points`} aria-required="true" maxLength={KEY_POINTS_MAX} rows={3} value={keyPoints} onChange={event => setKeyPoints(event.target.value)} />
            <small id={`${id}-points`}>날짜·시간·장소처럼 꼭 알려야 할 내용을 적어 주세요. 학생 이름과 연락처는 쓰지 마세요. ({keyPoints.length} / {KEY_POINTS_MAX}자)</small>
          </label>
        </>}
        {needsText && <p className={`${styles.note} ${styles.wide}`}>지금 쓴 {objectOf(target)} {activeMode === "SHORTEN" ? "짧게 줄인" : "읽기 쉽게 다듬은"} 초안을 만들어요. 본문은 넣기 전까지 그대로 있어요.</p>}
        <label className={styles.field}><span>길이</span>
          <select value={length} onChange={event => setLength(event.target.value as MessageDraftLength)}>
            <option value="LMS">장문(LMS)</option><option value="SMS">단문(SMS, 90byte)</option>
          </select>
        </label>
        <label className={styles.field}><span>말투</span>
          <select value={tone} onChange={event => setTone(event.target.value as MessageDraftTone)}>
            <option value="POLITE">정중하게</option><option value="FRIENDLY">친근하게</option>
          </select>
        </label>
      </div>
      <div className={styles.actions}>
        <button ref={generateButton} aria-describedby={generateHint && !pending ? `${id}-problem` : undefined} aria-disabled={pending || undefined} className="primary-button" disabled={!canGenerate && !pending} onClick={() => void generate()} type="button">
          {pending ? "초안 만드는 중…" : result || failure ? "초안 다시 만들기" : "초안 만들기"}
        </button>
        <button className={styles.linkButton} onClick={() => setNotice("review")} type="button">보내는 내용 안내</button>
        {generateHint && !pending && <p className={styles.hint} id={`${id}-problem`}>{generateHint}</p>}
      </div>
      <p className={styles.note}>초안은 {target}에 넣기 전까지 저장되거나 발송되지 않아요.</p>
      <div role="status" className={styles.live}>{pending ? "초안을 만들고 있어요." : result ? `초안 ${result.drafts.length}개를 만들었어요.` : ""}</div>
      {failure && <p ref={failureNotice} tabIndex={-1} className={styles.error} role="alert">{failureMessage(failure)}</p>}
      {result && <MessageDraftResults drafts={result.drafts} edits={edits} inputRedacted={result.inputRedacted} target={target}
        onDiscard={() => { discard(); setFocusTarget("generate"); }} onEdit={(index, value) => setEdits(current => current.map((item, at) => at === index ? value : item))} onInsert={insert} />}
    </section>}
    {notice && <AiAssistNotice onClose={() => { setNotice(null); setFocusTarget(open ? "generate" : "entry"); }} onAcknowledge={notice === "first" ? async () => {
      await assist.acknowledge();
      setNotice(null); setOpen(true); setFocusTarget("panel");
    } : undefined} />}
  </>;
}

function InsertedNotice({ ref, onUndo, target }: { ref: Ref<HTMLParagraphElement>; onUndo: () => void; target: string }) {
  return <div className={styles.inserted}>
    <p ref={ref} tabIndex={-1}>{target}에 초안을 넣었어요. 보내기 전에 내용을 확인해 주세요.</p>
    <button className="ghost-button" onClick={onUndo} type="button">되돌리기</button>
  </div>;
}
