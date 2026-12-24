import type { ReactNode } from "react";
import type { BlockOf, EditorBlockType, ReportDocument } from "../../../entities/portal-report/block-models";
import type { ReportTemplateSection } from "../../../entities/report-template/models";

/** Ties a validation path such as `items[0].remedy` to its control: invalid state, description id and the message under it. */
export type FieldFeedback = {
  attrs: (path: string) => { "aria-invalid"?: true; "aria-describedby"?: string };
  message: (path: string) => ReactNode;
};

/** What every block input receives. */
export type BlockInputProps<T extends EditorBlockType> = {
  block: BlockOf<T>;
  onChange: (value: BlockOf<T>["value"]) => void;
  section: ReportTemplateSection | undefined;
  document: ReportDocument;
  label: string;
  disabled: boolean;
  field: FieldFeedback;
};
