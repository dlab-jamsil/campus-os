import { currentNodes } from "../../entities/curriculum/current-nodes";
import { LevelUpProgress } from "./LevelUpProgress";
import { ArrowUp, ChevronRight } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { CurriculumBoard as BoardModel, CurriculumLaneId, CurriculumNodeId, CurriculumPlacementState, CurriculumPlacement } from "../../entities/curriculum/models";
import { boardPath, type BoardBox } from "./board-paths";
import styles from "./CurriculumBoard.module.css";

export type CurriculumBoardProps = {
  board: BoardModel; showTimetable?: boolean; placement?: (CurriculumPlacementState & Pick<CurriculumPlacement, "levelUp" | "enrolledNodeIds">) | null;
  onOpen: (id: CurriculumNodeId, section?: "content" | "timetable" | "contests") => void;
};
const desktopLabels: Record<CurriculumLaneId, CSSProperties> = {
  common: { gridColumn: 1, gridRow: 3 }, aistudio: { gridColumn: "2 / span 2", gridRow: 1 },
  python: { gridColumn: "2 / span 3", gridRow: 5 }, maker: { gridColumn: "5 / span 2", gridRow: 1 },
  data: { gridColumn: "4 / span 3", gridRow: 7 },
};

/** Pure view shared by authenticated students and verified guardian surfaces. */
export function CurriculumBoard({ board, placement, onOpen, showTimetable = true }: CurriculumBoardProps) {
  const root = useRef<HTMLDivElement>(null), graph = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(false);
  const [boxes, setBoxes] = useState<Record<string, BoardBox>>({});
  const marker = useId().replace(/:/g, "");
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setMobile(window.innerWidth < 1000));
    if (root.current) observer.observe(root.current); return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const measure = () => {
      const bounds = graph.current?.getBoundingClientRect(); if (!bounds) return;
      const next: Record<string, BoardBox> = {};
      graph.current?.querySelectorAll<HTMLElement>("[data-node]").forEach(element => {
        const b = element.getBoundingClientRect(); next[element.dataset.node!] = { x: b.left - bounds.left, y: b.top - bounds.top, width: b.width, height: b.height };
      });
      setBoxes(next);
    };
    const observer = new ResizeObserver(measure);
    if (graph.current) { observer.observe(graph.current); graph.current.querySelectorAll("[data-node]").forEach(node => observer.observe(node)); }
    measure(); return () => observer.disconnect();
  }, [mobile, board]);
  const ids = currentNodes(placement);
  const courses = board.content.courses.filter(course => ids.includes(course.id));
  const current = courses.find(course => course.id === placement?.currentNodeId) ?? courses[0];
  const next = board.content.courses.find(course => course.id === placement?.nextNodeId && !ids.includes(course.id));
  const label = (lane: CurriculumLaneId, style: CSSProperties) => <div className={styles.laneLabel} data-lane={lane} style={style} key={lane}><strong>{board.content.lanes[lane].name}</strong><span>{board.content.lanes[lane].desc}</span></div>;
  return <div className={styles.root} ref={root}>
    {current && <section aria-label="지금 배우는 과정" className={styles.currentSummary}>
      {courses.length > 1 ? <div className={styles.multiple}>
        <span className={styles.currentLabel}>지금 배우는 과정</span>
        <div className={styles.courseLinks}>{courses.map(course => {
          const stage = course.id === placement?.currentNodeId && placement.currentStageIndex != null ? course.stages?.[placement.currentStageIndex]?.name : undefined;
          return <button className="ghost-button" key={course.id} aria-label={`${course.title} 배우는 내용 보기`} type="button" onClick={() => onOpen(course.id)}>
            <span>{course.title}{stage && ` · ${stage}`}</span><ChevronRight size={16} aria-hidden="true" />
          </button>;
        })}</div>
      </div> : <>
      <div><span className={styles.currentLabel}>지금 배우는 과정</span><h2>{current.title}</h2><p>{current.id === placement?.currentNodeId && placement.currentStageIndex != null ? current.stages?.[placement.currentStageIndex]?.name : current.subtitle}</p></div>
      <button className="primary-button" onClick={() => onOpen(current.id)} type="button">배우는 내용 보기</button>
      </>}
      {current.id === placement?.currentNodeId && (placement.levelUp ? <LevelUpProgress currentIds={ids} value={placement.levelUp} board={board} /> : next && <p className={styles.nextSummary}>다음 과정 {next.title}{current.levelUp.length > 0 ? ` · ${current.levelUp.join(" · ")} 후` : ""}</p>)}
    </section>}
    <p className={styles.instruction}>전체 과정 흐름입니다. 과정을 누르면 배우는 내용이 열립니다.</p>
    <div aria-label="커리큘럼 연결 보드" className={styles.scroll} tabIndex={mobile ? undefined : 0}>
      <div className={styles.graph} data-mobile={mobile} ref={graph}>
        <svg className={styles.arrows} aria-hidden="true"><defs><marker id={marker} markerWidth="7" markerHeight="7" refX="8" refY="5" orient="auto" viewBox="0 0 10 10"><path d="M0 0 L10 5 L0 10 Z" /></marker></defs>
          {board.layout.arrows.map(arrow => <path className={styles.arrow} data-edge={`${arrow.from}-${arrow.to}`} data-dashed={arrow.dashed} key={`${arrow.from}-${arrow.to}`} d={boardPath(arrow, board.layout, boxes, mobile)} strokeDasharray={arrow.dashed ? "6 5" : undefined} markerEnd={`url(#${marker})`} />)}
        </svg>
        {mobile ? <>{label("common", { gridColumn: "1 / span 2", gridRow: 1 })}{board.layout.mobileLanes.map(lane => label(lane.lane, { gridColumn: lane.col, gridRow: lane.row + 1 }))}</> : Object.entries(desktopLabels).map(([lane, style]) => label(lane as CurriculumLaneId, style))}
        {board.content.courses.map(course => {
          const node = board.layout.nodes.find(item => item.id === course.id)!;
          const status = ids.includes(course.id) ? "current" : placement?.nextNodeId === course.id ? "next" : placement?.completedNodeIds.includes(course.id) ? "completed" : undefined;
          const position: CSSProperties = mobile ? { gridColumn: node.mpos[0] || "1 / span 2", gridRow: node.mpos[1] + 1 } : { gridColumn: node.col + 1, gridRow: node.row * 2 + 2 };
          return <article className={styles.card} data-node={course.id} data-lane={node.lane} data-status={status} data-wide={mobile && node.mpos[0] === 0} key={course.id} style={position}>
            <button className={styles.open} aria-label={`${course.title} 자세히 보기`} aria-current={status === "current" ? "step" : undefined} onClick={() => onOpen(course.id)} type="button">
              {status && <span className={styles.status}>{status === "current" ? "지금" : status === "next" ? "다음" : "마침"}</span>}
              <h3>{course.title}</h3>{course.subtitle && <span className={styles.subtitle}>{course.subtitle}</span>}
              <span className={styles.lines} data-course-lines>{course.lines.map((line, index) => <span key={index}>{line}</span>)}</span>
              {course.levelUp.length > 0 && <span className={styles.levelUp}><strong><ArrowUp size={12} aria-hidden="true" />레벨업 조건</strong><span>{course.levelUp.join(" · ")}</span></span>}
              <ChevronRight className={styles.chevron} size={16} aria-hidden="true" />
            </button>
            {!mobile && <div className={styles.cardActions}>{showTimetable && <button aria-label={`${course.title} 시간표`} onClick={() => onOpen(course.id, "timetable")} type="button">시간표</button>}<button aria-label={`${course.title} 연계 대회`} onClick={() => onOpen(course.id, "contests")} type="button">대회</button></div>}
          </article>;
        })}
        {board.layout.arrows.filter(a => a.label).map(arrow => <p className={styles.connectionNote} key={`${arrow.from}-${arrow.to}`} style={mobile ? { gridColumn: 1, gridRow: 6 } : { gridColumn: "4", gridRow: 2 }}>{arrow.label}</p>)}
        {!mobile && <p className={styles.footnote} style={{ gridColumn: "1 / span 3", gridRow: 6 }}>{board.content.footnote}</p>}
      </div>
    </div>
    {mobile && <p className={styles.footnote}>{board.content.footnote}</p>}
  </div>;
}
