import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type FocusEvent, type MutableRefObject, type ReactNode } from "react";
import { useBeforeUnload, useBlocker, type Location } from "react-router-dom";
import { discardPrompts, type DiscardPrompt } from "./discardPrompts";
import { Modal } from "./Modal";
import styles from "./Confirmation.module.css";

type DraftGuard = { dirty: boolean; shouldBlock?: (current: Location, next: Location) => boolean };
type GuardContext = { rememberField: (event: FocusEvent<HTMLElement>) => void; register: (draft: MutableRefObject<DraftGuard>) => () => void; confirmDiscard: (action: () => void, prompt?: DiscardPrompt) => void; hasDirty: () => boolean };
const Context = createContext<GuardContext | null>(null);

/** React Router supports one blocker. All mounted editors share that boundary. */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const drafts = useRef(new Set<MutableRefObject<DraftGuard>>());
  const discarding = useRef(false);
  const [pendingAction, setPendingAction] = useState<{ action: () => void; prompt: DiscardPrompt } | null>(null);
  const field = useRef<HTMLElement | null>(null);
  const restore = useRef(false);
  const rememberField = useCallback((event: FocusEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.target) && event.target.matches("input, textarea, select, [contenteditable=true]")) field.current = event.target;
  }, []);
  const descriptionId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !discarding.current && [...drafts.current].some(({ current }) => current.dirty && (!current.shouldBlock || current.shouldBlock(currentLocation, nextLocation))));
  useBeforeUnload(useCallback((event: BeforeUnloadEvent) => {
    if (!discarding.current && [...drafts.current].some(({ current }) => current.dirty)) { event.preventDefault(); event.returnValue = ""; }
  }, []));
  const register = useCallback((draft: MutableRefObject<DraftGuard>) => {
    drafts.current.add(draft);
    return () => { drafts.current.delete(draft); };
  }, []);
  const hasDirty = useCallback(() => [...drafts.current].some(({ current }) => current.dirty), []);
  const confirmDiscard = useCallback((action: () => void, prompt: DiscardPrompt = discardPrompts.close) => {
    if (hasDirty()) setPendingAction({ action, prompt });
    else action();
  }, [hasDirty]);
  const prompt = blocker.state === "blocked" ? discardPrompts.move : pendingAction?.prompt;
  const prompting = !!prompt;
  // Restore the editor after Modal has returned focus to the navigation trigger.
  useEffect(() => {
    if (prompting || !restore.current) return;
    restore.current = false;
    if (field.current?.isConnected) field.current.focus();
  }, [prompting]);
  const stay = () => { restore.current = true; setPendingAction(null); if (blocker.state === "blocked") blocker.reset(); };
  const leave = () => {
    const action = pendingAction?.action; setPendingAction(null);
    if (blocker.state === "blocked") blocker.proceed();
    else { discarding.current = true; action?.(); queueMicrotask(() => { discarding.current = false; }); }
  };
  return <Context.Provider value={{ register, confirmDiscard, hasDirty, rememberField }}>{children}{prompting && <Modal onClose={stay} initialFocusRef={keepRef} className={styles.dialog} describedBy={descriptionId} closeLabel={null} title="작성 중인 내용이 있어요">
    <p id={descriptionId} className={styles.description}>{prompt.description}</p>
    <div className={styles.actions}>
      <button ref={keepRef} className="ghost-button" onClick={stay} type="button">계속 작성</button>
      <button className="danger-button" onClick={leave} type="button">{prompt.confirmLabel}</button>
    </div>
  </Modal>}</Context.Provider>;
}

/** Read at a reminder boundary so an automatic dialog cannot interrupt another editor. */
export function useHasUnsavedChanges() {
  const context = useContext(Context);
  if (!context) throw new Error("UnsavedChangesProvider가 필요합니다.");
  return context.hasDirty;
}

export function useUnsavedChanges(dirty: boolean, shouldBlock?: DraftGuard["shouldBlock"]) {
  const context = useContext(Context);
  if (!context) throw new Error("UnsavedChangesProvider가 필요합니다.");
  const draft = useRef<DraftGuard>({ dirty, shouldBlock });
  draft.current = { dirty, shouldBlock };
  useEffect(() => context.register(draft), [context.register]);
  return { rememberField: context.rememberField, confirmDiscard: context.confirmDiscard, guard: null };
}
