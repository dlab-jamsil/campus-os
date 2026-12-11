import { LevelUpProgress } from "./LevelUpProgress";
import type { CSSProperties, ReactNode } from "react";
import type { CurriculumBoard, CurriculumPlacementState, CurriculumPlacement } from "../../entities/curriculum/models";
import { buildPositionLine, type PositionStationState } from "../../entities/curriculum/position-line";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./CurriculumPositionLine.module.css";

type Query<T> = { data: T | null; error: Error | null; isLoading: boolean; retry: () => void };
const stateLabel: Record<PositionStationState, string> = { done: "완료", current: "지금", next: "다음", later: "이후" };

/**
 * s-home 내 커리큘럼: 게시된 보드와 본인 배치로 만든 선형 위치.
 * 게시본이 없으면(404) 기존 학습 경로를 그대로 보여 주고, 미배치는 성공처럼 꾸미지 않는다.
 */
export function CurriculumPositionLine({ board, placement, fallback, onOpenCurriculum }: { board: Query<CurriculumBoard>; placement: Query<CurriculumPlacementState & Pick<CurriculumPlacement, "levelUp">>; fallback: ReactNode; onOpenCurriculum: () => void }) {
  const loading = board.isLoading || (placement.isLoading && !placement.data);
  const error = board.error ?? placement.error;
  const line = board.data && placement.data ? buildPositionLine(board.data, placement.data) : null;
  const unpublished = !loading && !board.error && board.data === null;
  return <article className={`section-panel ${styles.panel}`} aria-labelledby="student-position-heading">
    <header className={styles.header}><h2 id="student-position-heading">내 커리큘럼</h2>{!unpublished && <button className={styles.textLink} onClick={onOpenCurriculum} type="button">커리큘럼 전체 보기</button>}</header>
    {loading ? <LoadingSkeleton label="내 커리큘럼 위치를 불러오는 중" rows={2} />
      : error ? <div className={styles.state} role="alert"><p>커리큘럼 위치를 불러오지 못했습니다.</p><button className="ghost-button" onClick={() => { if (board.error) board.retry(); if (placement.error) placement.retry(); }} type="button">다시 불러오기</button></div>
      : unpublished ? fallback
      : !line ? <p className={styles.empty}>아직 커리큘럼 위치가 정해지지 않았습니다. 선생님이 배치하면 여기에 표시됩니다.</p>
      : <>
        <p className={styles.summary}><strong>{line.current.title}</strong>{line.stageName ? <span>{line.stageName} 단계</span> : line.current.subtitle && <span>{line.current.subtitle}</span>}</p>
        <ol className={styles.line} aria-label="학습 위치" style={{ "--stations": line.stations.length } as CSSProperties}>
          {line.stations.map(station => <li key={station.key} data-state={station.state} aria-current={station.state === "current" ? "step" : undefined}>
            <span className={styles.dot} aria-hidden="true" />
            <span className={styles.label}>{station.label}</span>
            <span className={styles.stateText}>{stateLabel[station.state]}</span>
          </li>)}
        </ol>
        {placement.data?.levelUp && board.data ? <LevelUpProgress value={placement.data.levelUp} board={board.data} /> : <p className={styles.caption}>{line.next ? `다음 과정은 ${line.next.title}입니다.` : "다음 과정은 선생님과 함께 정합니다."}{line.branches ? " 이후 갈래는 커리큘럼 전체 보기에서 확인할 수 있습니다." : ""}</p>}
      </>}
  </article>;
}
