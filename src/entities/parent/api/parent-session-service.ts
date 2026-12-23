import type { ApiClient, ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { ApiError, isApiError } from "../../../shared/api/api-error";
import { WireContractError } from "../../../shared/api/wire-contract";
import type { ParentCredentials } from "../models";
import { parseParentChallenge, parseParentSession } from "./parent-parser";
import { individualChildren, linkScope, updateIndividual, forgetChildren, rememberChild, storeParentLink } from "../link-storage";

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
  function activate(response: ApiResponse<unknown>, signal: AbortSignal) {
    if (signal.aborted) throw aborted();
    if (response.status !== 200) throw invalidSession();
    const session = parseParentSession(response.data);
    if (!session.sessionToken || Date.parse(session.expiresAt) <= Date.now()) throw invalidSession();
    clearRetry();
    sessionToken = session.sessionToken;
    publish("active", session.expiresAt);
    timer = setTimeout(() => reset("expired"), Math.min(Date.parse(session.expiresAt) - Date.now(), 2_147_483_647));
  }
  function accepted(response: ApiResponse<unknown>, expected: string) {
    const data = response.data as { status?: string; retryAfterSeconds?: number };
    if (response.status !== 202 || data?.status !== expected || !Number.isSafeInteger(data.retryAfterSeconds) || !(data.retryAfterSeconds! > 0)) throw invalidSession();
    return data.retryAfterSeconds!;
  }
  let triedDevice = false;
  const service = {
    useCommonEntry: () => reset("entry", true),
    async autoEnter() {
      if (triedDevice || !linkToken || !individualChildren().length) return;
      triedDevice = true;
      const signal = controller.signal;
      const scope = await linkScope(linkToken);
      const child = individualChildren().find(item => item.scope === scope);
      if (!signal.aborted && child) await service.enterDevice(child.id);
    },
    async enterDevice(id: string) {
      if (verifying || sessionToken) throw aborted();
      verifying = true;
      const signal = controller.signal;
      try {
        const response = await secureRequest("/v1/parent/link-devices/session", { method: "POST", body: { linkToken: linkToken ?? undefined }, signal }, null, id);
        activate(response, signal);
        if (!linkToken) activeDeviceId = id;
      } catch (cause) {
        if (!signal.aborted && isApiError(cause) && cause.status === 401) updateIndividual(id);
        throw cause;
      } finally { if (!signal.aborted) verifying = false; }
    },
    async forgetIndividual(id: string) {
      const signal = controller.signal;
      try {
        const response = await secureRequest("/v1/parent/link-devices/forget", { method: "POST", body: {}, signal }, null, id);
        if (response.status !== 204) throw invalidSession();
      } catch (cause) {
        if (!signal.aborted && isApiError(cause) && cause.status === 401) updateIndividual(id);
        throw cause;
      }
      updateIndividual(id);
    },
    async resend() {
      if (!linkToken || verifying) throw aborted();
      return accepted(await secureRequest("/v1/parent/link-codes/resend", { method: "POST", body: { linkToken }, signal: controller.signal }), "REQUEST_ACCEPTED");
    },
    getSnapshot: () => state,
    async guidanceScope(): Promise<string | null> {
      if (state.phase !== "active") return null;
      if (activeDeviceId) return activeDeviceId;
      if (!linkToken) return null;
      try {
        return await linkScope(linkToken);
      } catch { return null; }
    },
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    expire: () => reset("expired"),
    clear: () => reset("ended", true),
    saveName(name: string) {
      if (rememberedId && state.phase === "active") {
        if (linkToken) {
          const id = rememberedId, signal = controller.signal;
          void linkScope(linkToken).then(scope => { if (!signal.aborted) updateIndividual(id, scope, name); }).catch(() => {});
        } else rememberChild(rememberedId, name);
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
        if (!linkToken && code && retry) token = retry.token;
        else if (!linkToken && code) {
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
        if (linkToken) {
          const response = await secureRequest("/v1/parent/link-codes/verify", {
            method: "POST", body: { linkToken, challengeToken: challenge.challengeToken, code, remember: !!remember }, signal,
          }, null, remember ? "remember" : undefined);
          if (signal.aborted) throw aborted();
          if (response.status === 202) return accepted(response, "RESEND_QUEUED");
          activate(response, signal);
          rememberedId = remember ? response.headers.get("X-Parent-Child") : null;
          storeParentLink(linkToken);
        } else {
          const response = await secureRequest("/v1/parent/verify", {
            method: "POST", body: { linkToken: token, challengeToken: challenge.challengeToken, phoneLast4 }, signal,
          }, null, deviceId ?? (remember ? "remember" : undefined));
          activate(response, signal);
          activeDeviceId = deviceId ?? null;
          rememberedId = response.headers.get("X-Parent-Device");
          storeParentLink(null);
        }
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
