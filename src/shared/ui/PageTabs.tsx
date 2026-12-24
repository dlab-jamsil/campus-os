import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import styles from "./PageTabs.module.css";

/** PageTabs.module.css의 --page-tab-fade와 같은 값. */
const EDGE_FADE = 32;

type Tabs<Value extends string> = {
  id: string;
  value: Value;
  options: readonly { value: Value; label: string; ariaLabel?: string; count?: number; countLabel?: string; disabled?: boolean }[];
};

export function PageTabs<Value extends string>({ id, options, value, ariaLabel, onChange, className, controls }: Tabs<Value> & {
  ariaLabel: string;
  onChange: (next: Value) => void;
  className?: string;
  /** 탭마다 패널을 두지 않고 내용이 바뀌는 영역 하나를 공유할 때 그 영역의 id. */
  controls?: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = list.current;
    const active = row?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!row || !active) return;
    if (row.contains(document.activeElement)) active.focus({ preventScroll: true });
    // 넘치는 쪽 가장자리를 흐리게 해 더 있는 탭을 알려 준다. 흐린 폭만큼 활성 탭을 안쪽으로 둔다.
    const markEdges = () => {
      const max = row.scrollWidth - row.clientWidth;
      row.toggleAttribute("data-more-start", max > 1 && row.scrollLeft > 1);
      row.toggleAttribute("data-more-end", max > 1 && row.scrollLeft < max - 1);
    };
    const reveal = () => {
      const inset = row.scrollWidth > row.clientWidth + 1 ? EDGE_FADE : 0;
      const bounds = row.getBoundingClientRect();
      const tab = active.getBoundingClientRect();
      row.scrollLeft += Math.min(0, tab.left - bounds.left - inset) + Math.max(0, tab.right - bounds.right + inset);
      markEdges();
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(row);
    for (const tab of row.children) observer.observe(tab);
    row.addEventListener("scroll", markEdges, { passive: true });
    return () => { observer.disconnect(); row.removeEventListener("scroll", markEdges); };
  }, [value]);

  function move(event: KeyboardEvent<HTMLButtonElement>) {
    const enabled = options.filter(option => !option.disabled);
    const index = enabled.findIndex(option => option.value === value);
    const last = enabled.length - 1;
    let next: number;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = last; break;
      case "ArrowLeft": next = index === 0 ? last : index - 1; break;
      case "ArrowRight": next = index === last ? 0 : index + 1; break;
      default: return;
    }
    event.preventDefault();
    if (next === index) return;
    onChange(enabled[next].value);
  }

  return <div role="tablist" aria-label={ariaLabel} ref={list} className={[styles.tabs, className].filter(Boolean).join(" ")}>
    {options.map(option => <button key={option.value} type="button" role="tab"
      id={`${id}-${option.value}-tab`} aria-controls={controls ?? `${id}-${option.value}-panel`} aria-label={option.ariaLabel}
      aria-selected={value === option.value} tabIndex={value === option.value ? 0 : -1}
      disabled={option.disabled} onClick={() => onChange(option.value)} onKeyDown={move}>
      {option.label}
      {!!option.count && <span aria-label={option.countLabel}>{option.count}</span>}
    </button>)}
  </div>;
}

export function PageTabPanels<Value extends string>({ id, value, options, children, keepMounted, className }: Tabs<Value> & {
  children: ReactNode;
  keepMounted?: Partial<Record<Value, ReactNode>>;
  className?: string;
}) {
  if (!options.length) return <>{children}</>;
  return options.map(option => <div key={option.value} role="tabpanel" className={className}
    id={`${id}-${option.value}-panel`} aria-labelledby={`${id}-${option.value}-tab`} hidden={value !== option.value}>
    {keepMounted?.[option.value] ?? (value === option.value ? children : null)}
  </div>);
}
