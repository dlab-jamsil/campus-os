import { useCallback, useEffect, useRef, useState } from "react";
import type { TeacherHomeWorkflow, TeacherSession } from "../../entities/class-log/models";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useModalOpen } from "../../shared/ui/Modal";
import { useHasUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { markPromptShown, sessionStage, wasPromptShown, type SessionPromptKind } from "./session-reminders";

export function useSessionPrompts(sessions: TeacherSession[], workflow: TeacherHomeWorkflow, ready: boolean, onRefreshSchedule: () => void) {
  const [now, setNow] = useState(Date.now);
  const [selection, setSelection] = useState<{ session: TeacherSession; kind: SessionPromptKind } | null>(null);
  const modalOpen = useModalOpen();
  const hasDirty = useHasUnsavedChanges();
  const openedAt = useRef(0);
  const scope = workflow.scopeKey;
  const open = useCallback((session: TeacherSession, kind: SessionPromptKind) => {
    if (!scope) return;
    markPromptShown(scope, session.id, kind);
    openedAt.current = Date.now();
    setSelection({ session, kind });
  }, [scope]);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      setNow(Date.now()); workflow.query.retry(); onRefreshSchedule();
    };
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") { setNow(Date.now()); workflow.query.retry(); } }, 30_000);
    window.addEventListener("focus", refresh); document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [workflow.query.retry, onRefreshSchedule]);
  useEffect(() => {
    if (!scope || !ready || selection || modalOpen || hasDirty() || document.visibilityState !== "visible") return;
    if (Date.now() - openedAt.current < 60_000) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.matches("input, textarea, select, [contenteditable='true']")) return;
    // Existing composers without a draft guard still retain their input uninterrupted.
    if ([...document.querySelectorAll<HTMLTextAreaElement>("textarea")].some(input => input.value.trim())) return;
    const today = getKoreaDateTimeParts().date;
    const candidate = sessions.filter(session => session.date === today).map(session => ({ session, stage: sessionStage(session, now) }))
      .filter(({ session, stage }) => stage === "running" ? workflow.available.attendance && !wasPromptShown(scope, session.id, "start")
        : stage === "ended" && workflow.available.records && !workflow.query.isLoading && !workflow.query.error && workflow.query.data.items.some(item => item.sessionId === session.id) && !wasPromptShown(scope, session.id, "end"))
      .sort((a, b) => a.session.startsAt.localeCompare(b.session.startsAt))[0];
    if (candidate) open(candidate.session, candidate.stage === "running" ? "start" : "end");
  }, [sessions, now, scope, ready, selection, modalOpen, hasDirty, open, workflow.available.attendance, workflow.available.records, workflow.query.data, workflow.query.error, workflow.query.isLoading]);
  return { now, selection, open, close: () => { openedAt.current = Date.now(); setSelection(null); } };
}
