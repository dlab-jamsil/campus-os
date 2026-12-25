import { Suspense, type ComponentProps } from "react";
import { lazyWithRetry } from "../../shared/lib/lazy-with-retry";
import type { ExecutableCodeBlock as CodeWorkspace } from "./LessonCodeWorkspace";
import { LessonCodeLoadBoundary } from "./LessonCodeLoadBoundary";
import styles from "./LessonContentBlocks.module.css";

const Workspace = lazyWithRetry(() => import("./LessonCodeWorkspace").then(module => ({ default: module.ExecutableCodeBlock })));

export function ExecutableCodeBlock(props: ComponentProps<typeof CodeWorkspace>) {
  const placeholderClass = `${styles.runner} ${props.fillAvailableSpace ? styles.workspaceRunner : ""}`;
  return <LessonCodeLoadBoundary fallback={
    <section className={placeholderClass} aria-label="코드 실습">
      <p className={styles.loadingStatus} role="status">코드 편집기를 불러오지 못했습니다.</p>
      <div className={styles.runnerActions}><button type="button" onClick={() => window.location.reload()}>페이지 새로고침</button></div>
    </section>
  }>
    <Suspense fallback={<section className={placeholderClass} aria-label="코드 실습"><p className={styles.loadingStatus} role="status">코드 편집기를 준비하고 있습니다…</p></section>}>
      <Workspace {...props} />
    </Suspense>
  </LessonCodeLoadBoundary>;
}
