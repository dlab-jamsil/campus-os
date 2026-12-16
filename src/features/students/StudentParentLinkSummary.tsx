import type { StudentParentLink } from "../../entities/student/api/student-parent-link-repository";
import styles from "./StudentProfileSummary.module.css";

export type StudentParentLinkQuery = { data: StudentParentLink | null; enabled: boolean; isLoading: boolean; error: Error | null; retry: () => void };
const labels = { ACTIVE: "사용 가능", LOCKED: "잠김", EXPIRED: "만료", REVOKED: "폐기" };
const date = (value: string) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
export function StudentParentLinkSummary({ query, children }: { query: StudentParentLinkQuery; children?: import("react").ReactNode }) {
  if (!query.enabled) return null;
  return <section className={styles.parentLink} aria-label="보호자 링크"><h4>보호자 링크</h4>
    {query.isLoading ? <p role="status">링크 상태를 불러오는 중입니다.</p> : query.error ? <><p role="alert">{query.error.message}</p><button className="ghost-button" onClick={query.retry} type="button">다시 불러오기</button></> : query.data ? <dl>
      <div><dt>상태</dt><dd>{labels[query.data.status]}</dd></div>
      <div><dt>만료일</dt><dd>{date(query.data.expiresAt)}</dd></div>
      <div><dt>마지막 확인</dt><dd>{query.data.lastVerifiedAt ? date(query.data.lastVerifiedAt) : "확인 이력 없음"}</dd></div>
    </dl> : <p>발급된 보호자 링크가 없습니다.</p>}
    {children}
  </section>;
}
