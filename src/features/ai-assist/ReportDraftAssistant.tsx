import { useCallback, useEffect, useId, useRef, useState } from "react";
import { PenLine, X } from "lucide-react";
import { aiAssistFailure } from "../../entities/ai-assist/api/ai-assist-repository";
import { reportDraftSources, type AiAssistAccess, type AiAssistFailure, type ReportDraftBlock, type ReportDraftResult as DraftResult, type ReportDraftSource } from "../../entities/ai-assist/models";
import type { EditorBlock, ReportAssistSlot } from "../../entities/portal-report/block-models";
import { IconButton } from "../../shared/ui/IconButton";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { AiAssistNotice } from "./AiAssistNotice";
import { assistAvailability } from "./message-assist-copy";
import {
  applyDraft, applyProblem, blocksReportRetry, defaultSources, isDraftable, omittedMessage, reportFailureMessage, sourceHints, sourceLabels, writtenSummary, type ApplyMode,
} from "./report-assist-copy";
import { ReportDraftResult } from "./ReportDraftResult";
import styles from "./ReportDraftAssistant.module.css";

const NOTE_MAX = 1500;
type Received = { requestId: number; draft: ReportDraftBlock; sourcesUsed: DraftResult["sourcesUsed"]; inputRedacted: boolean };
type Applied = { previous: EditorBlock; next: EditorBlock; numberWarning: boolean; improvement: boolean };
type Focus = "entry" | "panel" | "failure" | "applied" | "undone" | "generate";
// 받침에 맞는 목적격 조사(출결을, 학생 메모를).
const withObject = (word: string) => { const code = word.charCodeAt(word.length - 1) - 0xac00; return `${word}${code >= 0 && code <= 11171 && code % 28 !== 0 ? "을" : "를"}`; };
const sameValue = (a: EditorBlock, b: EditorBlock) => JSON.stringify(a.value) === JSON.stringify(b.value);

/**
 * 리포트 서술형 블록 하나의 초안 도우미(`POST /v1/ai-assist/report-drafts`). 자료를 골라 이 블록의 초안만 받고,
 * `바꾸기`·`아래에 덧붙이기`를 눌렀을 때만 작성기 값을 바꾼다. 저장·공개는 작성기의 기존 버튼으로만 한다.
 * 입력과 초안은 화면 로그·오류 리포트에 남기지 않는다.
 */
export function ReportDraftAssistant({ assist, slot }: { assist: AiAssistAccess | null | undefined; slot: ReportAssistSlot }) {
  const { block, section, label, scope, disabled, version, apply } = slot;
  const id = useId();
  const status = assist?.status.data ?? null;
  const suspended = assist?.suspended ?? null;
  const baseAvailability = assistAvailability(status, ["REPORT_DRAFT"]);
  // 한 블록에서 받은 꺼짐 응답은 작성기의 모든 블록을 같은 이유로 막는다(권한 없음은 아래에서 모두 숨긴다).
  const availability = suspended === "disabled" && baseAvailability.state !== "hidden"
    ? { state: "blocked" as const, reason: reportFailureMessage({ kind: "disabled" }) } : baseAvailability;
  const confirm = useConfirmation();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<"first" | "review" | null>(null);
  const [sources, setSources] = useState<ReportDraftSource[]>(defaultSources);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<AiAssistFailure | null>(null);
  const [omitted, setOmitted] = useState<string | null>(null);
  const [received, setReceived] = useState<Received | null>(null);
  const [edit, setEdit] = useState("");
  const [applied, setApplied] = useState<Applied | null>(null);
  const [undone, setUndone] = useState<EditorBlock | null>(null);
  const [waitUntil, setWaitUntil] = useState(0);
  // 초안을 받으면 자료 선택·메모·전송 안내를 접어 결과가 기존 입력칸 바로 위에 오게 한다.
  const [settingsShown, setSettingsShown] = useState(false);
  const [focusTarget, setFocusTarget] = useState<Focus | null>(null);
  const controller = useRef<AbortController | null>(null);
  const receivedRef = useRef<Received | null>(null);
  receivedRef.current = received;
  const refs = { entry: useRef<HTMLButtonElement>(null), panel: useRef<HTMLHeadingElement>(null), failure: useRef<HTMLParagraphElement>(null), applied: useRef<HTMLParagraphElement>(null), undone: useRef<HTMLParagraphElement>(null), generate: useRef<HTMLButtonElement>(null) };
  const recordOutcome = assist?.recordOutcome;

  // 넣지 않은 초안은 버린 것으로 한 번 기록한다(사용량의 삽입률).
  const discard = useCallback(() => {
    const current = receivedRef.current;
    if (current) void recordOutcome?.(current.requestId, "DISCARDED");
    receivedRef.current = null;
    setReceived(null); setEdit("");
  }, [recordOutcome]);
  useEffect(() => () => { controller.current?.abort(); discard(); }, [discard]);
  useEffect(() => {
    if (!waitUntil) return;
    const timer = window.setTimeout(() => setWaitUntil(0), Math.max(0, waitUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [waitUntil]);
  // 저장·공개·재계산이 성공하거나 충돌 선택을 마쳐 서버 버전이 바뀌면 넣기 전 값은 더는 기준이 아니므로 되돌리기를 거둔다.
  // 요청 중이거나 실패하면(버전 그대로) 기록을 남겨 두고 버튼만 막는다.
  const appliedVersion = useRef(version);
  // 409는 최신 버전을 받아 두고 비교를 띄우므로, 비교를 끝내(작성기가 다시 열려) 확정될 때 거둔다.
  useEffect(() => { if (!disabled && appliedVersion.current !== version) { appliedVersion.current = version; setApplied(null); setUndone(null); } }, [disabled, version]);
  useEffect(() => {
    if (!focusTarget) return;
    const element = refs[focusTarget].current;
    (element instanceof HTMLButtonElement && element.disabled ? refs.panel.current : element)?.focus();
    setFocusTarget(null);
  });

  if (!assist || suspended === "forbidden" || availability.state === "hidden" || !isDraftable(block, section)) return null;

  const close = () => { controller.current?.abort(); discard(); setFailure(null); setOmitted(null); setOpen(false); setFocusTarget("entry"); };
  const start = () => {
    if (open) return close();
    if (availability.state === "blocked" || disabled) return;
    if (status && !status.noticeAcknowledged) return setNotice("first");
    setOpen(true); setFocusTarget("panel");
  };
  const generate = async () => {
    if (pending) return;
    discard(); setApplied(null); setUndone(null); setFailure(null); setOmitted(null); setPending(true);
    const request = new AbortController();
    controller.current = request;
    try {
      const next = await assist.draftReport({ ...scope, sources, teacherNote: note, blockKeys: [block.key] }, request.signal);
      if (request.signal.aborted) return;
      assist.setRemainingToday(next.remainingToday);
      const draft = next.blocks.find(item => item.key === block.key);
      if (!draft) {
        // 요청은 성공했지만 이 블록 초안이 검증에 걸렸다. 쓸 초안이 없으므로 버린 것으로 기록한다.
        void assist.recordOutcome(next.requestId, "DISCARDED");
        setOmitted(omittedMessage(next.omitted.find(item => item.key === block.key)?.violations ?? []));
        setFocusTarget("failure");
        return;
      }
      const value = { requestId: next.requestId, draft, sourcesUsed: next.sourcesUsed, inputRedacted: next.inputRedacted };
      receivedRef.current = value;
      setReceived(value); setEdit(draft.text); setSettingsShown(false);
    } catch (cause) {
      if (request.signal.aborted) return;
      const next = aiAssistFailure(cause);
      if (next.kind === "forbidden") { assist.suspend("forbidden"); return; }
      if (next.kind === "disabled") assist.suspend("disabled");
      if (next.kind === "notice-required") { assist.status.retry(); setOpen(false); setNotice("first"); return; }
      if ((next.kind === "rate-limited" || next.kind === "daily-limit") && next.retryAfterSeconds) setWaitUntil(Date.now() + next.retryAfterSeconds * 1000);
      if (next.kind === "daily-limit") assist.setRemainingToday(0);
      setFailure(next); setFocusTarget("failure");
    } finally {
      if (controller.current === request) { controller.current = null; setPending(false); }
    }
  };
  const insert = async (mode: ApplyMode) => {
    const current = receivedRef.current;
    if (!current || disabled || applyProblem(block, section, edit, mode)) return;
    const written = writtenSummary(block);
    if (mode === "replace" && written && !await confirm({
      title: `${label} 내용을 초안으로 바꿀까요?`,
      description: `${written} 받은 초안으로 바뀌어요. 리포트를 저장하기 전에는 되돌리기로 돌아갈 수 있어요.`,
      confirmLabel: "바꾸기", destructive: false,
    })) return;
    const next = applyDraft(block, edit, mode);
    void assist.recordOutcome(current.requestId, "INSERTED");
    receivedRef.current = null;
    setReceived(null); setEdit(""); setUndone(null); setFailure(null); setOpen(false);
    setApplied({ previous: block, next, numberWarning: current.draft.warnings.includes("NUMBER_NOT_IN_SOURCE"), improvement: current.draft.kind === "IMPROVEMENT" });
    apply(next); setFocusTarget("applied");
  };
  const undo = () => {
    if (!applied || disabled) return;
    // 내용만 넣기 전으로 돌린다. 넣은 뒤 바꾼 보호자 숨김 설정은 그대로 둔다.
    const restored = { ...block, value: applied.previous.value } as EditorBlock;
    apply(restored);
    setUndone(restored); setApplied(null); setFocusTarget("undone");
  };

  const blocked = availability.state === "blocked" ? availability.reason : failure && blocksReportRetry(failure) ? reportFailureMessage(failure) : null;
  const inputProblem = !sources.length && !note.trim() ? "보낼 자료를 하나 이상 고르거나 선생님 메모를 적어 주세요." : null;
  const waiting = waitUntil > Date.now();
  const canGenerate = !pending && !blocked && !inputProblem && !waiting && !disabled;
  const appliedVisible = applied && sameValue(applied.next, block) && !open;
  const remaining = status?.remainingToday ?? 0;
  const low = remaining <= 3 || status?.budget === "NEAR_LIMIT";
  const panelId = `${id}-panel`;
  const toggleSource = (source: ReportDraftSource, checked: boolean) => setSources(current => checked ? reportDraftSources.filter(item => item === source || current.includes(item)) : current.filter(item => item !== source));
  const settingsVisible = !received || settingsShown;
  const appliedMessage = applied && [`${label}에 AI 초안을 넣었어요.`, applied.improvement ? "보완할 점은 직접 적어 주세요." : "", applied.numberWarning ? "숫자가 보낸 자료와 맞는지 확인해 주세요." : "", "보호자에게 공개하기 전에 직접 확인해 주세요."].filter(Boolean).join(" ");
  const outbound = [`이 블록의 제목과 작성 안내`, "과정 이름과 자료 기간", ...sources.map(source => sourceLabels[source]), ...(note.trim() ? ["선생님 메모"] : [])];

  return <>
    <button ref={refs.entry} aria-controls={open ? panelId : undefined} aria-describedby={availability.state === "blocked" ? `${id}-blocked` : undefined} aria-expanded={open} aria-label={`${label} 초안 받기`}
      aria-disabled={(availability.state === "blocked" || disabled) && !open ? true : undefined} className={`ghost-button ${styles.entry}`} onClick={start} type="button">
      <PenLine aria-hidden="true" size={16} />초안 받기
    </button>
    {availability.state === "blocked" && !open && <p className={`${styles.note} ${styles.row}`} id={`${id}-blocked`}>{availability.reason}</p>}
    {appliedVisible && <div className={`${styles.applied} ${styles.row}`} data-tone={applied.numberWarning || applied.improvement ? "warn" : undefined}>
      <p ref={refs.applied} tabIndex={-1}>{appliedMessage}</p>
      <button className="ghost-button" disabled={disabled} onClick={undo} type="button">되돌리기</button>
    </div>}
    {undone && sameValue(undone, block) && !applied && !open && <p className={`${styles.note} ${styles.row}`} ref={refs.undone} tabIndex={-1}>되돌렸어요. 초안을 넣기 전 내용이에요.</p>}
    {open && <section className={`${styles.panel} ${styles.row}`} id={panelId} aria-labelledby={`${id}-title`} aria-busy={pending}
      onKeyDown={event => { if (event.key === "Escape" && !notice) { event.stopPropagation(); close(); } }}>
      <div className={styles.panelHeading}>
        <div className={styles.panelTitle}>
          <h4 id={`${id}-title`} ref={refs.panel} tabIndex={-1}>{label} 초안 받기</h4>
          <span className={styles.remaining}><span data-low={low || undefined}>오늘 남은 횟수 {remaining}회</span>{status?.budget === "NEAR_LIMIT" ? " · 이번 달 한도가 얼마 남지 않았어요" : ""}</span>
        </div>
        <IconButton label={`${label} 초안 받기 닫기`} onClick={close}><X aria-hidden="true" size={18} /></IconButton>
      </div>
      {settingsVisible && <div className={styles.settings} id={`${id}-settings`}>
      <fieldset className={styles.sources}>
        <legend>보낼 자료</legend>
        {reportDraftSources.map(source => <label key={source} className={styles.choice}>
          <input type="checkbox" checked={sources.includes(source)} onChange={event => toggleSource(source, event.target.checked)} />
          <span>{sourceLabels[source]}<small>{sourceHints[source]}</small></span>
        </label>)}
      </fieldset>
      <label className={styles.field}><span>선생님 메모</span>
        <textarea aria-describedby={`${id}-note`} maxLength={NOTE_MAX} rows={3} value={note} onChange={event => setNote(event.target.value)} />
        <small id={`${id}-note`}>자료에 없는 관찰을 적어 주세요. 형제·친구 이름, 학교, 건강이나 가정 사정은 쓰지 마세요. ({note.length.toLocaleString("ko-KR")} / {NOTE_MAX.toLocaleString("ko-KR")}자)</small>
      </label>
      <section className={styles.outbound} aria-labelledby={`${id}-outbound`}>
        <h5 id={`${id}-outbound`}>외부로 보내는 내용</h5>
        <p>{withObject(outbound.join(", "))} 국외 AI 서비스로 보내요. 학생·보호자·직원 이름과 연락처는 가려서 보내고, 학생 이름은 받은 초안에 다시 넣어 드려요.</p>
        <button className={styles.linkButton} onClick={() => setNotice("review")} type="button">자세히 보기</button>
      </section>
      </div>}
      <div className={styles.actions}>
        <button ref={refs.generate} aria-describedby={(blocked && !failure) || inputProblem ? `${id}-problem` : undefined} aria-disabled={pending || undefined} className="primary-button" disabled={!canGenerate && !pending} onClick={() => void generate()} type="button">
          {pending ? "초안 만드는 중…" : received || failure || omitted ? "초안 다시 만들기" : "초안 만들기"}
        </button>
        {received && <button aria-controls={`${id}-settings`} aria-expanded={settingsShown} className="ghost-button" onClick={() => setSettingsShown(value => !value)} type="button">{settingsShown ? "자료 접기" : "자료 바꾸기"}</button>}
        {((blocked && !failure) || inputProblem) && !pending && <p className={styles.hint} id={`${id}-problem`}>{blocked && !failure ? blocked : inputProblem}</p>}
      </div>
      {!received && <p className={styles.note}>초안은 바꾸기나 덧붙이기를 누르기 전까지 리포트에 들어가지 않아요. 저장과 공개는 리포트에서 직접 해요.</p>}
      <div role="status" className={styles.live}>{pending ? "초안을 만들고 있어요." : received ? `${label} 초안을 받았어요.` : ""}</div>
      {(failure || omitted) && <p ref={refs.failure} tabIndex={-1} className={styles.error} role="alert">{failure ? reportFailureMessage(failure) : omitted}</p>}
      {received && <ReportDraftResult block={block} section={section} label={label} draft={received.draft} text={edit} sourcesUsed={received.sourcesUsed} inputRedacted={received.inputRedacted} disabled={disabled}
        onEdit={setEdit} onApply={mode => void insert(mode)} onDiscard={() => { discard(); setFocusTarget("generate"); }} />}
    </section>}
    {notice && <AiAssistNotice variant="report" onClose={() => { setNotice(null); setFocusTarget(open ? "generate" : "entry"); }} onAcknowledge={notice === "first" ? async () => {
      await assist.acknowledge();
      setNotice(null); setOpen(true); setFocusTarget("panel");
    } : undefined} />}
  </>;
}
