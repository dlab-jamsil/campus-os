import { useCallback, useEffect, useRef } from "react";
import type { LessonLearningAccess } from "../../entities/lesson/learning";

const IDLE_MS = 30_000;
const REPORT_MS = 15_000;
const nowMs = () => Math.floor(performance.now());
const focused = () => document.visibilityState === "visible" && document.hasFocus();

export function useLessonActivity(activity: LessonLearningAccess["activity"], lessonId: string, unitId?: string) {
  const root = useRef<HTMLElement>(null);
  const record = useCallback((activeSeconds: number, explanationBlockId?: string) => {
    if (!activity || !unitId || !crypto.randomUUID) return;
    // 보조 기록의 오류로 제출이나 해설 읽기를 중단하지 않는다.
    void activity({ lessonId, unitId, eventId: crypto.randomUUID(), activeSeconds, explanationBlockId }).catch(() => {});
  }, [activity, lessonId, unitId]);
  const readGuide = useCallback(() => record(0, unitId), [record, unitId]);

  useEffect(() => {
    const element = root.current;
    if (!element || !activity || !unitId) return;
    let lastInput = 0;
    let countedUntil = 0;
    let timer: number | undefined;
    let release: (() => void) | undefined;
    let generation = 0;
    let acquiring = false;

    const flush = () => {
      const end = Math.min(nowMs(), lastInput + IDLE_MS);
      while (end - countedUntil >= 1000) {
        const seconds = Math.min(60, Math.floor((end - countedUntil) / 1000));
        countedUntil += seconds * 1000;
        record(seconds);
      }
    };
    const stop = () => {
      generation++;
      acquiring = false;
      if (timer === undefined) return;
      window.clearInterval(timer);
      timer = undefined;
      flush();
      release?.();
      release = undefined;
    };
    const start = () => {
      timer = window.setInterval(() => {
        if (!focused() || nowMs() - lastInput >= IDLE_MS) stop();
        else flush();
      }, REPORT_MS);
    };
    const interact = (event: Event) => {
      if (!event.isTrusted || !focused()) return;
      const now = nowMs();
      if (now - lastInput >= IDLE_MS) stop();
      lastInput = now;
      if (timer !== undefined || acquiring) return;
      countedUntil = now;
      if (!navigator.locks) {
        start();
        return;
      }
      // 같은 브라우저의 다른 창이 활동 중이면 대기열에 넣지 않는다.
      const current = generation;
      acquiring = true;
      void navigator.locks.request("lesson-activity", { ifAvailable: true }, lock => {
        if (generation !== current) return;
        acquiring = false;
        if (!lock || !focused()) return;
        start();
        return new Promise<void>(resolve => { release = resolve; });
      }).catch(() => { if (generation === current) acquiring = false; });
    };
    const events = ["pointerdown", "keydown", "input", "wheel", "touchmove"];
    for (const type of events) element.addEventListener(type, interact, { capture: true, passive: true });
    window.addEventListener("blur", stop);
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      for (const type of events) element.removeEventListener(type, interact, true);
      window.removeEventListener("blur", stop);
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", stop);
      stop();
    };
  }, [activity, unitId, record]);

  return { root, readGuide };
}
