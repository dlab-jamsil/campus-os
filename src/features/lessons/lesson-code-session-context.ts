import { createContext } from "react";
import type { IssueCodeSession } from "../../entities/lesson/code-session";
export const LessonCodeSessionContext = createContext<IssueCodeSession | null>(null);
