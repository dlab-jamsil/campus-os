import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./LessonInsertTools.module.css";

export type LessonCommand = {
  label: string;
  description?: string;
  icon?: React.ReactNode;
  run: () => void;
};

export function LessonCommandMenu({
  label,
  icon,
  items,
  at,
  onDismiss,
  restoreFocus,
  compact,
}: {
  label: string;
  /** 아이콘만 보이는 트리거. label은 접근 이름과 툴팁으로 씁니다. */
  compact?: boolean;
  icon: React.ReactNode;
  items: LessonCommand[];
  at?: { x: number; y: number };
  onDismiss?: () => void;
  restoreFocus?: () => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const close = (restore = false) => {
    popup.current?.hidePopover();
    if (restore) {
      if (trigger.current) trigger.current.focus();
      else restoreFocus?.();
    }
  };
  const show = (last = false) => {
    const menu = popup.current,
      button = trigger.current;
    if (!menu || (!button && !at)) return;
    const rect = at
      ? { left: at.x, top: at.y, bottom: at.y }
      : button!.getBoundingClientRect();
    menu.style.maxHeight = Math.max(96, Math.min(360, innerHeight - 24)) + "px";
    menu.showPopover();
    const size = menu.getBoundingClientRect();
    menu.style.left =
      Math.max(8, Math.min(rect.left, innerWidth - size.width - 8)) + "px";
    const below = innerHeight - rect.bottom - 8;
    const above = rect.top - 8;
    const down = below >= size.height || below >= above;
    menu.style.maxHeight = Math.max(80, down ? below - 4 : above - 4) + "px";
    menu.style.top =
      Math.max(
        8,
        down
          ? rect.bottom + 4
          : rect.top - Math.min(size.height, above - 4) - 4,
      ) + "px";
    const options = menu.querySelectorAll<HTMLButtonElement>("button");
    options[last ? options.length - 1 : 0]?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (at) show();
  }, [at]);
  useEffect(() => {
    if (!open) return;
    const resize = () => close(true);
    const outside = (event: PointerEvent) => {
      if (at && !popup.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    const scroll = (event: Event) => {
      if (!popup.current?.contains(event.target as Node)) close();
    };
    window.addEventListener("resize", resize);
    document.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", resize);
      document.removeEventListener("scroll", scroll, true);
    };
  }, [open, at]);
  return (
    <>
      {!at && (
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={id}
          aria-label={compact ? label : undefined}
          title={compact ? label : undefined}
          onClick={() => (open ? close(true) : show())}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              show(event.key === "ArrowUp");
            }
          }}
        >
          {icon}
          {!compact && label}
          {!compact && <ChevronDown size={12} aria-hidden="true" />}
        </button>
      )}
      <div
        ref={popup}
        id={id}
        popover={at ? "manual" : "auto"}
        role="menu"
        aria-label={label + " 삽입 메뉴"}
        className={styles.menu}
        onToggle={(event) => {
          const shown = event.currentTarget.matches(":popover-open");
          setOpen(shown);
          if (!shown) onDismiss?.();
        }}
        onKeyDown={(event) => {
          const options = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button",
            ),
          ];
          const current = options.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close(true);
            return;
          }
          if (event.key === "Tab") {
            close(true);
            return;
          }
          const index =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? options.length - 1
                : event.key === "ArrowDown"
                  ? (current + 1) % options.length
                  : event.key === "ArrowUp"
                    ? (current + options.length - 1) % options.length
                    : -1;
          if (index >= 0) {
            event.preventDefault();
            options[index]?.focus();
          }
        }}
      >
        {items.map((item) => (
          <button
            key={item.label}
            role="menuitem"
            tabIndex={-1}
            aria-label={item.label}
            type="button"
            onClick={() => {
              close();
              item.run();
            }}
          >
            {item.icon && <span className={styles.itemIcon}>{item.icon}</span>}
            <span>
              {item.label}
              {item.description && <small>{item.description}</small>}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
