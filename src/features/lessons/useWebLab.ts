import { useEffect, useRef, useState } from "react";
import type { LabEvent, LabReply, LabView, WebExample } from "./web-lab";

function validated(view: LabView, initial: WebExample): LabView {
  if (!Array.isArray(view.controls) || typeof view.message !== "string") throw Error();
  const controls = initial.controls.map((node, i) => {
    const { textContent, value, style } = view.controls[i];
    if (typeof textContent !== "string" || typeof value !== "string") throw Error();
    const safe: Record<string, string> = {};
    for (const key of ["color", "backgroundColor", "padding", "border", "borderRadius", "fontSize"]) {
      const v = style?.[key];
      const color = /^(?:[a-z]{1,24}|#[\da-f]{3,8})$/i;
      const pattern = key === "color" || key === "backgroundColor" ? color
        : key === "border" ? /^\dpx (solid|dotted|dashed) [a-z]{1,24}$/i : /^\d{1,2}px$/;
      if (typeof v === "string" && pattern.test(v)) safe[key] = v;
    }
    return { ...node, textContent: textContent.slice(0, 2048), value: value.slice(0, 512), style: safe };
  });
  return { controls, message: view.message.slice(0, 1024), focus: Number.isInteger(view.focus) ? view.focus : -1,
    wait: Number.isFinite(view.wait) ? Math.min(60000, Math.max(80, view.wait!)) : null };
}

export function useWebLab(example: WebExample, code: string, active: boolean, revision: number, answers: string[]) {
  const [view, setView] = useState<LabView>();
  const [error, setError] = useState("");
  const send = useRef<(event: LabEvent) => void>(() => {});
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    setError("");
    setView(undefined);
    if (!active || !code.trim()) return;
    if (code.length > 32000) { setError("코드를 32,000자 이내로 줄여 주세요."); return; }
    let worker: Worker | undefined;
    let closed = false, busy = false, userAction = false;
    let timer: number, watchdog: number;
    const queue: LabEvent[] = [];
    const close = () => {
      closed = true;
      clearTimeout(timer);
      clearTimeout(watchdog);
      worker?.terminate();
      send.current = () => {};
    };
    const fail = (message: string) => {
      if (closed) return;
      close();
      setError(message);
      setView(undefined);
    };
    const dispatch = (event: LabEvent & { start?: WebExample }) => {
      if (closed) return;
      clearTimeout(timer);
      if (busy) {
        if (queue.length < 32) queue.push(event);
        return;
      }
      userAction = event.index !== undefined;
      busy = true;
      watchdog = window.setTimeout(() => fail("실행 시간이 길어 중지했어요. 코드를 확인하세요."), event.start ? 6000 : 1000);
      worker?.postMessage(event);
    };
    timer = window.setTimeout(() => {
      const unavailable = () => fail("웹 실습을 불러오지 못했어요. 다시 시작해 주세요.");
      try {
        worker = new Worker(new URL("./web-lab.worker.ts", import.meta.url), { type: "module" });
        worker.onerror = unavailable;
        worker.onmessageerror = unavailable;
        worker.onmessage = ({ data }: MessageEvent<LabReply>) => {
          if (closed) return;
          clearTimeout(watchdog);
          busy = false;
          if ("error" in data) return fail(data.error);
          try {
            const next = validated(data.view, example);
            if (!queue.length) next.controls.forEach((node, i) => {
              const field = inputs.current[i];
              if (field && field.value !== node.value) field.value = node.value;
            });
            setView(next);
            if (userAction && !queue.length) inputs.current[next.focus]?.focus({ preventScroll: true });
            if (queue.length) dispatch(queue.shift()!);
            else if (next.wait !== null) timer = window.setTimeout(() => dispatch({}), next.wait);
          } catch { fail("화면을 표시할 수 없어요. 코드를 확인하세요."); }
        };
        send.current = dispatch;
        dispatch({ start: { ...example, code }, answers });
      } catch { unavailable(); }
    }, 350);
    return close;
  }, [active, code, example, revision, answers]);
  return { view, error, inputs, interact(index: number) {
    send.current({ index, values: example.controls.map((_, i) => inputs.current[i]?.value ?? "") });
  } };
}
