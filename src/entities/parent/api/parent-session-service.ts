import type { ApiClient, ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { ApiError, isApiError } from "../../../shared/api/api-error";
import { WireContractError } from "../../../shared/api/wire-contract";
import type { ParentCredentials } from "../models";
import { parseParentChallenge, parseParentSession } from "./parent-parser";
import { forgetChildren, rememberChild, storeParentLink } from "../link-storage";

export type ParentSessionState = { phase: "entry" | "active" | "expired" | "ended"; generation: number; expiresAt: string | null; hasLink: boolean };
const invalidSession = () => new ApiError({ kind: "unauthorized", status: 401, message: "확인 시간이 지났어요. 다시 확인해 주세요." });
const aborted = () => new ApiError({ kind: "aborted", message: "확인이 취소되었습니다." });

/** Memory only. Never decorates the operating-account client or invokes its refresh flow. */
export function createParentSessionService(transport: ApiClient, entryToken: string | null) {
  let linkToken = entryToken, sessionToken: string | null = null;
  let activeDeviceId: string | null = null;
  let rememberedId: string | null = null;
  let state: ParentSessionState = { phase: "entry", generation: 0, expiresAt: null, hasLink: !!linkToken };
  let controller = new AbortController(), timer: ReturnType<typeof setTimeout> | undefined, verifying = false;
  let retry: { code: string; phoneLast4: string; token: string; until: number } | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const clearRetry = () => { clearTimeout(retryTimer); retry = undefined; };
  const listeners = new Set<() => void>();
  const publish = (phase: ParentSessionState["phase"], expiresAt: string | null = null) => {
    state = { phase, expiresAt, generation: state.generation + 1, hasLink: !!linkToken };
    listeners.forEach(listener => listener());
  };
  const reset = (phase: "entry" | "expired" | "ended", clearLink = false) => {
    if (phase !== "entry") clearRetry();
    clearTimeout(timer); controller.abort(); controller = new AbortController(); verifying = false;
    sessionToken = null; activeDeviceId = null; rememberedId = null;
    if (clearLink) { linkToken = null; storeParentLink(null); }
    publish(phase);
  };
  const secureRequest = <T>(path: string, options: ApiRequestOptions = {}, token?: string | null, device?: string) => {
    const headers = new Headers(options.headers);
    headers.delete("Authorization"); headers.delete("Cookie"); headers.delete("X-Parent-Session");
    if (token) headers.set("X-Parent-Session", token);
    if (device) headers.set("X-Parent-Device", device);
    return transport.request<T>(path, { ...options, headers, credentials: device ? "same-origin" : "omit", cache: "no-store", referrerPolicy: "no-referrer", redirect: "error" });
  };
  const service = {
    getSnapshot: () => state,
    async guidanceScope(): Promise<string | null> {
      if (state.phase !== "active") return null;
      if (activeDeviceId) return activeDeviceId;
      if (!linkToken) return null;
      try {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(linkToken));
        return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      } catch { return null; }
    },
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    expire: () => reset("expired"),
    clear: () => reset("ended", true),
    saveName(name: string) {
      if (rememberedId && state.phase === "active") {
        rememberChild(rememberedId, name);
        rememberedId = null;
      }
    },
    async forget() {
      await secureRequest("/v1/parent/forget", { method: "POST" }, null, "forget");
      forgetChildren();
      reset("ended", true);
    },
    async verify({ code, phoneLast4, deviceId, remember }: ParentCredentials) {
      if ((!linkToken && !deviceId && !code) || verifying) throw aborted();
      if (retry && (!code || deviceId || retry.code !== code || retry.phoneLast4 !== phoneLast4 || retry.until <= Date.now())) clearRetry();
      reset("entry"); verifying = true;
      const generation = state.generation, signal = controller.signal;
      let token = deviceId ? null : linkToken;
      try {
        // A successful exchange consumes the code. Retry only the remaining steps in this tab.
        if (code && retry) token = retry.token;
        else if (code) {
          const result = await secureRequest<{ linkToken: string }>("/v1/parent/code", { method: "POST", body: { phoneLast4, code }, signal });
          if (signal.aborted || generation !== state.generation) throw aborted();
          if (!/^[A-Za-z0-9_-]{43}$/.test(result.data.linkToken)) throw invalidSession();
          token = result.data.linkToken;
          retry = { code, phoneLast4, token, until: Date.now() + 120000 };
          retryTimer = setTimeout(clearRetry, 120000);
        }
        const challenge = parseParentChallenge((await secureRequest("/v1/parent/challenges", { method: "POST", body: { linkToken: token }, signal }, null, deviceId)).data);
        if (signal.aborted || generation !== state.generation) throw aborted();
        if (!challenge.challengeToken || Date.parse(challenge.expiresAt) <= Date.now()) throw new WireContractError("challenge", "unexpired challenge");
        const response = await secureRequest("/v1/parent/verify", {
          method: "POST", body: { linkToken: token, challengeToken: challenge.challengeToken, phoneLast4 }, signal,
        }, null, deviceId ?? (remember ? "remember" : undefined));
        const session = parseParentSession(response.data);
        if (signal.aborted || generation !== state.generation) throw aborted();
        if (!session.sessionToken || Date.parse(session.expiresAt) <= Date.now()) throw invalidSession();
        clearRetry();
        activeDeviceId = deviceId ?? null;
        rememberedId = response.headers.get("X-Parent-Device");
        if (code) linkToken = null;
        storeParentLink(code ? null : token);
        sessionToken = session.sessionToken; publish("active", session.expiresAt);
        timer = setTimeout(() => reset("expired"), Math.min(Date.parse(session.expiresAt) - Date.now(), 2_147_483_647));
      } catch (cause) {
        // Entry 401 also covers invalid links. Keep inputs/retry in memory, but do
        // not restore a potentially expired, revoked or locked link on reload.
        if (generation === state.generation && isApiError(cause) && cause.status === 401) { clearRetry(); storeParentLink(null); }
        throw cause;
      } finally { if (generation === state.generation || state.phase === "active") verifying = false; }
    },
    async request<T>(path: string, options: ApiRequestOptions = {}): Promise<ApiResponse<T>> {
      const method = options.method ?? "GET";
      const read = method === "GET" && (/^\/v1\/parent\/(summary|curriculum|reports|report-plans|schedule|attendance|makeups|works)(?:\?|$)/.test(path) || /^\/v1\/parent\/makeups\/[1-9]\d*\/candidates$/.test(path));
      const makeupWrite = method === "POST" && /^\/v1\/parent\/makeups\/[1-9]\d*\/(?:selection|contact-request)$/.test(path);
      if (!read && !makeupWrite) throw new Error("Unsupported parent read");
      if (!sessionToken || state.phase !== "active" || Date.parse(state.expiresAt!) <= Date.now()) { if (state.phase === "active") reset("expired"); throw invalidSession(); }
      const generation = state.generation;
      const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal;
      try {
        const result = await secureRequest<T>(path, { ...options, signal }, sessionToken);
        if (signal.aborted || generation !== state.generation) throw aborted();
        if (Date.parse(state.expiresAt!) <= Date.now()) { reset("expired"); throw invalidSession(); }
        return result;
      } catch (cause) {
        if (generation === state.generation && isApiError(cause) && cause.status === 401) reset("expired");
        throw cause;
      }
    },
    async logout() {
      const token = sessionToken; reset("ended", true);
      if (token) {
        try { await secureRequest("/v1/parent/logout", { method: "POST" }, token); }
        catch (cause) { if (!isApiError(cause) || cause.status !== 401) throw cause; }
      }
    },
  };
  return service;
}
export type ParentSessionService = ReturnType<typeof createParentSessionService>;
