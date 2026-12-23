import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type FocusEvent, type MutableRefObject, type ReactNode } from "react";
import { useBeforeUnload, useBlocker, type Location } from "react-router-dom";
import { discardPrompts, type DiscardPrompt } from "./discardPrompts";
import { Modal } from "./Modal";
import styles from "./Confirmation.module.css";

type DraftGuard = { dirty: boolean; shouldBlock?: (current: Location, next: Location) => boolean };
type ConfirmDiscard = (action: () => void, prompt?: DiscardPrompt) => void;
type GuardContext = { rememberField: (event: FocusEvent<HTMLElement>) => void; register: (draft: MutableRefObject<DraftGuard>) => () => void; requestDiscard: (dirty: boolean, action: () => void, prompt?: DiscardPrompt) => void; hasDirty: () => boolean };
const Context = createContext<GuardContext | null>(null);

/**
 * React Router supports one blocker, so navigation and unload stay blocked while any mounted editor is dirty.
 * Closing a window is decided by that window's own draft; see useUnsavedChanges and useDiscardConfirmation.
 */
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
  const requestDiscard = useCallback((dirty: boolean, action: () => void, prompt: DiscardPrompt = discardPrompts.close) => {
    if (dirty) setPendingAction({ action, prompt });
    else action();
  }, []);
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
  return <Context.Provider value={{ register, requestDiscard, hasDirty, rememberField }}>{children}{prompting && <Modal onClose={stay} initialFocusRef={keepRef} className={styles.dialog} describedBy={descriptionId} closeLabel={null} title="작성 중인 내용이 있어요">
    <p id={descriptionId} className={styles.description}>{prompt.description}</p>
    <div className={styles.actions}>
      <button ref={keepRef} className="ghost-button" onClick={stay} type="button">계속 작성</button>
      <button className="danger-button" onClick={leave} type="button">{prompt.confirmLabel}</button>
    </div>
  </Modal>}</Context.Provider>;
}

function useGuardContext() {
  const context = useContext(Context);
  if (!context) throw new Error("UnsavedChangesProvider가 필요합니다.");
  return context;
}

/** Read at a reminder boundary so an automatic dialog cannot interrupt another editor. */
export function useHasUnsavedChanges() {
  return useGuardContext().hasDirty;
}

/**
 * Registers one editor. Its confirmDiscard only asks when this editor is dirty,
 * so closing an untouched window never warns about another editor's draft.
 */
export function useUnsavedChanges(dirty: boolean, shouldBlock?: DraftGuard["shouldBlock"]) {
  const { register, requestDiscard, rememberField } = useGuardContext();
  const draft = useRef<DraftGuard>({ dirty, shouldBlock });
  draft.current = { dirty, shouldBlock };
  useEffect(() => register(draft), [register]);
  const confirmDiscard = useCallback<ConfirmDiscard>((action, prompt) => requestDiscard(draft.current.dirty, action, prompt), [requestDiscard]);
  return { rememberField, confirmDiscard };
}

/**
 * For screens that contain other editors without owning a draft (boards, tabs, error recovery).
 * Asks when any mounted editor is dirty because the action replaces or unmounts them.
 */
export function useDiscardConfirmation() {
  const { requestDiscard, hasDirty, rememberField } = useGuardContext();
  const confirmDiscard = useCallback<ConfirmDiscard>((action, prompt) => requestDiscard(hasDirty(), action, prompt), [requestDiscard, hasDirty]);
  return { rememberField, confirmDiscard };
}
