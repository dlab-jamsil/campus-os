import type { LessonCodeRunInput } from "../models";
export type LessonCodeSessionInput = LessonCodeRunInput & { gui: boolean; screen: [number, number] };
export type LessonCodeSessionTicket = { ticket: string; websocketPath: string; expiresInSeconds: number };
export type IssueCodeSession = (input: LessonCodeSessionInput) => Promise<LessonCodeSessionTicket>;
