import { statusLabels, portfolioStatuses, type PortfolioWork } from "../../entities/portfolio/model";
import { mediaFilterLabels, portfolioFilterCounts, type PortfolioFilter, type PortfolioMediaFilter } from "../../entities/portfolio/run-guide";
import styles from "./PortfolioFilters.module.css";
import { FilterChip } from "../../shared/ui/FilterChip";

const mediaFilters: PortfolioMediaFilter[] = ["VIDEO", "IMAGE", "LINK"];

/** 작품 수와 학생이 먼저 볼 상태(확인 대기·수정 요청)를 머리에 요약한다. */
export function PortfolioSummary({ works }: { works: PortfolioWork[] }) {
  const submitted = works.filter(work => work.status === "SUBMITTED").length;
  const changes = works.filter(work => work.status === "CHANGES_REQUESTED").length;
  return <p className={styles.summary}>작품 {works.length}개{submitted > 0 && <span>확인 대기 {submitted}개</span>}{changes > 0 && <span className={styles.attention}>수정 요청 {changes}개</span>}</p>;
}

/** 상태·첨부 유형 필터. 건수는 다른 필터를 적용한 실제 전체 작품 기준이다. */
export function PortfolioFilters({ works, filter, onChange }: { works: PortfolioWork[]; filter: PortfolioFilter; onChange: (filter: PortfolioFilter) => void }) {
  const counts = portfolioFilterCounts(works, filter);
  const chip = (label: string, count: number, pressed: boolean, onClick: () => void) => <FilterChip count={count} key={label} onClick={onClick} pressed={pressed}>{label}</FilterChip>;
  return <div className={styles.filters}>
    <div aria-label="작품 상태" className={styles.group} role="group"><span className={styles.groupLabel} aria-hidden="true">상태</span>
      {chip("전체", counts.statusTotal, filter.status === null, () => onChange({ ...filter, status: null }))}
      {portfolioStatuses.filter(status => (counts.byStatus.get(status) ?? 0) > 0 || filter.status === status).map(status => chip(statusLabels[status], counts.byStatus.get(status) ?? 0, filter.status === status, () => onChange({ ...filter, status: filter.status === status ? null : status })))}
    </div>
    <div aria-label="첨부 유형" className={styles.group} role="group"><span className={styles.groupLabel} aria-hidden="true">첨부</span>
      {chip("전체", counts.mediaTotal, filter.media === null, () => onChange({ ...filter, media: null }))}
      {mediaFilters.filter(media => (counts.byMedia.get(media) ?? 0) > 0 || filter.media === media).map(media => chip(mediaFilterLabels[media], counts.byMedia.get(media) ?? 0, filter.media === media, () => onChange({ ...filter, media: filter.media === media ? null : media })))}
    </div>
  </div>;
}
