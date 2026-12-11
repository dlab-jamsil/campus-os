import { useLayoutEffect, useRef, useState } from "react";

const GAP = 2;

/**
 * 툴바 도구 너비를 한 번 재고, 줄 폭이 바뀔 때마다 한 줄에 들어가는 도구 수를 다시 셉니다.
 * 넘치는 도구는 호출하는 쪽이 ⋯ 뒤로 접습니다. 처음 렌더링에서는 모든 도구를 보여야 잴 수 있습니다.
 */
export function useToolbarFit(count: number, { selector = ":scope > *", moreWidth = 40, alwaysMore = false } = {}) {
  const row = useRef<HTMLDivElement>(null);
  const widths = useRef<number[]>([]);
  const [fit, setFit] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = row.current;
    if (!element) return;
    const compute = () => {
      if (widths.current.length !== count) {
        const tools = [...element.querySelectorAll<HTMLElement>(selector)].slice(0, count);
        if (tools.length < count) return;
        widths.current = tools.map((tool) => tool.getBoundingClientRect().width);
      }
      const style = getComputedStyle(element);
      const available = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const total = widths.current.reduce((sum, width) => sum + width + GAP, -GAP);
      if (!alwaysMore && total <= available) return setFit(count);
      let used = moreWidth, next = 0;
      while (next < count && used + GAP + widths.current[next] <= available) used += GAP + widths.current[next++];
      setFit(next);
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(element);
    return () => observer.disconnect();
  }, [count, selector, moreWidth, alwaysMore]);
  return { row, fit };
}
