import type { ReactNode } from "react";
import type { PortfolioWork } from "../../entities/portfolio/model";
import type { PortfolioQuery } from "../../entities/portfolio/ports";
import { PortfolioCards } from "./PortfolioCards";
import styles from "./Portfolio.module.css";
/** Used by student home and available for the profile owner to compose. */
export function StudentProfilePortfolio({ query, onOpen, onCreate, onViewAll, compact = false, createLabel = "프로젝트 올리기", title = "나의 포트폴리오", summary, toolbar, works, emptyFiltered }: { query: PortfolioQuery; onOpen: (work: PortfolioWork) => void; onCreate?: () => void; onViewAll?: () => void; compact?: boolean; createLabel?: string; title?: string;
  /** 머리 아래 건수 요약, 필터, 필터 결과와 결과가 없을 때의 안내. 학생 포트폴리오 화면만 넘긴다. */
  summary?: ReactNode; toolbar?: ReactNode; works?: PortfolioWork[]; emptyFiltered?: ReactNode }) {
  const visible = works ?? query.data.items;
  return <section className={styles.panel}><header className={styles.header}><div className={styles.heading}><h2>{title}</h2>{!query.isLoading && !query.error && summary}</div><div className={styles.actions}>{onViewAll && <button className="ghost-button" type="button" onClick={onViewAll}>전체 보기</button>}{onCreate && <button className="primary-button" type="button" onClick={onCreate}>{createLabel}</button>}</div></header>
    {query.isLoading ? <p role="status">작품을 불러오는 중이에요.</p> : query.error ? <div role="alert"><p>{query.error.message}</p><button className="ghost-button" type="button" onClick={query.retry}>다시 불러오기</button></div> : query.data.items.length ? <>{toolbar}{visible.length ? <PortfolioCards works={compact ? visible.slice(0, 3) : visible} onOpen={onOpen} /> : emptyFiltered}</> : <p>아직 등록한 작품이 없어요. 수업에서 만든 첫 작품을 올려 보세요.</p>}
  </section>;
}
