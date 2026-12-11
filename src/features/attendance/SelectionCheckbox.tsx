import { useEffect, useRef } from "react";

export function SelectionCheckbox({ checked, className, disabled, indeterminate, label, onChange }: {
  checked: boolean;
  className?: string;
  disabled?: boolean;
  indeterminate?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = Boolean(indeterminate) && !checked; }, [checked, indeterminate]);
  return <input aria-label={label} checked={checked} className={className} disabled={disabled} onChange={(event) => onChange(event.target.checked)} ref={ref} type="checkbox" />;
}
