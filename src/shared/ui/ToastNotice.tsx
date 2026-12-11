import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./ToastNotice.module.css";

type ToastAction = { label: string; onClick: () => void; disabled?: boolean };

export function useToastNotice(scopeKey: string, action?: ToastAction) {
  const sequence = useRef(0);
  const scope = useRef({ key: scopeKey, generation: 0 });
  if (scope.current.key !== scopeKey) scope.current = { key: scopeKey, generation: scope.current.generation + 1 };
  const generation = scope.current.generation;
  const [notice, setNotice] = useState<{ id: number; message: string; generation: number; role: "status" | "alert" } | null>(null);
  useEffect(() => setNotice(current => current?.generation === generation ? current : null), [generation]);
  const notify = useCallback((message: string, role: "status" | "alert" = "status") => {
    if (scope.current.generation !== generation) return;
    setNotice({ id: ++sequence.current, message, generation, role });
  }, [generation]);
  const dismiss = useCallback(() => setNotice(null), []);
  const toast = notice?.generation === generation && <ToastNotice action={notice.role === "alert" ? action : undefined} key={notice.id} message={notice.message} role={notice.role} onClose={() => setNotice(current => current?.id === notice.id ? null : current)} />;
  return { notify, toast, dismiss };
}

export function ToastNotice({ message, onClose, action, persistent = false, role = persistent ? "alert" : "status" }: { message: string; onClose: () => void; action?: ToastAction; persistent?: boolean; role?: "alert" | "status" }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const remaining = useRef(Math.min(10000, Math.max(4000, message.length * 70)));
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    if (persistent || hovered || focused || hidden) return;
    const started = Date.now();
    const timer = window.setTimeout(() => close.current(), remaining.current);
    return () => { window.clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (Date.now() - started)); };
  }, [persistent, hovered, focused, hidden]);
  return <div className={styles.notice} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <div className={styles.content}><span role={role} aria-atomic="true">{message}</span>
      {action && <button className={styles.action} disabled={action.disabled} onClick={action.onClick} type="button">{action.label}</button>}
    </div>
    <button className={styles.closeButton} aria-label={role === "alert" ? "알림 닫기" : "안내 닫기"} onClick={onClose} type="button"><X size={16} aria-hidden="true" /></button>
  </div>;
}
