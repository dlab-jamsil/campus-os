import { Suspense, type ComponentProps } from "react";
import { lazyWithRetry } from "../../shared/lib/lazy-with-retry";
import { LessonCodeLoadBoundary } from "./LessonCodeLoadBoundary";
import type { HighlightedLessonCode as CodeHighlight } from "./LessonCodeHighlight";

const Highlight = lazyWithRetry(() => import("./LessonCodeHighlight").then(module => ({ default: module.HighlightedLessonCode })));

export function HighlightedLessonCode(props: ComponentProps<typeof CodeHighlight>) {
  const plain = <code>{props.code}</code>;
  return <LessonCodeLoadBoundary fallback={plain}><Suspense fallback={plain}><Highlight {...props} /></Suspense></LessonCodeLoadBoundary>;
}
