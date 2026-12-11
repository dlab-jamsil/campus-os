import type { ParentWork } from "../../entities/parent/models";
import type { ParentPageResource } from "../../entities/parent/view-state";
import { ParentPagination, ParentQueryState } from "../../features/parent/ParentQueryState";
import { ParentWorkCard } from "../../features/parent/ParentWorkCard";
import styles from "./ParentWorksPage.module.css";
export function ParentWorksPage({ query, timezone }: { query: ParentPageResource<ParentWork>; timezone: string }) {
  const works = query.data?.items ?? [];
  // The approved projection orders featured works first, then newest publication.
  // Only the first server page can represent the student's latest/featured work.
  const highlight = query.page === 0 ? works[0] : undefined;
  const groups = new Map<string, ParentWork[]>();
  for (const work of works) {
    if (work.id === highlight?.id) continue;
    groups.set(work.courseId, [...(groups.get(work.courseId) ?? []), work]);
  }
  return <div className={styles.page}>
    <h2>아이의 포트폴리오</h2>
    <p>선생님이 확인하고 공개한 작품입니다.</p>
    <ParentQueryState query={query} label="작품을" />
    {query.data && <>
      {works.length === 0 ? <div className={styles.empty}><h3>공유된 작품이 아직 없어요</h3><p>아이의 작품을 확인해 공개하면 이곳에 모입니다.</p></div> : <>
        <p className={styles.count}>작품 {query.data.total}개{query.data.total > query.data.size && " · 과정별로 이 페이지의 작품을 모았어요."}</p>
        {highlight && <section aria-label={highlight.featured ? "대표 작품" : "최근 공개 작품"} className={styles.highlight}>
          <ParentWorkCard work={highlight} timezone={timezone} onRefresh={query.retry} highlightLabel={highlight.featured ? "대표 작품" : "최근 공개 작품"} />
        </section>}
        {Array.from(groups, ([courseId, courseWorks]) => <section key={courseId} className={styles.group} aria-labelledby={`work-course-${courseId}`}>
          <h3 id={`work-course-${courseId}`}>{courseWorks[0].courseName}</h3>
          <div>{courseWorks.map(work => <ParentWorkCard key={work.id} highlightLabel={null} work={work} timezone={timezone} onRefresh={query.retry} />)}</div>
        </section>)}
      </>}
      <ParentPagination query={query} />
    </>}
  </div>;
}
