import { useSearchParams } from "react-router-dom";
import type { CurriculumNodeId, CurriculumPublished } from "../../entities/curriculum/models";
import { CurriculumBoard } from "../../features/curriculum-board/CurriculumBoard";
import { CurriculumDetail } from "../../features/curriculum-board/CurriculumDetail";
import styles from "./PublicCurriculumPage.module.css";
import { brand } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";

type Props = { board: CurriculumPublished | null; isLoading: boolean; error: Error | null; onRetry?: () => void };
export function PublicCurriculumPage({ board, isLoading, error, onRetry }: Props) {
  const [params, setParams] = useSearchParams();
  const node = board?.content.courses.find(c => c.id === params.get("node"));
  const open = (id: CurriculumNodeId, section?: string) => setParams({ node: id, ...(section === "contests" ? { section } : {}) });
  return <div className={styles.page}>
    <a className={styles.skip} href="#public-curriculum">본문 바로가기</a>
    <header className={styles.header}><BrandMark className={styles.logo} /><strong>{brand.name}</strong><span>커리큘럼 안내</span></header>
    <main id="public-curriculum" className={styles.main} tabIndex={-1}>
      <div className={styles.intro}><h1>커리큘럼</h1><p>관심 있는 과정을 눌러 배우는 내용과 다음 과정의 조건을 살펴보세요.</p></div>
      {isLoading && !board && <p role="status">커리큘럼을 불러오는 중입니다.</p>}
      {error && <div className={styles.notice} role="alert"><h2>커리큘럼을 불러오지 못했어요</h2><p>{onRetry ? "연결 상태를 확인한 뒤 다시 시도해 주세요." : error.message}</p>{onRetry && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}</div>}
      {!board && !isLoading && !error && <div className={styles.notice}><h2>커리큘럼을 준비하고 있어요</h2><p>아직 공개된 커리큘럼이 없습니다. 캠퍼스에서 게시하면 이 주소로 확인할 수 있습니다.</p>{onRetry && <button className="ghost-button" type="button" onClick={onRetry}>다시 확인</button>}</div>}
      {board && <div className={styles.surface}><CurriculumBoard board={board} onOpen={open} showTimetable={false} /></div>}
      {board && node && <CurriculumDetail key={node.id} board={board} nodeId={node.id} timetable={[]} showTimetable={false} linkedContests={board.linkedContests} initialSection={params.get("section") === "contests" ? "contests" : "content"} onClose={() => setParams({})} />}
    </main>
  </div>;
}
