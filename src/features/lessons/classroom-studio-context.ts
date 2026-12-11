import { createContext } from "react";
import type { StudioApi } from "../../entities/lesson/classroom-studio";
export const ClassroomStudioContext = createContext<StudioApi | null>(null);

export const ClassroomFontSettingsContext = createContext<(() => void) | null>(null);
