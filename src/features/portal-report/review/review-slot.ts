import type { ReactNode } from "react";
import type { PortalReport } from "../../../entities/portal-report/models";

export type ReviewSlotContext = {
  report: PortalReport;
  dirty: boolean;
  disabled: boolean;
  /** Locks the editor's inputs, save and publish while a review command and its reload run. */
  lock: (pending: boolean) => void;
  adopt: (latest: PortalReport | null, tone: "notice" | "error", message: string) => void;
};
/** Lets an editor place review actions in its footer and the status history near its title without owning review requests. */
export type ReviewSlot = (context: ReviewSlotContext) => { actions: ReactNode; history: ReactNode };
