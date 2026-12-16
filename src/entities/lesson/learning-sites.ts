export type LearningSite = { name: string; host: string; icon: string };

export function readLearningSites(value?: string): LearningSite[] {
  if (!value) return [];
  let entries: unknown;
  try {
    entries = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];

  const sites = new Map<string, LearningSite>();
  for (const entry of entries) {
    const { name, host, icon } = entry ?? {};
    if (typeof name !== "string" || !name.trim() || typeof host !== "string") continue;
    const domain = host.trim().toLowerCase();
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(domain) || sites.has(domain)) continue;
    sites.set(domain, {
      name: name.trim(),
      host: domain,
      icon: typeof icon === "string" && icon.startsWith("/") ? icon : "/favicon.ico",
    });
  }
  return [...sites.values()];
}
