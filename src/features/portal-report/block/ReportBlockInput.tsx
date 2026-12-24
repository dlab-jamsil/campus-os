import type { BlockOf, EditorBlock, EditorBlockType, ReportDocument } from "../../../entities/portal-report/block-models";
import type { ReportTemplateSection } from "../../../entities/report-template/models";
import { AchievementsBlock } from "./AchievementsBlock";
import type { BlockInputProps } from "./block-input-types";
import { NoteListBlock } from "./NoteListBlock";
import { GoalScoresBlock, MetricsBlock } from "./ScoreBlocks";
import { AttendanceBlock, GoalListBlock, TextBlockInput } from "./SimpleBlockInputs";
import styles from "./ReportBlockInputs.module.css";

type Props = { block: EditorBlock; section: ReportTemplateSection | undefined; document: ReportDocument; label: string; disabled: boolean; invalid: (field: string) => boolean; onChange: (block: EditorBlock) => void };

/** Picks the input for a block type. Unknown types stay untouched and are sent back as received. */
export function ReportBlockInput({ block, onChange, ...rest }: Props) {
  const props = <T extends EditorBlockType>(typed: BlockOf<T>): BlockInputProps<T> => ({ ...rest, block: typed, onChange: value => onChange({ ...typed, value } as EditorBlock) });
  switch (block.type) {
    case "TEXT": case "INTERNAL_NOTE": case "CLASS_INTRO": return <TextBlockInput {...props<"TEXT" | "INTERNAL_NOTE" | "CLASS_INTRO">(block)} />;
    case "GOAL_LIST": return <GoalListBlock {...props(block)} />;
    case "GOAL_SCORES": return <GoalScoresBlock {...props(block)} />;
    case "METRICS": return <MetricsBlock {...props(block)} />;
    case "STRENGTHS": return <NoteListBlock {...props(block)} />;
    case "IMPROVEMENTS": return <NoteListBlock {...props(block)} />;
    case "ACHIEVEMENTS": return <AchievementsBlock {...props(block)} />;
    case "ATTENDANCE": return <AttendanceBlock {...props(block)} />;
    case "UNKNOWN": return <p className={styles.meta}>이 섹션은 앱을 새로 고친 뒤 볼 수 있습니다. 저장해도 내용은 그대로 남아요.</p>;
  }
}
