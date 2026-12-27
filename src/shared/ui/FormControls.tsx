import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import styles from "./FormControls.module.css";

const classes = (...values: Array<string | undefined>) => values.filter(Boolean).join(" ");

export function FormField({ children, className, label }: {
  children: ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <label className={classes(styles.field, className)}>
      <span>{label}</span>
      {children}
    </label>
  );
}

type TextInputType = "date" | "datetime-local" | "email" | "number" | "password" | "search" | "tel" | "text" | "time" | "url";

export function TextInput({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { ref?: Ref<HTMLInputElement>; type?: TextInputType }) {
  return <input className={classes(styles.control, className)} {...props} />;
}

export function SelectControl({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={classes(styles.control, className)} {...props}>{children}</select>;
}

export function TextareaControl({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea className={classes(styles.control, styles.textarea, className)} {...props} />;
}
