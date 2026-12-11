import { createApiClient } from "./api-client";

const DEFAULT_API_BASE_URL = "/api";

export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL;

/** Shared transport only. Domain repositories should depend on this client, not on fetch directly. */
export const apiClient = createApiClient({ baseUrl: apiBaseUrl });
