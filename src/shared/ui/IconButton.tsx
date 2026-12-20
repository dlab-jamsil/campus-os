import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children" | "title"> & {
  children: ReactNode;
  label: string;
  /** Visible tooltip text. Defaults to `label`; only a different text is linked with aria-describedby. */
  tooltip?: string;
  plain?: boolean;
  tone?: "neutral" | "danger" | "primary";
};

/**
 * Tooltips open from keyboard focus only when the user actually moved focus with Tab.
 * Programmatic focus (modal initial focus, focus traps that call preventDefault) does not count.
 */
let lastKeyboardNavigation: KeyboardEvent | null = null;
if (typeof document !== "undefined") {
  document.addEventListener("keydown", (event) => { lastKeyboardNavigation = event; }, true);
  document.addEventListener("pointerdown", () => { lastKeyboardNavigation = null; }, true);
}
const focusedByTab = () => lastKeyboardNavigation?.key === "Tab" && !lastKeyboardNavigation.defaultPrevented && performance.now() - lastKeyboardNavigation.timeStamp < 1000;

type TooltipPosition = { left: number; top: number; placement: "top" | "bottom" };
const viewportGap = 8;
const anchorGap = 6;

/**
 * Compact button for familiar, contextual actions. Keep consequential actions as text buttons.
 * Every icon button shows the same tooltip on mouse hover and keyboard focus (`:focus-visible`), and Esc dismisses it.
 * The native `title` tooltip is not used so the two never overlap.
 */
export function IconButton({ children, className = "", label, tooltip, plain, tone = "neutral", type = "button", onBlur, onFocus, onKeyDown, onPointerEnter, onPointerLeave, ...props }: IconButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const tooltipId = useId();
  const text = tooltip ?? label;
  const describes = text !== label;
  const close = useCallback(() => { setOpen(false); setPosition(null); }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      const bubble = tooltipRef.current?.getBoundingClientRect();
      if (!anchor || !bubble) return;
      const fitsAbove = anchor.top - anchorGap - bubble.height >= viewportGap;
      const top = fitsAbove ? anchor.top - anchorGap - bubble.height : anchor.bottom + anchorGap;
      const centered = anchor.left + anchor.width / 2 - bubble.width / 2;
      const left = Math.min(Math.max(centered, viewportGap), window.innerWidth - bubble.width - viewportGap);
      setPosition({ left, top, placement: fitsAbove ? "top" : "bottom" });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, text]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [close, open]);

  useEffect(() => { if (props.disabled) close(); }, [close, props.disabled]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    // The first Esc only dismisses a tooltip the user opened and can see, so an enclosing modal stays open.
    if (event.key === "Escape" && open && position && !event.defaultPrevented) { event.stopPropagation(); close(); }
  };

  return (
    <button
      {...props}
      ref={buttonRef}
      aria-describedby={describes && open ? tooltipId : props["aria-describedby"]}
      aria-label={label}
      className={["icon-button", plain && "icon-button-plain", tone === "danger" ? "icon-button-danger" : tone === "primary" ? "icon-button-primary" : "", className].filter(Boolean).join(" ")}
      onBlur={(event) => { onBlur?.(event); close(); }}
      onFocus={(event) => { onFocus?.(event); if (event.currentTarget.matches(":focus-visible") && focusedByTab()) setOpen(true); }}
      onKeyDown={handleKeyDown}
      onPointerEnter={(event) => { onPointerEnter?.(event); if (event.pointerType === "mouse") setOpen(true); }}
      onPointerLeave={(event) => { onPointerLeave?.(event); if (document.activeElement !== event.currentTarget || !event.currentTarget.matches(":focus-visible")) close(); }}
      type={type}
    >
      {children}
      {open && createPortal(
        <span
          ref={tooltipRef}
          aria-hidden={describes ? undefined : true}
          className="icon-tooltip"
          data-placement={position?.placement}
          id={describes ? tooltipId : undefined}
          role={describes ? "tooltip" : undefined}
          style={position ? { left: position.left, top: position.top } : { visibility: "hidden", left: 0, top: 0 }}
        >
          {text}
        </span>,
        document.body,
      )}
    </button>
  );
}
