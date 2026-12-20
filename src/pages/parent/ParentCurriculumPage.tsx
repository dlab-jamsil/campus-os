import { currentNodes } from "../../entities/curriculum/current-nodes";
import { useState } from "react";
import type { CurriculumNodeId } from "../../entities/curriculum/models";
import type { ParentBoard, ParentResource } from "../../entities/parent/view-state";
import { CurriculumBoard } from "../../features/curriculum-board/CurriculumBoard";
import { CurriculumDetail } from "../../features/curriculum-board/CurriculumDetail";
import { ParentQueryState } from "../../features/parent/ParentQueryState";
import styles from "./ParentCurriculumPage.module.css";
export function ParentCurriculumPage({ query }: { query: ParentResource<ParentBoard> }) {
  const [selected, setSelected] = useState<{ id: CurriculumNodeId; section?: "content" | "contests" } | null>(null);
  const board = query.data?.board;
  return <div className={styles.page}><h2>우리 아이 커리큘럼</h2><p>지금 배우는 내용과 다음 과정을 살펴보세요. 수업 시간은 등록한 반을 기준으로 안내합니다.</p><ParentQueryState query={query} label="커리큘럼을" />
    {query.data && !board && <section className={styles.notice}><h3>커리큘럼을 준비하고 있어요</h3><p>학원에서 게시하면 확인할 수 있습니다.</p><button type="button" className="ghost-button" onClick={query.retry}>다시 확인</button></section>}
    {board && <>{!currentNodes(query.data?.position).length && <p className={styles.notice}>현재 과정 안내를 준비하고 있어요. 전체 과정은 아래에서 살펴볼 수 있습니다.</p>}<div className={styles.surface}><CurriculumBoard board={board} placement={query.data?.position} showTimetable={false} onOpen={(id, section) => setSelected({ id, section: section === "contests" ? "contests" : "content" })} /></div></>}
    {board && selected && <CurriculumDetail key={selected.id} board={board} nodeId={selected.id} showTimetable={false} timetable={[]} linkedContests={board.linkedContests} initialSection={selected.section} onClose={() => setSelected(null)} />}
  </div>;
}
