import type { CurriculumNodeId } from "./models";

type Position = { currentNodeId: CurriculumNodeId | null; enrolledNodeIds?: CurriculumNodeId[] };

export function currentNodes(position?: Position | null): CurriculumNodeId[] {
  const primary = position?.currentNodeId;
  return [...new Set([...(primary ? [primary] : []), ...(position?.enrolledNodeIds ?? [])])];
}
