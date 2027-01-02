import { useCallback, useContext, useEffect, useRef, useState } from "react";
import type RFB from "@novnc/novnc";
import type { LessonCodeSessionInput } from "../../entities/lesson/code-session";
import type { LessonCodeRunResult } from "../../entities/models";
import { openCodeSessionSocket } from "../../entities/lesson/api/lesson-code-session-repository";
import { LessonCodeSessionContext } from "./lesson-code-session-context";

// noVNC receives binary RFB frames; JSON control stays with the execution console.
class ScreenChannel {
  binaryType = "arraybuffer";
  protocol = "";
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  constructor(private socket: WebSocket) {
    socket.addEventListener("open", event => this.onopen?.(event));
    socket.addEventListener("close", event => this.onclose?.(event));
    socket.addEventListener("error", event => this.onerror?.(event));
    socket.addEventListener("message", event => { if (typeof event.data !== "string") this.onmessage?.(event); });
  }
  get readyState() { return this.socket.readyState; }
  get bufferedAmount() { return this.socket.bufferedAmount; }
  send(value: string | ArrayBufferLike | Blob | ArrayBufferView) { this.socket.send(value); }
  close() { this.socket.close(); }
}

export function useCodeSession() {
  const issue = useContext(LessonCodeSessionContext);
  const screen = useRef<HTMLDivElement>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const display = useRef<RFB | null>(null);
  const sequence = useRef(0);
  const fit = useRef(true);
  const echo = useRef<((text: string) => void) | null>(null);
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState("");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => { sequence.current += 1; cleanup.current?.(); }, []);

  const start = useCallback(async (input: LessonCodeSessionInput): Promise<LessonCodeRunResult> => {
    if (!issue) throw new Error("실시간 실행이 연결되지 않았습니다.");
    cleanup.current?.();
    const current = ++sequence.current;
    setOutput(""); setReady(false); setFailed(false); setStatus("실행 환경을 준비하고 있습니다…");
    return new Promise((resolve) => {
      let ws: WebSocket | undefined;
      let text = ""; let finished = false; let interval: ReturnType<typeof setInterval> | undefined;
      let programReady = false; let screenReady = !input.gui;
      const timeout = setTimeout(() => finish("failed", "실행 환경에 연결하지 못했습니다. 다시 실행해 주세요."), 40_000);
      const dispose = () => {
        clearTimeout(timeout); clearInterval(interval); display.current?.disconnect(); display.current = null;
        ws?.close(); socket.current = null; echo.current = null; setReady(false);
      };
      const finish = (outcome: "complete" | "stopped" | "failed", message: string) => {
        if (finished) return;
        finished = true; setStatus(message); setFailed(outcome === "failed"); dispose(); cleanup.current = null;
        resolve({ ok: outcome === "complete", message, output: text, state: {} });
      };
      const updateReady = () => {
        if (finished) return;
        setReady(programReady);
        if (programReady && screenReady) { clearTimeout(timeout); setStatus("실행 중"); }
        else if (programReady) setStatus("실행 화면에 연결하고 있습니다…");
      };
      echo.current = value => { text = (text + value).slice(0, 80_000); setOutput(text); };
      cleanup.current = () => finish("stopped", "실행을 중지했습니다.");
      const connect = async () => {
        const Viewer = input.gui ? (await import("@novnc/novnc")).default : null;
        if (finished || current !== sequence.current) return;
        const ticket = await issue(input);
        if (finished || current !== sequence.current) return;
        ws = openCodeSessionSocket(ticket.ticket); socket.current = ws; ws.binaryType = "arraybuffer";
        ws.addEventListener("open", () => {
          if (finished) return;
          interval = setInterval(() => { if (ws?.readyState === WebSocket.OPEN) ws.send('{"type":"ping"}'); }, 20_000);
        });
        ws.addEventListener("message", event => {
          if (finished || typeof event.data !== "string") return;
          try {
            const value = JSON.parse(event.data);
            if (value.type === "ready") { programReady = true; updateReady(); }
            else if (value.type === "stdout" && typeof value.text === "string") { text = (text + value.text).slice(0, 80_000); setOutput(text); }
            else if (value.type === "exit") {
              if (value.reason === "stopped") finish("stopped", "실행을 중지했습니다.");
              else if (value.reason === "exit") finish(value.code === 0 ? "complete" : "failed", value.code === 0 ? "실행이 끝났습니다." : "코드 실행 중 오류가 발생했습니다. 콘솔에서 오류 내용을 확인해 주세요.");
              else finish("failed", "실행 한도에 도달했습니다. 코드를 확인해 주세요.");
            }
            else if (value.type === "error") finish("failed", "실행 연결이 종료되었습니다. 다시 실행해 주세요.");
          } catch { finish("failed", "실행 결과를 읽지 못했습니다. 다시 실행해 주세요."); }
        });
        ws.addEventListener("close", () => finish("failed", "연결이 끊겼습니다. 코드는 남아 있으니 다시 실행해 주세요."));
        ws.addEventListener("error", () => finish("failed", "실행 환경에 연결하지 못했습니다. 잠시 뒤 다시 실행해 주세요."));
        if (Viewer && screen.current) {
          screen.current.replaceChildren();
          display.current = new Viewer(screen.current, new ScreenChannel(ws));
          display.current.scaleViewport = fit.current; display.current.resizeSession = false;
          display.current.addEventListener("connect", () => { screenReady = true; updateReady(); });
          display.current.addEventListener("disconnect", () => finish("failed", "실행 화면에 연결하지 못했습니다. 다시 실행해 주세요."));
          display.current.addEventListener("securityfailure", () => finish("failed", "실행 화면에 연결하지 못했습니다. 다시 실행해 주세요."));
        }
      };
      void connect().catch(() => finish("failed", "실행 환경을 준비하지 못했습니다. 잠시 뒤 다시 실행해 주세요."));
    });
  }, [issue]);
  const stop = () => { sequence.current += 1; cleanup.current?.(); };
  const clear = () => {
    stop(); screen.current?.replaceChildren();
    setOutput(""); setStatus(""); setFailed(false);
  };
  const send = (text: string) => {
    if (!ready || socket.current?.readyState !== WebSocket.OPEN) return false;
    socket.current.send(JSON.stringify({ type: "stdin", text: text + "\n" }));
    echo.current?.(text + "\n");
    return true;
  };
  const scale = (value: boolean) => { fit.current = value; if (display.current) display.current.scaleViewport = value; };
  return { available: Boolean(issue), start, stop, clear, send, scale, ready, failed, output, status, screen };
}
