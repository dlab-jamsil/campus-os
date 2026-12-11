import styles from "./SegmentedControl.module.css";

export type SegmentOption<Value extends string> = { count?: number; label: string; value: Value };

export function SegmentedControl<Value extends string>({ ariaLabel, onChange, options, value }: {
  ariaLabel: string;
  onChange: (value: Value) => void;
  options: Array<SegmentOption<Value>>;
  value: Value;
}) {
  return (
    <div aria-label={ariaLabel} className={styles.root} role="group">
      {options.map((option) => (
        <button
          aria-pressed={option.value === value}
          key={option.value}
          onClick={() => onChange(option.value)}
          type="button"
        >
          <span>{option.label}</span>
          {option.count !== undefined && <strong>{option.count}</strong>}
        </button>
      ))}
    </div>
  );
}
