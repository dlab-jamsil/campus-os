import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Only completed menu navigation starts at the new heading; tabs and history keep their context. */
export function usePageArrival() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const previousPath = useRef(pathname);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const changed = previousPath.current !== pathname;
    previousPath.current = pathname;
    if (!changed || navigationType !== "PUSH" || !heading.current) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    heading.current.focus({ preventScroll: true });
  }, [pathname, navigationType]);
  return heading;
}
