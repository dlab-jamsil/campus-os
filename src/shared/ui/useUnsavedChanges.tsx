import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { useBeforeUnload, useBlocker, type Location } from "react-router-dom";
import { Modal } from "./Modal";
import styles from "./Confirmation.module.css";

type DraftGuard = { dirty: boolean; shouldBlock?: (current: Location, next: Location) => boolean };
type GuardContext = { register: (draft: MutableRefObject<DraftGuard>) => () => void; confirmDiscard: (action: () => void, mode?: "close") => void; hasDirty: () => boolean };
const Context = createContext<GuardContext | null>(null);

/** React Router supports one blocker. All mounted editors share that boundary. */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const drafts = useRef(new Set<MutableRefObject<DraftGuard>>());
  const discarding = useRef(false);
  const [pendingAction, setPendingAction] = useState<{ action: () => void; mode?: "close" } | null>(null);
  const closing = pendingAction?.mode === "close";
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
  const confirmDiscard = useCallback((action: () => void, mode?: "close") => {
    if ([...drafts.current].some(({ current }) => current.dirty)) setPendingAction({ action, mode });
    else action();
  }, []);
  const stay = () => { setPendingAction(null); if (blocker.state === "blocked") blocker.reset(); };
  const leave = () => {
    const action = pendingAction?.action; setPendingAction(null);
    if (blocker.state === "blocked") blocker.proceed();
    else { discarding.current = true; action?.(); queueMicrotask(() => { discarding.current = false; }); }
  };
  return <Context.Provider value={{ register, confirmDiscard, hasDirty }}>{children}{(pendingAction || blocker.state === "blocked") && <Modal onClose={stay} initialFocusRef={keepRef} className={styles.dialog} describedBy={descriptionId} closeLabel={closing ? null : "닫기"} title={closing ? "작성 중인 내용이 있어요" : "변경 내용을 버릴까요?"}>
    <p id={descriptionId} className={styles.description}>{closing ? "닫으면 입력한 내용이 사라져요." : "저장하지 않은 내용이 있습니다. 계속 편집하거나 변경 내용을 버릴 수 있습니다."}</p>
    <div className={styles.actions}>
      <button ref={keepRef} className="ghost-button" onClick={stay} type="button">{closing ? "계속 작성" : "계속 편집"}</button>
      <button className="danger-button" onClick={leave} type="button">{closing ? "닫기" : "변경 내용 버리기"}</button>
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
  return { confirmDiscard: context.confirmDiscard, guard: null };
}
