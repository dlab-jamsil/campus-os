import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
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

type Props = {
  ariaLabel: string;
  disabled?: boolean;
  emptyText?: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  value: string;
};

/** 드롭다운처럼 고르되, 입력해서 목록을 좁힐 수 있는 선택 상자(WAI-ARIA combobox). */
export function SearchableSelect({ ariaLabel, disabled = false, emptyText = "일치하는 항목이 없습니다.", onChange, options, placeholder = "검색하거나 선택하세요", value }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const input = useRef<HTMLInputElement>(null);
  const selected = options.find((option) => option.value === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const filtered = useMemo(() => options.filter((option) => matchesSearch(option, query)), [options, query]);
  const activeOption = open ? filtered[Math.min(active, filtered.length - 1)] : undefined;

  const openList = () => {
    if (disabled) return;
    setQuery(""); setOpen(true);
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
  };
  const close = () => { setOpen(false); setQuery(""); };
  const choose = (option: SearchableOption) => { onChange(option.value); close(); input.current?.focus(); };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return openList();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => filtered.length ? (current + step + filtered.length) % filtered.length : 0);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (activeOption) choose(activeOption);
    } else if (event.key === "Escape" && open) {
      event.preventDefault(); close();
    } else if (event.key === "Home" && open) {
      event.preventDefault(); setActive(0);
    } else if (event.key === "End" && open) {
      event.preventDefault(); setActive(Math.max(0, filtered.length - 1));
    }
  };

  return <div className={styles.root} data-open={open}>
    <input
      ref={input}
      aria-activedescendant={activeOption ? `${id}-option-${activeOption.value}` : undefined}
      aria-autocomplete="list"
      aria-controls={listId}
      aria-expanded={open}
      aria-label={ariaLabel}
      autoComplete="off"
      className={styles.input}
      disabled={disabled}
      onBlur={close}
      onChange={(event) => { setQuery(event.target.value); setActive(0); if (!open) setOpen(true); }}
      onClick={() => { if (!open) openList(); }}
      onKeyDown={onKeyDown}
      placeholder={selected ? selected.label : placeholder}
      role="combobox"
      value={open ? query : selected?.label ?? ""}
    />
    <ChevronDown aria-hidden="true" className={styles.chevron} size={16} />
    {open && <ul aria-label={ariaLabel} className={styles.list} id={listId} role="listbox">
      {filtered.length === 0
        ? <li className={styles.empty} role="presentation">{emptyText}</li>
        : filtered.flatMap((option, index) => [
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
  </div>;
}
