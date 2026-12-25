import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import styles from "./PageTabs.module.css";

/** PageTabs.module.css의 --page-tab-fade와 같은 값. */
const EDGE_FADE = 32;
/** 전체 라벨이 이만큼의 오른쪽 여백도 남기지 못하면 짧은 라벨로 바꾼다. */
const LABEL_ROOM = 8;

type Tabs<Value extends string> = {
  id: string;
  value: Value;
  options: readonly { value: Value; label: string;
    /** 좁아서 전체 라벨이 한 줄에 들어가지 않을 때만 보이는 짧은 라벨. 접근성 이름(전체 라벨)에 들어 있는 글자여야 하며, 접근성 이름은 전체 라벨과 개수를 유지한다. */
    shortLabel?: string; ariaLabel?: string; count?: number; countLabel?: string; disabled?: boolean }[];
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
    // 짧은 라벨이 있으면 글꼴과 무관하게 실제 폭을 재서 전체 라벨이 들어가지 않을 때만 바꾼다.
    const compactable = !!row.querySelector("[data-short-label]");
    const fitLabels = () => {
      if (!compactable) return;
      row.removeAttribute("data-compact");
      const first = row.firstElementChild?.getBoundingClientRect();
      const last = row.lastElementChild?.getBoundingClientRect();
      if (first && last && last.right - first.left + LABEL_ROOM > row.clientWidth) row.setAttribute("data-compact", "");
    };
    const reveal = () => {
      fitLabels();
      const inset = row.scrollWidth > row.clientWidth + 1 ? EDGE_FADE : 0;
      const bounds = row.getBoundingClientRect();
      const tab = active.getBoundingClientRect();
      row.scrollLeft += Math.min(0, tab.left - bounds.left - inset) + Math.max(0, tab.right - bounds.right + inset);
      markEdges();
    };
    reveal();
    // 라벨 전환이 탭 크기를 다시 바꾸므로 관찰 콜백 안에서 바로 고치지 않고 다음 프레임에 맞춘다.
    let frame = 0;
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(reveal); });
    observer.observe(row);
    for (const tab of row.children) observer.observe(tab);
    row.addEventListener("scroll", markEdges, { passive: true });
    return () => { cancelAnimationFrame(frame); observer.disconnect(); row.removeEventListener("scroll", markEdges); };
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
    {options.map(option => {
      const shortLabel = usableShortLabel(option);
      return <button key={option.value} type="button" role="tab"
      id={`${id}-${option.value}-tab`} aria-controls={controls ?? `${id}-${option.value}-panel`} aria-label={option.ariaLabel ?? (shortLabel ? fullName(option) : undefined)}
      aria-selected={value === option.value} tabIndex={value === option.value ? 0 : -1}
      disabled={option.disabled} onClick={() => onChange(option.value)} onKeyDown={move}>
      {shortLabel ? <><span className={styles.fullLabel}>{option.label}</span><span className={styles.shortLabel} data-short-label aria-hidden="true">{shortLabel}</span></> : option.label}
      {!!option.count && <span className={styles.count} aria-label={option.countLabel}>{option.count}</span>}
    </button>;
    })}
  </div>;
}

/** 짧은 라벨 탭의 접근성 이름. aria-label이 배지의 countLabel을 가리므로 개수도 함께 넣는다. */
function fullName(option: { label: string; count?: number; countLabel?: string }) {
  return option.count ? `${option.label} ${option.countLabel ?? option.count}` : option.label;
}

/**
 * 음성 제어 사용자가 화면에 보이는 글자로 탭을 부를 수 있도록(WCAG 2.5.3 Label in Name)
 * 짧은 라벨은 접근성 이름에 그대로 들어 있는 글자만 허용한다. 아니면 쓰지 않고 전체 라벨을 보인다.
 */
export function usableShortLabel(option: { label: string; shortLabel?: string; ariaLabel?: string }) {
  if (!option.shortLabel) return undefined;
  if ((option.ariaLabel ?? option.label).includes(option.shortLabel)) return option.shortLabel;
  if (import.meta.env.DEV) console.error(`PageTabs: 짧은 라벨 "${option.shortLabel}"이 접근성 이름 "${option.ariaLabel ?? option.label}"에 들어 있지 않아 쓰지 않습니다.`);
  return undefined;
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
