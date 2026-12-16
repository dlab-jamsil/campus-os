import { Search, X } from "lucide-react";
import { useRef } from "react";
import styles from "./SearchField.module.css";

type SearchFieldProps = {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  className?: string;
};

export function SearchField({ label, placeholder, value, onChange, maxLength, className }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <Search aria-hidden="true" size={17} />
      <input
        ref={input}
        aria-label={label}
        inputMode="search"
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onChange={event => onChange(event.target.value)}
      />
      {value && (
        <button type="button" aria-label="검색어 지우기" onClick={() => {
          onChange("");
          input.current?.focus();
        }}>
          <X aria-hidden="true" size={16} />
        </button>
      )}
    </div>
  );
}
