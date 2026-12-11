import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatErrorReport } from "../lib/error-report";
import styles from "./ErrorReportCopy.module.css";

/** "오류 정보 복사" for error notices. Falls back to selectable text when the clipboard is unavailable. */
export function ErrorReportCopy({ error }: { error: unknown }) {
  // Captured when this error is first shown, so the copied time is when it happened.
  const report = useMemo(() => formatErrorReport({ error, pathname: window.location.pathname, occurredAt: new Date(), build: typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "" }), [error]);
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const fallback = useRef<HTMLTextAreaElement>(null);
  const textId = useId();
  useEffect(() => setState("idle"), [report]);
  useEffect(() => { if (state === "manual") fallback.current?.select(); }, [state]);
  const copy = async () => {
    try {
      if (typeof navigator.clipboard?.writeText !== "function") throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(report);
      setState("copied");
    } catch { setState("manual"); }
  };
  return <div className={styles.copy}>
    <button className="ghost-button" onClick={() => void copy()} type="button">오류 정보 복사</button>
    {state !== "idle" && <p className={styles.status} role="status">{state === "copied" ? "오류 정보를 복사했어요. 관리자에게 붙여 넣어 전달해 주세요." : "자동으로 복사하지 못했어요. 아래 내용을 선택해 복사해 주세요."}</p>}
    {state === "manual" && <div className={styles.report}><label htmlFor={textId}>오류 정보</label><textarea id={textId} ref={fallback} readOnly rows={6} value={report} onFocus={event => event.currentTarget.select()} /></div>}
  </div>;
}
