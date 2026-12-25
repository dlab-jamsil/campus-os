import { useEffect, useMemo, useRef, useState } from "react";
import { mergeReportSuggestions, reportRequestError, serializeReportBlocks, validateReportBlocks } from "../../../entities/portal-report/block-content";
import type { EditorBlock, ReportFieldError, ReportPeriod } from "../../../entities/portal-report/block-models";
import type { BlockReport, PortalReport, PortalReportAccess, ReportScope } from "../../../entities/portal-report/models";
import { useUnsavedChanges } from "../../../shared/ui/useUnsavedChanges";

const snapshot = (blocks: EditorBlock[]) => JSON.stringify(serializeReportBlocks(blocks));

type Options = { scope: ReportScope; access: PortalReportAccess; initial: BlockReport; defaultPeriod: ReportPeriod; onPending: (pending: boolean) => void; onSchemaChanged: () => void };

/** Local draft, server round trips and error placement for one template-based report. */
export function useReportBlockDraft({ scope, access, initial, defaultPeriod, onPending, onSchemaChanged }: Options) {
  const [report, setReportState] = useState<BlockReport>(initial);
  const [blocks, setBlocks] = useState<EditorBlock[]>(initial.document.blocks);
  const [period, setPeriod] = useState<ReportPeriod>(initial.document.period ?? defaultPeriod);
  const [requestBusy, setBusy] = useState(false), [reviewBusy, setReviewBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ReportFieldError[]>([]);
  const [conflict, setConflict] = useState<{ mine: EditorBlock[]; period: ReportPeriod | null } | null>(null);
  const dirty = useMemo(() => snapshot(blocks) !== snapshot(report.document.blocks), [blocks, report]);
  useUnsavedChanges(dirty);
  // A review command (and its 409 reload) locks the inputs too, so a late answer never lands on text typed meanwhile.
  const busy = requestBusy || reviewBusy;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => { onPending(busy); return () => onPending(false); }, [busy, onPending]);

  const accept = (value: PortalReport) => {
    if (value.contentSchema !== 2) { onSchemaChanged(); return null; }
    setReportState(value);
    return value;
  };
  // Inputs are disabled while a request runs, so focus moves only after they are enabled again.
  const [focusRequest, setFocusRequest] = useState(0);
  const focusFirstError = () => setFocusRequest(value => value + 1);
  useEffect(() => {
    if (!focusRequest || busy) return;
    // A selector list returns the earliest node in document order, which would be the section, so ask twice.
    const target = document.querySelector<HTMLElement>("[data-report-error] [aria-invalid='true']") ?? document.querySelector<HTMLElement>("[data-report-error]");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "center" });
  }, [focusRequest, busy]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(""); setNotice(""); setFieldErrors([]);
    try { await action(); } catch (cause) {
      const failure = reportRequestError(cause);
      if (failure.status === 409 && failure.code !== "PORTAL_REPORT_REVIEW_REQUIRED" && failure.code !== "PORTAL_REPORT_INVALID_STATUS" && failure.code !== "PORTAL_REPORT_SCHEMA_MISMATCH") {
        try {
          const latest = await access.load(scope);
          const before = report.document.period;
          if (latest && accept(latest)) { setConflict({ mine: blocks, period: before }); setError("다른 곳에서 먼저 저장한 최신 리포트를 불러왔어요. 입력한 내용은 그대로 있어요. 아래에서 사용할 내용을 골라 주세요."); }
          else setError("최신 리포트를 읽지 못했어요. 화면을 새로 고쳐 주세요.");
        } catch { setError("최신 리포트를 읽지 못했어요. 입력을 따로 보관한 뒤 화면을 새로 고쳐 주세요."); }
        return;
      }
      if (failure.code === "PORTAL_REPORT_SCHEMA_MISMATCH") { onSchemaChanged(); return; }
      setError(failure.message);
      if (failure.field) { setFieldErrors([failure.field]); focusFirstError(); }
    } finally { setBusy(false); }
  };

  const levelsOf = (goalKey: string) => report.document.goals.find(goal => goal.goalKey === goalKey)?.levels ?? 5;
  const save = () => {
    const local = validateReportBlocks(blocks, report.document.templateSchema.sections, levelsOf);
    if (local.length) { setFieldErrors(local); setError("표시한 섹션을 고친 뒤 다시 저장해 주세요."); setNotice(""); focusFirstError(); return; }
    void run(async () => {
      const saved = accept(await access.saveBlocks(scope, blocks, report.version));
      if (saved) { setBlocks(saved.document.blocks); setNotice("리포트를 저장했어요. 아직 수정본을 공개하지 않았어요."); }
    });
  };
  const publish = () => void run(async () => {
    if (accept(await access.act(scope, "publish", report.version))) setNotice("학부모 포털에 공개했어요. 문자는 보내지 않았어요.");
  });
  const refresh = () => {
    if (!period.from || !period.through || period.from > period.through) { setFieldErrors([{ blockIndex: null, field: "period", message: "시작일과 종료일을 차례대로 정해 주세요.", scope: "period" }]); setError(""); focusFirstError(); return; }
    void run(async () => {
      const fresh = accept(await access.refreshMetrics(scope, period, report.version));
      if (!fresh) return;
      setBlocks(local => dirty ? mergeReportSuggestions(local, fresh.document) : fresh.document.blocks);
      setPeriod(fresh.document.period ?? period);
      setNotice(dirty ? "자동 제안값을 다시 계산했어요. 입력한 값과 문구는 그대로 있어요. 저장해야 반영돼요." : "자동 제안값을 다시 계산했어요. 입력한 값과 문구는 그대로예요.");
    });
  };
  const resolveConflict = (useLatest: boolean) => {
    if (useLatest) setBlocks(report.document.blocks);
    else setBlocks(local => mergeReportSuggestions(local, report.document));
    // The period is applied on the server, so the date inputs follow the latest saved report either way.
    setPeriod(report.document.period ?? defaultPeriod);
    setConflict(null); setError("");
  };
  /** Applies a review command result from outside this hook; the inputs follow the latest report when nothing is unsaved. */
  const adopt = (latest: PortalReport | null, tone: "notice" | "error", message: string) => {
    const next = latest ? accept(latest) : null;
    // Read dirty at answer time; the closure was created when the review button was pressed.
    if (next && !dirtyRef.current) { setBlocks(next.document.blocks); setPeriod(next.document.period ?? defaultPeriod); }
    setFieldErrors([]);
    setNotice(tone === "notice" ? message : ""); setError(tone === "error" ? message : "");
  };
  const update = (index: number, next: EditorBlock) => {
    setBlocks(list => list.map((block, i) => i === index ? next : block));
    setFieldErrors(list => list.filter(item => item.blockIndex !== index));
  };

  return { report, blocks, period, setPeriod, busy, error, notice, fieldErrors, conflict, dirty, save, publish, refresh, resolveConflict, update, adopt, lockForReview: setReviewBusy };
}
