import { lazy, Suspense, type ComponentProps } from "react";
import { LessonCodeLoadBoundary } from "./LessonCodeLoadBoundary";
import type { HighlightedLessonCode as CodeHighlight } from "./LessonCodeHighlight";

const Highlight = lazy(() => import("./LessonCodeHighlight").then(module => ({ default: module.HighlightedLessonCode })));

export function HighlightedLessonCode(props: ComponentProps<typeof CodeHighlight>) {
  const plain = <code>{props.code}</code>;
  return <LessonCodeLoadBoundary fallback={plain}><Suspense fallback={plain}><Highlight {...props} /></Suspense></LessonCodeLoadBoundary>;
}
