export type RefreshTokenStore = {
  read(): string | null;
  write(token: string): void;
  clear(): void;
};

const REFRESH_TOKEN_KEY = "campus-os.session.refresh-token";

export const createSessionRefreshTokenStore = (storage: Storage = window.sessionStorage): RefreshTokenStore => ({
  read: () => storage.getItem(REFRESH_TOKEN_KEY),
  write: (token) => storage.setItem(REFRESH_TOKEN_KEY, token),
  clear: () => storage.removeItem(REFRESH_TOKEN_KEY),
});
