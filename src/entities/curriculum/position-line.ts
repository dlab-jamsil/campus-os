import type { CurriculumBoard, CurriculumCourse, CurriculumNodeId, CurriculumPlacementState } from "./models";

export type PositionStationState = "done" | "current" | "next" | "later";
export type PositionStation = { key: string; nodeId: CurriculumNodeId; label: string; state: PositionStationState };
export type PositionLine = {
  current: CurriculumCourse;
  stageName: string | null;
  next: CurriculumCourse | null;
  stations: PositionStation[];
  /** 다음 과정 뒤 갈래가 나뉘어 선을 멈췄는지. 갈래는 전체 커리큘럼에서 본다. */
  branches: boolean;
};

/** 이 과정 뒤 이어지는 과정이 하나뿐일 때만 그 과정을 돌려준다. 점선(선택 경로)은 따르지 않는다. */
const onlyFollowing = (board: CurriculumBoard, nodeId: CurriculumNodeId) => {
  const targets = board.layout.arrows.filter(arrow => arrow.from === nodeId && !arrow.dashed).map(arrow => arrow.to);
  return { next: targets.length === 1 ? targets[0] : null, branches: targets.length > 1 };
};

/**
 * 학생 홈의 선형 학습 위치. 완료 과정 → 현재 과정(단계가 있으면 단계별) → 다음 과정 → 갈래 전까지의 이후 과정.
 * 배치(BE #381)의 현재/다음/완료만 근거로 하며, 다음 과정이 비어 있으면 단일 실선 연결일 때만 잇는다.
 */
export function buildPositionLine(board: CurriculumBoard, placement: CurriculumPlacementState, laterLimit = 2): PositionLine | null {
  const courses = new Map(board.content.courses.map(course => [course.id, course]));
  const current = placement.currentNodeId ? courses.get(placement.currentNodeId) : undefined;
  if (!current) return null;
  const order = new Map(board.layout.nodes.map(node => [node.id, node.col * 100 + node.row]));
  const stations: PositionStation[] = [...new Set(placement.completedNodeIds)]
    .filter(id => id !== current.id && courses.has(id))
    .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    .map(id => ({ key: id, nodeId: id, label: courses.get(id)!.title, state: "done" }));
  const stages = current.stages ?? [];
  const stageIndex = placement.currentStageIndex;
  const stageName = stageIndex != null ? stages[stageIndex]?.name ?? null : null;
  if (stages.length > 1 && stageName) {
    stages.forEach((stage, index) => stations.push({ key: `${current.id}:${index}`, nodeId: current.id, label: `${current.title} ${stage.name}`, state: index < stageIndex! ? "done" : index === stageIndex ? "current" : "later" }));
  } else stations.push({ key: current.id, nodeId: current.id, label: current.title, state: "current" });
  const following = onlyFollowing(board, current.id);
  const nextId = placement.nextNodeId ?? following.next;
  const next = nextId ? courses.get(nextId) ?? null : null;
  let branches = !next && following.branches;
  if (next) {
    stations.push({ key: next.id, nodeId: next.id, label: next.title, state: "next" });
    const seen = new Set<CurriculumNodeId>([current.id, next.id, ...placement.completedNodeIds]);
    let cursor: CurriculumNodeId = next.id;
    for (let count = 0; count < laterLimit; count++) {
      const step = onlyFollowing(board, cursor);
      if (!step.next || seen.has(step.next)) { branches = step.branches; break; }
      const course = courses.get(step.next); if (!course) break;
      stations.push({ key: course.id, nodeId: course.id, label: course.title, state: "later" });
      seen.add(course.id); cursor = course.id;
    }
  }
  return { current, stageName, next, stations, branches };
}
