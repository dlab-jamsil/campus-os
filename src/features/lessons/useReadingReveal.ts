import { useLayoutEffect, useRef, useState } from "react";

function seen(key?: string) {
  try { return !!key && localStorage.getItem(key) === "seen"; }
  catch { return false; }
}

export function useReadingReveal(wait: boolean, key?: string) {
  const paper = useRef<HTMLElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"reading" | "immediate" | "expanded">(
    () => wait && !seen(key) ? "reading" : "immediate",
  );
  const waiting = wait && mode === "reading";
  useLayoutEffect(() => {
    const node = paper.current;
    const marker = end.current;
    if (!waiting || !node || !marker) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || !node.isConnected || !node.clientHeight) return;
      setMode(node.scrollTop > 0 ? "expanded" : "immediate");
      try { if (key) localStorage.setItem(key, "seen"); } catch { /* 이번 방문에만 적용 */ }
    }, { root: node });
    observer.observe(marker);
    return () => observer.disconnect();
  }, [waiting, key]);

  useLayoutEffect(() => {
    const node = paper.current;
    const panes = node?.parentElement;
    if (!node || !panes || mode !== "expanded") return;
    // 분할 후 줄바꿈이 바뀌어도 마지막 문단을 유지한다.
    if (window.matchMedia("(min-width: 901px)").matches) node.scrollTop = node.scrollHeight;
    else panes.scrollTop = Math.max(0, node.offsetHeight - panes.clientHeight + 80);
  }, [mode]);
  return { paper, end, waiting, expanded: mode === "expanded" };
}
