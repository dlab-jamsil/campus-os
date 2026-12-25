import { lazyWithRetry } from "../../../shared/lib/lazy-with-retry";

/** The studio editor bundle loads only when an editor opens a classroom studio tab. */
export const ClassroomStudio = lazyWithRetry(() => import("./ClassroomStudio"));
