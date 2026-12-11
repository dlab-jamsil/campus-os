import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { color, oneDarkHighlightStyle, oneDarkTheme } from "@codemirror/theme-one-dark";

// Preserve One Dark's syntax palette with readable comments and identifiers on its dark surface.
export const lessonCodeHighlightStyle = HighlightStyle.define(oneDarkHighlightStyle.specs.map(spec => ({
  ...spec,
  ...(spec.color === color.stone ? { color: "var(--code-comment)" }
    : spec.color === color.coral ? { color: "var(--code-identifier)" } : {}),
})));
export const lessonCodeTheme = [oneDarkTheme, syntaxHighlighting(lessonCodeHighlightStyle)];
