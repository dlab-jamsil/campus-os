import { ChevronRight } from "lucide-react";
import type { StudentDashboard } from "../../entities/dashboard/api/dashboard-repository";
import type { LearningProgram, RoadmapGroup } from "../../entities/models";
import styles from "./StudentStageRoadmap.module.css";

export const unassignedRoadmapMessage = "아직 배정된 학습 단계가 없습니다. 선생님이 로드맵을 연결하면 여기에 표시됩니다.";

const statusLabel = { COMPLETED: "수강함", CURRENT: "수강 중", UPCOMING: "예정" } as const;
type StageLink = { label: string; onOpen: () => void };

export function studentStageLinks(courses: StudentDashboard["enrolledCourses"], openBook: (collectionId: number) => void): Record<string, StageLink> {
  const links: Record<string, StageLink> = {};
  for (const course of courses) {
    const id = course.lessonCollectionId;
    if (id != null) links[course.courseId] = { label: "교안 열기", onOpen: () => openBook(id) };
  }
  return links;
}

function StageNode({ canUpdate, isPending, stage, stageLink, onUpdate }: { canUpdate: boolean; isPending: boolean; stage: RoadmapGroup["items"][number]; stageLink?: StageLink; onUpdate: (stageId: string) => Promise<void> }) {
  const status = stage.status ?? "UPCOMING";
  const content = <>
    <span className={styles.stageTop}>
      <span className={styles.status}>{statusLabel[status]}</span>
      {stageLink && <span className={styles.bookAction}>{stageLink.label}<ChevronRight aria-hidden="true" size={14} /></span>}
    </span>
    <strong>{stage.courseName}</strong>
    {stage.detail && <small>{stage.detail}</small>}
  </>;
  if (stageLink) return <button aria-current={status === "CURRENT" ? "step" : undefined} aria-label={`${stage.courseName}${stage.detail ? ` ${stage.detail}` : ""} ${stageLink.label}`} className={styles.stage} data-status={status} onClick={stageLink.onOpen} type="button">{content}</button>;
  if (!canUpdate) return <article aria-current={status === "CURRENT" ? "step" : undefined} className={styles.stage} data-status={status}>{content}</article>;
  return <button aria-current={status === "CURRENT" ? "step" : undefined} className={styles.stage} data-status={status} disabled={isPending || status === "CURRENT"} onClick={() => void onUpdate(stage.id).catch(() => undefined)} type="button">{content}</button>;
}

export function StudentStageRoadmap({ canUpdate = false, isPending = false, onUpdate = async () => undefined, programs, stageLinks = {} }: { canUpdate?: boolean; isPending?: boolean; onUpdate?: (stageId: string) => Promise<void>; programs: LearningProgram[]; stageLinks?: Record<string, StageLink> }) {
  return <div className={styles.programs}>{programs.map((program) => <section className={styles.program} key={program.id}>
    <header><div><strong>{program.name}</strong><span>{program.description}</span></div><small>{program.tracks.length}개 트랙</small></header>
    <div className={styles.tracks}>{program.tracks.map((track) => <section className={styles.track} data-tone={track.tone} key={track.id}>
      <div className={styles.trackHeading}><strong>{track.label}</strong><span>{track.description}</span></div>
      <div className={styles.flow}>{track.items.map((stage, index) => <div className={styles.step} key={stage.id}><StageNode canUpdate={canUpdate} isPending={isPending} onUpdate={onUpdate} stage={stage} stageLink={stageLinks[stage.courseId]} />{index < track.items.length - 1 && <ChevronRight aria-hidden="true" className={styles.arrow} size={20} />}</div>)}</div>
    </section>)}</div>
  </section>)}</div>;
}
