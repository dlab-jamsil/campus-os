import { useCommandFeedback } from "../lib/command-feedback";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useSyncExternalStore, type FocusEventHandler, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./IconButton";
import styles from "./Modal.module.css";

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

type ModalStackEntry = {
  dialog: HTMLElement;
  previousFocus: HTMLElement | null;
};

const modalStack: ModalStackEntry[] = [];
const modalListeners = new Set<() => void>();
const subscribeModals = (listener: () => void) => { modalListeners.add(listener); return () => { modalListeners.delete(listener); }; };
export const useModalOpen = () => useSyncExternalStore(subscribeModals, () => modalStack.length > 0);
let bodyOverflowBeforeModal: string | null = null;
let bodyPaddingRightBeforeModal: string | null = null;

const isVisibleFocusable = (element: HTMLElement) => element.isConnected && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden" && !element.closest("[inert]");

const getTopModal = () => modalStack[modalStack.length - 1] ?? null;

const focusModal = (entry: ModalStackEntry) => {
  if (!entry.dialog.isConnected) return;
  const target = Array.from(entry.dialog.querySelectorAll<HTMLElement>(focusableSelector)).find(isVisibleFocusable) ?? entry.dialog;
  target.focus({ preventScroll: true });
};

const focusOutsideClosedModal = (closedDialog: HTMLElement) => {
  const controls = Array.from(document.querySelectorAll<HTMLElement>(focusableSelector))
    .filter((candidate) => isVisibleFocusable(candidate) && !closedDialog.contains(candidate) && !candidate.hasAttribute("data-skip-link"));
  const target = controls.find((candidate) => candidate.closest("main")) ?? controls[0];
  target?.focus({ preventScroll: true });
};

const registerModal = (entry: ModalStackEntry) => {
  if (modalStack.length === 0) {
    bodyOverflowBeforeModal = document.body.style.overflow;
    bodyPaddingRightBeforeModal = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      const currentPaddingRight = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
    }
  }
  modalStack.push(entry);
  modalListeners.forEach(listener => listener());
  document.body.style.overflow = "hidden";
};

const unregisterModal = (entry: ModalStackEntry) => {
  const index = modalStack.indexOf(entry);
  if (index < 0) return;
  const wasTopModal = index === modalStack.length - 1;
  modalStack.splice(index, 1);
  modalListeners.forEach(listener => listener());

  if (modalStack.length === 0) {
    document.body.style.overflow = bodyOverflowBeforeModal ?? "";
    document.body.style.paddingRight = bodyPaddingRightBeforeModal ?? "";
    bodyOverflowBeforeModal = null;
    bodyPaddingRightBeforeModal = null;
  } else {
    document.body.style.overflow = "hidden";
  }

  if (!wasTopModal) return;
  const topModal = getTopModal();
  if (topModal) {
    if (entry.previousFocus && isVisibleFocusable(entry.previousFocus) && topModal.dialog.contains(entry.previousFocus)) {
      entry.previousFocus.focus({ preventScroll: true });
    } else {
      focusModal(topModal);
    }
    return;
  }
  if (entry.previousFocus && isVisibleFocusable(entry.previousFocus) && entry.previousFocus.matches(focusableSelector) && !entry.dialog.contains(entry.previousFocus)) {
    entry.previousFocus.focus({ preventScroll: true });
  } else {
    focusOutsideClosedModal(entry.dialog);
  }
};

type ModalProps = {
  ariaLabel?: string;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
  dismissOnBackdrop?: boolean;
  dismissOnEscape?: boolean;
  describedBy?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  placement?: "center" | "drawer" | "bottom";
  closeLabel?: string | null;
  eyebrow?: ReactNode;
  onFocusCapture?: FocusEventHandler<HTMLElement>;
  onClose: () => void;
  headerAction?: ReactNode;
  title: ReactNode;
};

export function Modal({ headerAction, ariaLabel, children, className = "", dismissible = true, dismissOnBackdrop = true, dismissOnEscape = true, describedBy, initialFocusRef, placement = "center", closeLabel = "닫기", eyebrow, onClose, onFocusCapture, title }: ModalProps) {
  const feedback = useCommandFeedback();
  useEffect(() => { feedback?.reset(); return () => feedback?.reset(); }, [feedback]);
  const titleId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  // React applies `autoFocus` while committing children, before effects run. Capture
  // the opener during render so an auto-focused field cannot replace it.
  const previousFocus = useRef<HTMLElement | null>(
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const dismissibleRef = useRef(dismissible && dismissOnEscape);
  const onCloseRef = useRef(onClose);
  dismissibleRef.current = dismissible && dismissOnEscape;
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const stackEntry = { dialog, previousFocus: previousFocus.current };
    registerModal(stackEntry);
    if (initialFocusRef?.current && dialog.contains(initialFocusRef.current)) initialFocusRef.current.focus({ preventScroll: true });
    else if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (getTopModal()?.dialog !== dialog) return;

      if (event.key === "Escape") {
        if (dismissibleRef.current && !event.isComposing) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter(isVisibleFocusable);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === dialog || active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === dialog || active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      unregisterModal(stackEntry);
    };
  }, []);

  const modal = (
    <div className={`schedule-modal-backdrop ${placement === "drawer" ? styles.drawerBackdrop : placement === "bottom" ? styles.bottomBackdrop : ""}`} onMouseDown={dismissible && dismissOnBackdrop ? onClose : undefined} role="presentation">
      <section
        onFocusCapture={onFocusCapture}
        onChange={() => feedback?.clear()}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : titleId}
        aria-modal="true"
        aria-describedby={describedBy}
        className={`schedule-modal ${placement === "drawer" ? styles.drawer : placement === "bottom" ? styles.bottom : ""} ${className}`.trim()}
        onMouseDown={(event) => event.stopPropagation()}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="schedule-modal-header">
          <div>{eyebrow && <span>{eyebrow}</span>}<strong id={titleId}>{title}</strong></div>
          {headerAction}
          {dismissible && closeLabel !== null && <IconButton plain label={closeLabel} onClick={onClose}><X aria-hidden="true" size={17} /></IconButton>}
        </div>
        <div className="schedule-modal-content">{children}</div>
      </section>
    </div>
  );

  return createPortal(modal, document.body);
}
