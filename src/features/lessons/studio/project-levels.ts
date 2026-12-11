import type { StudioTemplate, StudioMethod } from "../../../entities/lesson/classroom-studio";
export const levels = ["입문", "기초", "중급", "도전", "고수"];
export const difficulty = (t: StudioTemplate, m: StudioMethod) =>
  Math.max(
    1,
    Math.min(
      5,
      (t.definition.base ?? 1) + { ai: 0, terminal: 1, turtle: 1, streamlit: 2, pyqt: 2, etc: 1 }[m],
    ),
  );
