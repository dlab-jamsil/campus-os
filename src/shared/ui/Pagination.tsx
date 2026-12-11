import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "./IconButton";

export function Pagination({ className = "", disabled = false, label, onPageChange, page, summary, totalPages }: {
  className?: string;
  disabled?: boolean;
  label: string;
  onPageChange: (page: number) => void;
  page: number;
  summary?: string;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={label} className={className}>
      <IconButton disabled={disabled || page === 0} label="이전 페이지" onClick={() => onPageChange(page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton>
      <span>{summary ?? `${page + 1} / ${totalPages}`}</span>
      <IconButton disabled={disabled || page + 1 >= totalPages} label="다음 페이지" onClick={() => onPageChange(page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton>
    </nav>
  );
}
