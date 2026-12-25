import { lazy, type ComponentType } from "react";

const moduleLoadFailure = /ChunkLoadError|Loading chunk .+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Expected a JavaScript.+module script|Unexpected token ['"]?</i;
const retrying = new WeakSet<object>();

/** Browser messages for a module file that could not be fetched or parsed. */
export function isModuleLoadError(error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return moduleLoadFailure.test(message);
}

/** A failed load that a second attempt is already handling; global notices wait for that result. */
export function isRetryingModuleLoad(error: unknown) {
  return typeof error === "object" && error !== null && retrying.has(error);
}

/**
 * Retry a dynamic import once after a short pause. A busy server or a dropped
 * connection can fail a single module request; a second failure is reported as before.
 */
export function importWithRetry<T>(load: () => Promise<T>, delayMs = 300): Promise<T> {
  return load().catch(async (error: unknown) => {
    if (!isModuleLoadError(error)) throw error;
    if (typeof error === "object" && error !== null) retrying.add(error);
    await new Promise(resolve => setTimeout(resolve, delayMs));
    return load();
  });
}

// Same constraint as React.lazy.
export function lazyWithRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => importWithRetry(load));
}
