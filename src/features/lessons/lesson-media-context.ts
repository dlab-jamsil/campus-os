import { createContext } from "react";
import type { LessonMediaLoader } from "../../entities/lesson/api/lesson-media-repository";
export const LessonMediaContext = createContext<LessonMediaLoader | undefined>(undefined);
