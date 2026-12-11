import { useCallback, useEffect, useRef, useState } from "react";
import { yCollab } from "y-codemirror.next";
import * as Y from "yjs";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from "y-protocols/awareness";
import { openLessonTutoringSocket, parseLessonTutoringSocketMessage } from "../../entities/lesson/api/lesson-tutoring-repository";
import type { LessonTutoringAccess, LessonTutoringEvent } from "../../entities/models";

const remoteOrigin = Symbol("student-code-remote");
type Status = "idle" | "loading" | "connected" | "reconnecting" | "error";
type Binding = { extension: ReturnType<typeof yCollab>; text: Y.Text; id: string };
type Outgoing = { eventId: string; type: "UPDATE" | "AWARENESS"; payload: string; generation: number };
const encode = (bytes: Uint8Array) => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary);
};
const decode = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

export function useLessonTutoring({ access, blockId, code, lessonId, unitId }: {
  access?: LessonTutoringAccess; blockId: string; code: string; lessonId: string; unitId?: string;
}) {
  const [studentId, setStudentId] = useState<string>();
  const [retryKey, setRetryKey] = useState(0);
  const [binding, setBinding] = useState<Binding | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [presence, setPresence] = useState<{ name: string; role: string }[]>([]);
  const codeRef = useRef(code); codeRef.current = code;
  const selected = access?.actor.role === "student" || Boolean(studentId);
  const pendingRef = useRef(false);

  useEffect(() => {
    if (!access || !unitId || !selected) { setBinding(null); setStatus("idle"); return; }
    let cancelled = false;
    let socket: WebSocket | undefined;
    let timer: number | undefined;
    let generation = 0;
    let revision = 0;
    let synced = false;
    let connectedOnce = false;
    let attempts = 0;
    let documentId = "";
    const outbox = new Map<string, Outgoing>();
    const doc = new Y.Doc();
    const awareness = new Awareness(doc);
    const publishSaving = () => {
      pendingRef.current = [...outbox.values()].some(event => event.type === "UPDATE");
      if (!cancelled) setSaving(pendingRef.current);
    };
    const flush = () => {
      if (!socket || socket.readyState !== WebSocket.OPEN || !synced) return;
      outbox.forEach(event => {
        if (event.generation === generation) return;
        socket!.send(JSON.stringify({ type: event.type, eventId: event.eventId, baseRevision: revision, payload: event.payload }));
        event.generation = generation;
      });
    };
    const queue = (type: Outgoing["type"], bytes: Uint8Array) => {
      if (cancelled || !bytes.length) return;
      const eventId = crypto.randomUUID();
      outbox.set(eventId, { eventId, type, payload: encode(bytes), generation: -1 });
      publishSaving(); flush();
    };
    const apply = (event: LessonTutoringEvent) => {
      if (event.sessionId !== documentId) throw new Error("다른 학생의 코드 응답입니다.");
      revision = Math.max(revision, event.revision);
      outbox.delete(event.eventId);
      if (event.type === "UPDATE") Y.applyUpdate(doc, decode(event.payload), remoteOrigin);
      else applyAwarenessUpdate(awareness, decode(event.payload), remoteOrigin);
      publishSaving();
    };
    doc.on("update", (update: Uint8Array, origin: unknown) => { if (origin !== remoteOrigin) queue("UPDATE", update); });
    awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin !== remoteOrigin) queue("AWARENESS", encodeAwarenessUpdate(awareness, [...added, ...updated, ...removed]));
      if (!cancelled) setPresence([...awareness.getStates().values()].flatMap(state => {
        const user = state.user as { name?: unknown; role?: unknown } | undefined;
        return typeof user?.name === "string" && typeof user.role === "string" ? [{ name: user.name, role: user.role }] : [];
      }));
    });
    const scheduleReconnect = () => {
      if (cancelled) return;
      synced = false;
      setStatus("reconnecting");
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void connect(), Math.min(15_000, 750 * 2 ** Math.min(attempts++, 5)));
    };
    const connect = async () => {
      if (cancelled) return;
      try {
        if (!documentId) {
          const seed = new Y.Doc(); seed.getText("code").insert(0, codeRef.current);
          const initialState = encode(Y.encodeStateAsUpdate(seed)); seed.destroy();
          const workspace = await access.openWorkspace({ studentId, lessonId, unitId, blockId, initialState });
          if (cancelled) return;
          if (workspace.lessonId !== lessonId || workspace.unitId !== unitId || workspace.blockId !== blockId || (studentId && workspace.studentId !== studentId)) throw new Error("학생 코드 정보가 일치하지 않습니다.");
          documentId = workspace.id;
        }
        const ticket = await access.issueTicket(documentId);
        if (cancelled) return;
        const current = openLessonTutoringSocket(ticket.ticket, revision);
        socket = current; generation += 1;
        const fail = (message: string) => {
          if (cancelled || current !== socket) return;
          setError(message); current.close(); scheduleReconnect();
        };
        // A dropped handshake must not leave the editor loading indefinitely.
        window.clearTimeout(timer);
        timer = window.setTimeout(() => fail("코드 연결을 다시 시도하고 있습니다."), 15_000);
        current.addEventListener("message", async message => {
          if (cancelled || current !== socket) return;
          try {
            const parsed = parseLessonTutoringSocketMessage(JSON.parse(String(message.data)));
            if (parsed.type === "ERROR") { fail(parsed.message); return; }
            if (parsed.type !== "SYNC") { apply(parsed); flush(); return; }
            let cursor = revision;
            parsed.events.forEach(event => { apply(event); cursor = Math.max(cursor, event.revision); });
            while (cursor < parsed.revision) {
              const events = await access.events(documentId, cursor);
              if (cancelled || current !== socket) return;
              if (!events.length) throw new Error("저장된 코드 이력을 불러오지 못했습니다.");
              events.forEach(event => { apply(event); cursor = Math.max(cursor, event.revision); });
            }
            synced = true; connectedOnce = true; attempts = 0;
            window.clearTimeout(timer); setStatus("connected"); setError("");
            setBinding(previous => previous ?? { id: documentId, text: doc.getText("code"), extension: yCollab(doc.getText("code"), awareness, { undoManager: new Y.UndoManager(doc.getText("code")) }) });
            awareness.setLocalStateField("user", { name: access.actor.displayName, role: access.actor.role,
              color: access.actor.role === "teacher" ? "#ff3f18" : "#2774ae", colorLight: access.actor.role === "teacher" ? "#ff3f1833" : "#2774ae33" });
            flush();
          } catch (cause) { fail(cause instanceof Error ? cause.message : "코드를 동기화하지 못했습니다."); }
        });
        current.addEventListener("close", () => { if (!cancelled && current === socket) scheduleReconnect(); });
        current.addEventListener("error", () => { if (!cancelled && current === socket) setError("연결이 끊겨 다시 연결하고 있습니다. 현재 코드는 이 화면에 유지됩니다."); });
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "저장된 코드를 불러오지 못했습니다.");
        setStatus(connectedOnce ? "reconnecting" : "error");
        window.clearTimeout(timer); timer = window.setTimeout(() => void connect(), 5000);
      }
    };
    setBinding(null); setPresence([]); setError(""); setSaving(false); setStatus("loading");
    void connect();
    return () => {
      awareness.setLocalState(null); flush(); cancelled = true;
      window.clearTimeout(timer); socket?.close(); awareness.destroy(); doc.destroy();
      pendingRef.current = false;
    };
  }, [access, blockId, lessonId, retryKey, selected, studentId, unitId]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (pendingRef.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  const open = useCallback((id: string) => { setBinding(null); setStudentId(id); setRetryKey(key => key + 1); }, []);
  const close = useCallback(() => { setBinding(null); setStudentId(undefined); }, []);
  return { binding, status, error, saving, presence, studentId, selected, open, close };
}
