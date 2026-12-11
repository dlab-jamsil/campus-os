import type { CurriculumLayout, CurriculumSide } from "../../entities/curriculum/models";

export type BoardBox = { x: number; y: number; width: number; height: number };
const anchor = (box: BoardBox, side: CurriculumSide): [number, number] => {
  if (side === "left") return [box.x, box.y + box.height / 2];
  if (side === "right") return [box.x + box.width, box.y + box.height / 2];
  return [box.x + box.width / 2, box.y + (side === "bottom" ? box.height : 0)];
};
export function boardPath(arrow: CurriculumLayout["arrows"][number], layout: CurriculumLayout, boxes: Record<string, BoardBox>, mobile: boolean) {
  const f = boxes[arrow.from], t = boxes[arrow.to];
  if (!f || !t) return "";
  if (mobile) {
    const fromCol = layout.nodes.find(n => n.id === arrow.from)!.mpos[0];
    const toCol = layout.nodes.find(n => n.id === arrow.to)!.mpos[0];
    const rail = (b: BoardBox) => b.x + b.width * .8;
    if (!fromCol) {
      const x = f.x + f.width * (toCol === 1 ? .3 : .7), y = f.y + f.height;
      return `M ${x} ${y} V ${y + 16} H ${rail(t)} V ${t.y - 3}`;
    }
    if (fromCol === toCol) return `M ${rail(f)} ${f.y + f.height} V ${t.y - 3}`;
    const toLeft = fromCol > toCol, mid = toLeft ? (t.x + t.width + f.x) / 2 : (f.x + f.width + t.x) / 2;
    return `M ${toLeft ? f.x : f.x + f.width} ${f.y + f.height / 2} H ${mid} V ${t.y + t.height / 2} H ${toLeft ? t.x + t.width + 3 : t.x - 3}`;
  }
  const a = anchor(f, arrow.fromSide), b = anchor(t, arrow.toSide);
  const horizontalFrom = ["left", "right"].includes(arrow.fromSide), horizontalTo = ["left", "right"].includes(arrow.toSide);
  if (horizontalFrom && horizontalTo) return `M ${a} H ${(a[0] + b[0]) / 2} V ${b[1]} H ${b[0] - 3}`;
  if (!horizontalFrom && horizontalTo) return `M ${a} V ${b[1]} H ${b[0] - 3}`;
  if (!horizontalFrom && !horizontalTo) return `M ${a} V ${(a[1] + b[1]) / 2} H ${b[0]} V ${b[1] + (b[1] > a[1] ? -3 : 3)}`;
  return `M ${a} H ${b[0]} V ${b[1]}`;
}
