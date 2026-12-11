import type { CSSProperties } from "react";

export function MessageSuccessRing({ success, total, size = "default" }: { success: number; total: number; size?: "default" | "small" }) {
  const percent = total > 0 ? Math.round((success / total) * 100) : 0;

  return (
    <div
      aria-label={`발송 성공률 ${percent}%`}
      className={`message-success-ring ${size}`}
      style={{ "--success-rate": `${percent}%` } as CSSProperties}
      title={`${success}/${total} 성공`}
    >
      <strong>{percent}%</strong>
      <span>{success}/{total}</span>
    </div>
  );
}
