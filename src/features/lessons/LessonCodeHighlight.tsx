import { highlightTree } from "@lezer/highlight";
import { useInsertionEffect, useMemo, type ReactNode } from "react";
import { StyleModule } from "style-mod";
import type { LessonCodeLanguage } from "../../entities/models";
import { lessonCodeLanguages } from "./lesson-code-languages";
import { lessonCodeHighlightStyle } from "./lesson-code-theme";

export function HighlightedLessonCode({ code, language }: { code: string; language: LessonCodeLanguage }) {
  useInsertionEffect(() => {
    // Static examples also need the theme when no CodeMirror editor is mounted.
    if (lessonCodeHighlightStyle.module) StyleModule.mount(document, lessonCodeHighlightStyle.module);
  }, []);
  const content = useMemo(() => {
    const support = lessonCodeLanguages[language];
    if (!support) return code;
    const nodes: ReactNode[] = [];
    let position = 0;
    highlightTree(support.language.parser.parse(code), lessonCodeHighlightStyle, (from, to, className) => {
      if (from > position) nodes.push(code.slice(position, from));
      nodes.push(<span className={className} key={from}>{code.slice(from, to)}</span>);
      position = to;
    });
    if (position < code.length) nodes.push(code.slice(position));
    return nodes;
  }, [code, language]);
  return <code>{content}</code>;
}
