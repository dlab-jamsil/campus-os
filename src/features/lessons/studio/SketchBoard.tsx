import { useEffect, useRef } from "react";
import type { WorkPlan } from "../../../entities/lesson/classroom-studio";
import paint from "./sketch/paint.js?raw";
import connect from "./sketch/connect.js?raw";
import css from "./sketch/paint.css?raw";
import styles from "./Studio.module.css";

const documentText = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'"><style>${css}</style><div id="tools"></div><output></output><div id="numbers" aria-label="그림에 붙일 기능 번호"></div><div class="sketch-box"><div class="sk-zoom"><div class="sk-stage" id="skStage"><canvas id="sketch" width="900" height="636" aria-label="스케치 그림판"></canvas><div class="sk-layer" id="skLayer"></div></div></div></div><script>${paint}\n${connect}</script></html>`;
export function SketchBoard({
  plan,
  change,
}: {
  plan: WorkPlan;
  change: (patch: Partial<WorkPlan>) => void;
}) {
  const element = useRef<HTMLIFrameElement>(null);
  const current = useRef({ plan, change });
  current.current = { plan, change };
  const send = () => {
    const { features, board, drawing } = current.current.plan;
    element.current?.contentWindow?.postMessage({ features, board, drawing }, "*");
  };
  useEffect(send, [plan.features]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (
        !element.current ||
        event.source !== element.current.contentWindow ||
        event.data?.kind !== "sketch"
      )
        return;
      const { sketch, board, drawing } = event.data;
      if (
        [sketch, drawing].every(
          (value) => typeof value === "string" && value.startsWith("data:image/png;base64,"),
        )
      )
        current.current.change({ sketch, board, drawing });
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);
  return (
    <iframe
      className={styles.paint}
      title="작품 스케치"
      ref={element}
      sandbox="allow-scripts"
      srcDoc={documentText}
      onLoad={send}
    />
  );
}
