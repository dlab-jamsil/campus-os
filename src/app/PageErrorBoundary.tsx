import { Component, createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useDiscardConfirmation } from "../shared/ui/useUnsavedChanges";
import { ErrorReportCopy } from "../shared/ui/ErrorReportCopy";
import styles from "./PageErrorBoundary.module.css";

const retryKey = "campus:page-load-retry";
const HandledErrorContext = createContext<((error: unknown) => void) | null>(null);
function repeatedFailure() {
  try {
    const retry = JSON.parse(sessionStorage.getItem(retryKey) ?? "null");
    return retry?.path === window.location.pathname && Date.now() - retry.at < 600_000;
  } catch { return false; }
}

/** Mount inside the route Suspense, only after its lazy page commits. */
export function PageLoadSuccess() {
  const { pathname } = useLocation();
  useEffect(() => {
    try {
      const retry = JSON.parse(sessionStorage.getItem(retryKey) ?? "null");
      if (retry?.path === pathname) sessionStorage.removeItem(retryKey);
    } catch { /* Recovery must also work when storage is unavailable. */ }
  }, [pathname]);
  return null;
}

export function isPageLoadError(error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return /ChunkLoadError|Loading chunk .+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Expected a JavaScript.+module script|Unexpected token ['"]?</i.test(message);
}

function PageErrorNotice({ error, fromBoundary = false }: { error: unknown; fromBoundary?: boolean }) {
  const markHandled = useContext(HandledErrorContext);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const { confirmDiscard } = useDiscardConfirmation();
  const loadingFailed = isPageLoadError(error);
  const [repeated] = useState(repeatedFailure);
  useEffect(() => heading.current?.focus(), []);
  useLayoutEffect(() => { if (fromBoundary) markHandled?.(error); }, [error, fromBoundary, markHandled]);
  const reload = () => confirmDiscard(() => {
    if (loadingFailed) {
      try { sessionStorage.setItem(retryKey, JSON.stringify({ path: window.location.pathname, at: Date.now() })); } catch { /* Storage may be disabled; reload remains explicit. */ }
    }
    window.location.reload();
  });

  return <section className={styles.notice} role="alert" aria-labelledby={titleId}>
    <h2 id={titleId} ref={heading} tabIndex={-1}>{loadingFailed ? "화면을 불러오지 못했어요" : "화면을 표시하지 못했어요"}</h2>
    <p>{loadingFailed ? repeated ? "새로고침한 뒤에도 화면을 불러오지 못했어요. 인터넷 연결을 확인하고, 문제가 계속되면 관리자에게 알려 주세요." : "새 버전이 배포되었거나 연결이 잠시 끊겼을 수 있어요. 새로고침해 화면을 다시 불러와 주세요." : "새로고침한 뒤에도 문제가 계속되면 관리자에게 알려 주세요."}</p>
    <div className={styles.actions}>
      <button className="primary-button" onClick={reload} type="button">새로고침</button>
      <ErrorReportCopy error={error} />
    </div>
  </section>;
}

/** Vite also reports imports started by event handlers, outside React rendering.
 * Keep editors mounted so their draft guards still protect an explicit reload. */
export function PageLoadRecovery({ children }: { children: ReactNode }) {
  const [error, setError] = useState<unknown>(null);
  const handled = useRef<unknown>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const markHandled = useRef((cause: unknown) => {
    handled.current = cause;
    clearTimeout(pending.current);
    setError(null);
  }).current;
  useEffect(() => {
    const failed = (event: Event) => {
      const payload = (event as Event & { payload?: unknown }).payload;
      if (payload !== handled.current && isPageLoadError(payload)) {
        clearTimeout(pending.current);
        // Let a lazy render commit its inline boundary before showing a global notice.
        pending.current = setTimeout(() => { if (payload !== handled.current) setError(payload); }, 500);
      }
    };
    window.addEventListener("vite:preloadError", failed);
    return () => { window.removeEventListener("vite:preloadError", failed); clearTimeout(pending.current); };
  }, []);
  return <HandledErrorContext.Provider value={markHandled}>{children}{error ? <PageErrorNotice error={error} /> : null}</HandledErrorContext.Provider>;
}

/** Keep the app shell and its data stores mounted when a lazy page cannot load. */
export class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; error: unknown }> {
  state = { failed: false, error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }

  render() {
    return this.state.failed ? <PageErrorNotice error={this.state.error} fromBoundary /> : this.props.children;
  }
}
