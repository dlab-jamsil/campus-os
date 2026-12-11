import { useEffect, useMemo, useState } from "react";
import type { LearningProgram } from "../../entities/models";
import type { LearningProgress } from "../../entities/course/api/course-roadmap-mapper";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { studentStageLinks, StudentStageRoadmap, unassignedRoadmapMessage } from "./StudentStageRoadmap";
import styles from "./StudentLearningProgressPanel.module.css";

type Props = {
  availablePrograms?: LearningProgram[];
  stageLinks?: ReturnType<typeof studentStageLinks>;
  canUpdate: boolean; commandError: Error | null; displayName: string; error: Error | null;
  isLoading: boolean; isPending: boolean; onRetry: () => void; onUpdate: (stageId: string) => Promise<void>;
  progress: LearningProgress | null;
};

export function StudentLearningProgressPanel({ stageLinks, availablePrograms = [], canUpdate, commandError, displayName, error, isLoading, isPending, onRetry, onUpdate, progress }: Props) {
  const choices = canUpdate && availablePrograms.length > 0 ? availablePrograms : progress?.programs ?? [];
  const currentProgramId = useMemo(() => choices.find((program) => program.tracks.some((track) => track.items.some((stage) => stage.id === progress?.currentStage?.id)))?.id ?? progress?.programs[0]?.id ?? choices[0]?.id ?? "", [choices, progress?.currentStage?.id, progress?.programs]);
  const [selectedProgramId, setSelectedProgramId] = useState(currentProgramId);
  useEffect(() => {
    setSelectedProgramId(currentProgramId);
  }, [currentProgramId, progress?.currentStage?.id, progress?.studentId]);
  const statusByStage = useMemo(() => new Map(progress?.programs.flatMap((program) => program.tracks.flatMap((track) => track.items.map((stage) => [stage.id, stage.status] as const))) ?? []), [progress?.programs]);
  const selectedProgram = choices.find((program) => program.id === selectedProgramId) ?? null;
  const displayedPrograms = canUpdate
    ? selectedProgram ? [{ ...selectedProgram, tracks: selectedProgram.tracks.map((track) => ({ ...track, items: track.items.map((stage) => ({ ...stage, status: stage.id === progress?.currentStage?.id ? "CURRENT" as const : statusByStage.get(stage.id) ?? "UPCOMING" as const })) })) }] : []
    : progress?.programs ?? [];

  return <article className={`section-panel ${styles.panel}`}>
    <div className={styles.heading}><div><h3>{displayName} 학습 로드맵</h3><span>{canUpdate ? "로드맵을 고른 뒤 현재 수업을 선택하면 이 학생의 과정이 전환됩니다." : "현재 수강 중인 과정과 지나온 수업을 확인합니다."}</span></div></div>
    {canUpdate && choices.length > 0 && <div className={styles.picker}><span>편집할 로드맵</span><div aria-label="학생 로드맵" role="group">{choices.map((program) => <button className="selected-row" aria-current={program.id === selectedProgramId ? "true" : undefined} disabled={isLoading || isPending} key={program.id} onClick={() => setSelectedProgramId(program.id)} type="button"><strong>{program.name}</strong><small>{program.tracks.length}개 트랙</small></button>)}</div></div>}
    <AsyncStateNotice error={error ?? commandError} isLoading={isLoading} isPending={isPending} />
    {error && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}
    {!error && !isLoading && progress && displayedPrograms.length === 0 && <div className="empty-state">{canUpdate ? "선택할 수 있는 로드맵이 없습니다." : unassignedRoadmapMessage}</div>}
    {!isLoading && progress && displayedPrograms.length > 0 && <StudentStageRoadmap stageLinks={stageLinks} canUpdate={canUpdate} isPending={isPending} onUpdate={onUpdate} programs={displayedPrograms} />}
  </article>;
}
