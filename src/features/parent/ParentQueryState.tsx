import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { ParentPageResource, ParentResource } from "../../entities/parent/view-state";
import { isApiError } from "../../shared/api/api-error";
import styles from "./ParentRecords.module.css";
export function ParentQueryState<T>({ query, label }: { query: ParentResource<T>; label: string }) {
  if (query.isLoading && !query.data) return <p role="status">{label} 불러오는 중입니다.</p>;
  if (!query.error) return null;
  return <div className={styles.notice} role="alert"><p>{isApiError(query.error) && query.error.status === 429 ? "요청이 많아요. 잠시 후 다시 시도해 주세요." : `${label} 불러오지 못했어요. 연결 상태를 확인해 주세요.`}</p><button type="button" className="ghost-button" disabled={query.isLoading} onClick={query.retry}>{query.isLoading ? "불러오는 중" : "다시 불러오기"}</button></div>;
}
export function ParentPagination<T>({ query }: { query: ParentPageResource<T> }) {
  if (!query.data || query.data.total <= query.data.size) return null;
  return <nav className={styles.pagination} aria-label="기록 페이지"><IconButton label="이전" type="button" disabled={query.isLoading || query.page === 0} onClick={() => query.setPage(query.page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton><span>{query.page + 1} / {Math.ceil(query.data.total / query.data.size)}</span><IconButton label="다음" type="button" disabled={query.isLoading || (query.page + 1) * query.data.size >= query.data.total} onClick={() => query.setPage(query.page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton></nav>;
}
