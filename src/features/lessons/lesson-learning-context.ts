import { createContext } from "react";
import type { LessonAnswer, LessonLearningAccess } from "../../entities/lesson/learning";
export const LessonLearningContext = createContext<{ access?: LessonLearningAccess; isStudent: boolean; drafts?: Record<string, string>; updateDraft?: (key: string, value: string | null) => void; answers?: LessonAnswer[]; onAnswered?: () => Promise<void> }>({ isStudent: false });
