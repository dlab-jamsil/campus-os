import { randomUUID } from "node:crypto";
import type { Page, WebSocketRoute } from "@playwright/test";

type Workspace = { id: string; studentId: number; lessonId: number; unitId: number; blockId: string; revision: number };
type Actor = { role: "STUDENT" | "INSTRUCTOR"; accountId: number; studentId?: number };
type Event = { sessionId: string; revision: number; eventId: string; baseRevision: number; actorAccountId: number; actorRole: string; type: string; payload: string; createdAt: string };
export function workspaceServer() {
  const workspaces = new Map<string, Workspace>();
  const events = new Map<string, Event[]>();
  const tickets = new Map<string, { id: string; actor: Actor }>();
  const sockets = new Map<WebSocketRoute, { id: string; actor: Actor }>();
  const stamp = "2026-09-19T00:00:00Z";
  const response = (workspace: Workspace) => ({ ...workspace, instructorAccountId: null, status: "ACTIVE", expiresAt: "9999-12-31T00:00:00Z", endedAt: null, createdAt: stamp });
  const append = (workspace: Workspace, actor: Actor, incoming: { eventId: string; baseRevision: number; type: string; payload: string }) => {
    const history = events.get(workspace.id)!;
    let event = history.find(item => item.eventId === incoming.eventId);
    if (!event) { event = { ...incoming, sessionId: workspace.id, revision: ++workspace.revision, actorAccountId: actor.accountId, actorRole: actor.role, createdAt: stamp }; history.push(event); }
    return event;
  };
  const install = async (page: Page, getActor: () => Actor) => {
    await page.route("**/api/v1/lesson-tutoring/sessions/**", async (route, request) => {
      const path = new URL(request.url()).pathname; const actor = getActor();
      if (path.endsWith("/workspace")) {
        const body = request.postDataJSON(); const studentId = actor.studentId ?? body.studentId;
        const key = `${studentId}:${body.lessonId}:${body.unitId}:${body.blockId}`;
        let workspace = workspaces.get(key);
        if (!workspace) {
          workspace = { id: randomUUID(), studentId, lessonId: body.lessonId, unitId: body.unitId, blockId: body.blockId, revision: 0 };
          workspaces.set(key, workspace); events.set(workspace.id, []);
          append(workspace, actor, { eventId: randomUUID(), baseRevision: 0, type: "UPDATE", payload: body.initialState });
        }
        return route.fulfill({ json: response(workspace) });
      }
      const workspace = [...workspaces.values()].find(item => path.includes(item.id));
      if (!workspace) return route.fallback();
      if (path.endsWith("/tickets")) {
        const ticket = randomUUID() + randomUUID(); tickets.set(ticket, { id: workspace.id, actor });
        return route.fulfill({ json: { ticket, expiresAt: "2099-01-01T00:00:00Z" } });
      }
      if (path.endsWith("/events")) return route.fulfill({ json: events.get(workspace.id)!.filter(event => event.revision > Number(new URL(request.url()).searchParams.get("afterRevision"))).slice(0, 500) });
      return route.fallback();
    });
    await page.routeWebSocket("**/api/v1/lesson-tutoring/ws**", socket => {
      const ticket = socket.protocols().find(value => value.startsWith("campus-os-ticket."))?.slice(17);
      const participant = tickets.get(ticket ?? "");
      if (!participant) { void socket.close({ code: 1008 }); return; }
      tickets.delete(ticket!); sockets.set(socket, participant);
      const workspace = [...workspaces.values()].find(item => item.id === participant.id)!;
      const after = Number(new URL(socket.url()).searchParams.get("afterRevision"));
      socket.send(JSON.stringify({ type: "SYNC", sessionId: workspace.id, revision: workspace.revision, status: "ACTIVE", events: events.get(workspace.id)!.filter(event => event.revision > after).slice(0, 500) }));
      socket.onMessage(raw => {
        const event = append(workspace, participant.actor, JSON.parse(String(raw)));
        sockets.forEach((target, connection) => { if (target.id === workspace.id) connection.send(JSON.stringify(event)); });
      });
      socket.onClose(() => sockets.delete(socket));
    });
  };
  return { install, sockets, workspaces, events };
}
