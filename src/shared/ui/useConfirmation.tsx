import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Modal } from "./Modal";
import styles from "./Confirmation.module.css";

/** `cancelLabel` replaces 취소 when the action itself is a cancellation (예약 취소 → 그대로 두기). */
type Confirmation = { title: string; description: string; confirmLabel: string; cancelLabel?: string; closeLabel?: string; destructive?: boolean };
type Request = (options: Confirmation, signal: AbortSignal) => Promise<boolean>;
const Context = createContext<Request | null>(null);

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ id: number; options: Confirmation } | null>(null);
  const sequence = useRef(0);
  const pending = useRef<{ id: number; resolve: (answer: boolean) => void; detach: () => void } | null>(null);
  const descriptionId = useId();
  const cancelButton = useRef<HTMLButtonElement>(null);
  const settle = useCallback((id: number, answer: boolean) => {
    if (pending.current?.id !== id) return;
    const request = pending.current; pending.current = null;
    request.detach(); request.resolve(answer); setCurrent(null);
  }, []);
  const request = useCallback<Request>((options, signal) => {
    if (signal.aborted) return Promise.resolve(false);
    if (pending.current) settle(pending.current.id, false);
    const id = ++sequence.current;
    return new Promise(resolve => {
      const abort = () => settle(id, false);
      pending.current = { id, resolve, detach: () => signal.removeEventListener("abort", abort) };
      signal.addEventListener("abort", abort, { once: true });
      setCurrent({ id, options });
    });
  }, [settle]);
  useEffect(() => () => { pending.current?.detach(); pending.current?.resolve(false); pending.current = null; }, []);
  return <Context.Provider value={request}>{children}{current && <Modal key={current.id} closeLabel={current.options.closeLabel} initialFocusRef={cancelButton} className={styles.dialog} describedBy={descriptionId} onClose={() => settle(current.id, false)} title={current.options.title}>
    <p className={styles.description} id={descriptionId}>{current.options.description}</p>
    <div className={styles.actions}><button ref={cancelButton} className="ghost-button" onClick={() => settle(current.id, false)} type="button">{current.options.cancelLabel ?? "취소"}</button><button className={current.options.destructive === false ? "primary-button" : "danger-button"} onClick={() => settle(current.id, true)} type="button">{current.options.confirmLabel}</button></div>
  </Modal>}</Context.Provider>;
}

export function useConfirmation() {
  const request = useContext(Context);
  if (!request) throw new Error("ConfirmationProvider가 필요합니다.");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  return useCallback((options: Confirmation) => {
    active.current?.abort(); active.current = new AbortController();
    return request(options, active.current.signal);
  }, [request]);
}
