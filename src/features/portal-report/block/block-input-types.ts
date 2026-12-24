import type { BlockOf, EditorBlockType, ReportDocument } from "../../../entities/portal-report/block-models";
import type { ReportTemplateSection } from "../../../entities/report-template/models";

/** What every block input receives. `invalid(field)` marks a control named by a validation path. */
export type BlockInputProps<T extends EditorBlockType> = {
  block: BlockOf<T>;
  onChange: (value: BlockOf<T>["value"]) => void;
  section: ReportTemplateSection | undefined;
  document: ReportDocument;
  label: string;
  disabled: boolean;
  invalid: (field: string) => boolean;
};
