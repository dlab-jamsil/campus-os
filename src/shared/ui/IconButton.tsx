import type { ButtonHTMLAttributes, ReactNode } from "react";

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
  children: ReactNode;
  label: string;
  tone?: "neutral" | "danger" | "primary";
};

/** Compact button for familiar, contextual actions. Keep consequential actions as text buttons. */
export function IconButton({ children, className = "", label, tone = "neutral", title, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      {...props}
      aria-label={label}
      className={["icon-button", tone === "danger" ? "icon-button-danger" : tone === "primary" ? "icon-button-primary" : "", className].filter(Boolean).join(" ")}
      title={title ?? label}
      type={type}
    >
      {children}
    </button>
  );
}
