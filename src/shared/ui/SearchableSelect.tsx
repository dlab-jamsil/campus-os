import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./SearchableSelect.module.css";

/** group이 있으면 같은 group이 처음 나오는 자리에 묶음 이름을 보여 줍니다. 검색은 group 이름에도 맞춥니다. */
export type SearchableOption = { value: string; label: string; description?: string; group?: string };

const normalize = (value: string) => value.toLocaleLowerCase("ko").replace(/\s+/g, " ").trim();
/** 공백으로 나눈 모든 검색어가 이름이나 설명에 들어 있으면 일치한다. */
export const matchesSearch = (option: SearchableOption, query: string) => {
  const haystack = normalize(`${option.label} ${option.description ?? ""} ${option.group ?? ""}`);
  return normalize(query).split(" ").filter(Boolean).every((token) => haystack.includes(token));
};

/** 서버 검색 모드. 검색어는 호출한 쪽이 소유하고 options를 다시 거르지 않으며, 불러오는 중·실패 상태를 목록 안에 보여 줍니다. */
export type SearchableRemote = {
  onDismiss?: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  status: "ready" | "loading" | "error";
  loadingText?: string;
  errorText?: string;
  onRetry: () => void;
};

type Props = {
  ariaLabel: string;
  autoFocus?: boolean;
  disabled?: boolean;
  emptyText?: string;
  /** overlay는 입력칸 위에 띄우고, inline은 목록을 문서 흐름에 펼쳐 모달 스크롤 영역 밖으로 잘리지 않게 합니다. */
  listPlacement?: "overlay" | "inline";
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  remote?: SearchableRemote;
  value: string;
};

/** 드롭다운처럼 고르되, 입력해서 목록을 좁힐 수 있는 선택 상자(WAI-ARIA combobox). */
export function SearchableSelect({ ariaLabel, autoFocus = false, disabled = false, emptyText = "일치하는 항목이 없습니다.", listPlacement = "overlay", onChange, options, placeholder = "검색하거나 선택하세요", remote, value }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const root = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const selected = options.find((option) => option.value === value);
  const [open, setOpen] = useState(false);
  const [localQuery, setLocalQuery] = useState("");
  const query = remote ? remote.query : localQuery;
  const setQuery = (next: string) => remote ? remote.onQueryChange(next) : setLocalQuery(next);
  const [active, setActive] = useState(0);
  const status = remote?.status ?? "ready";
  const filtered = useMemo(() => remote ? options : options.filter((option) => matchesSearch(option, query)), [options, query, remote]);
  const activeOption = open && status === "ready" ? filtered[Math.min(active, filtered.length - 1)] : undefined;

  useEffect(() => {
    if (open && listPlacement === "inline") popup.current?.scrollIntoView?.({ block: "nearest" });
  }, [open, listPlacement, status, filtered.length]);

  useEffect(() => {
    const list = popup.current;
    const option = list?.querySelector<HTMLElement>('[data-active="true"]');
    if (!list || !option) return;
    const bounds = list.getBoundingClientRect();
    const item = option.getBoundingClientRect();
    if (item.top < bounds.top) list.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
  }, [activeOption?.value]);

  const displaysSelection = !remote || !!remote.onDismiss;
  useEffect(() => {
    if (!open && displaysSelection && document.activeElement === input.current) input.current?.select();
  }, [open, displaysSelection, selected?.label]);

  const openList = () => {
    if (disabled) return;
    if (!remote) setLocalQuery("");
    setOpen(true);
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
  };
  const close = () => { setOpen(false); if (!remote) setLocalQuery(""); else remote.onDismiss?.(); };
  const choose = (option: SearchableOption) => { onChange(option.value); close(); input.current?.focus(); };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return openList();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => filtered.length ? (current + step + filtered.length) % filtered.length : 0);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (status === "error") remote?.onRetry();
      else if (activeOption) choose(activeOption);
    } else if (event.key === "Escape" && open) {
      // 목록만 닫고 바깥 모달의 Esc 닫기로 번지지 않게 한다.
      event.preventDefault(); event.stopPropagation(); close();
    } else if (event.key === "Home" && open) {
      event.preventDefault(); setActive(0);
    } else if (event.key === "End" && open) {
      event.preventDefault(); setActive(Math.max(0, filtered.length - 1));
    }
  };
  // 목록 안의 '다시 불러오기'로 초점이 옮겨 갈 때는 닫지 않는다.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!root.current?.contains(event.relatedTarget as Node | null)) close();
  };

  const statusMessage = status === "loading"
    ? <p className={styles.empty} role="status">{remote?.loadingText ?? "불러오는 중…"}</p>
    : status === "error"
      ? <div className={styles.error} role="alert"><span>{remote?.errorText ?? "목록을 불러오지 못했습니다."}</span><button className="ghost-button" onMouseDown={(event) => event.preventDefault()} onClick={() => { remote?.onRetry(); input.current?.focus(); }} type="button">다시 불러오기</button></div>
      : null;

  return <div className={styles.root} data-open={open} data-placement={listPlacement} onBlur={onBlur} ref={root}>
    <div className={styles.control}><input
      ref={input}
      aria-activedescendant={activeOption ? `${id}-option-${activeOption.value}` : undefined}
      aria-autocomplete="list"
      aria-busy={status === "loading" || undefined}
      aria-controls={listId}
      aria-expanded={open}
      aria-label={ariaLabel}
      autoComplete="off"
      autoFocus={autoFocus}
      className={styles.input}
      disabled={disabled}
      onChange={(event) => { setQuery(event.target.value); setActive(0); if (!open) setOpen(true); }}
      onClick={() => { if (!open) openList(); }}
      onFocus={(event) => { if (!open && displaysSelection) event.currentTarget.select(); }}
      onKeyDown={onKeyDown}
      placeholder={!open && !remote && selected ? selected.label : placeholder}
      role="combobox"
      value={open || !displaysSelection ? query : selected?.label ?? ""}
    />
    <ChevronDown aria-hidden="true" className={styles.chevron} size={16} /></div>
    {open && <div className={styles.list} ref={popup}>
      {statusMessage ?? <ul aria-label={ariaLabel} className={styles.options} id={listId} role="listbox">
        {filtered.length === 0 && <li className={styles.empty} role="presentation">{emptyText}</li>}
        {filtered.flatMap((option, index) => [
          ...(option.group && option.group !== filtered[index - 1]?.group ? [<li aria-hidden="true" className={styles.group} key={`group-${option.group}-${index}`} role="presentation">{option.group}</li>] : []),
          <li
            aria-selected={option.value === value}
            className={styles.option}
            data-active={activeOption?.value === option.value}
            id={`${id}-option-${option.value}`}
            key={option.value}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => { event.preventDefault(); choose(option); }}
            onMouseMove={() => setActive(index)}
            role="option"
          ><strong>{option.label}</strong>{option.description && <span>{option.description}</span>}</li>])}
      </ul>}
    </div>}
  </div>;
}
