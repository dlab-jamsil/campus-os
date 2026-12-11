/** Hosts whose video URLs are watch pages, not media files a <video> element can play. */
const externalVideoHosts = ["youtube.com", "youtu.be", "youtube-nocookie.com", "vimeo.com", "tv.naver.com", "drive.google.com", "tiktok.com", "instagram.com"];
const mediaTypes: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg", ogg: "video/ogg", mov: "video/quicktime" };

/**
 * `embed`: a watch page on an allow-listed player host, playable in a sandboxed iframe.
 * `external`: another watch page, shown only as a new-window link.
 * `invalid`: not an http(s) URL. Never render it as a link or media source.
 */
export type VideoSourceKind = "inline" | "embed" | "external" | "unsupported" | "invalid";

/** Origins the embed player may load. Keep in sync with any page CSP `frame-src`. */
export const videoEmbedOrigins = ["https://www.youtube-nocookie.com", "https://player.vimeo.com"] as const;

const youtubeId = /^[A-Za-z0-9_-]{11}$/;
const vimeoId = /^\d{1,12}$/;
const vimeoHash = /^[A-Za-z0-9]{1,40}$/;

const parseHttpUrl = (value: string) => {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  return url.protocol === "https:" || url.protocol === "http:" ? url : null;
};
const hostIs = (host: string, known: string) => host === known || host.endsWith(`.${known}`);

/** `t=90`, `t=90s`, `t=1m30s`, `t=1h2m3s` → seconds. Anything else is ignored. */
export function parseVideoStart(value: string | null | undefined): number | null {
  if (!value) return null;
  const text = value.trim().toLowerCase();
  if (/^\d{1,6}$/.test(text)) return Number(text) || null;
  const match = text.match(/^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s)?$/);
  if (!match || !text) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return seconds > 0 ? seconds : null;
}

function youtubeEmbed(url: URL, host: string): string | null {
  const segments = url.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  if (hostIs(host, "youtu.be")) id = segments[0];
  else if (segments[0] === "watch") id = url.searchParams.get("v") ?? undefined;
  else if (["shorts", "embed", "live", "v"].includes(segments[0] ?? "")) id = segments[1];
  if (!id || !youtubeId.test(id)) return null;
  const embed = new URL(`${videoEmbedOrigins[0]}/embed/${id}`);
  const start = parseVideoStart(url.searchParams.get("start") ?? url.searchParams.get("t") ?? new URLSearchParams(url.hash.slice(1)).get("t"));
  if (start) embed.searchParams.set("start", String(start));
  embed.searchParams.set("rel", "0");
  return embed.toString();
}

function vimeoEmbed(url: URL, host: string): string | null {
  const segments = url.pathname.split("/").filter(Boolean);
  // vimeo.com/<id>[/<unlisted hash>] or player.vimeo.com/video/<id>?h=<hash>
  const [id, hashSegment] = host === "player.vimeo.com" && segments[0] === "video" ? [segments[1], undefined] : segments;
  if (!id || !vimeoId.test(id)) return null;
  const embed = new URL(`${videoEmbedOrigins[1]}/video/${id}`);
  const hash = hashSegment ?? url.searchParams.get("h");
  if (hash) {
    if (!vimeoHash.test(hash)) return null;
    embed.searchParams.set("h", hash);
  }
  const start = parseVideoStart(new URLSearchParams(url.hash.slice(1)).get("t") ?? url.searchParams.get("t"));
  if (start) embed.hash = `t=${start}s`;
  return embed.toString();
}

/**
 * Rebuilds an allow-listed watch URL as a player URL on a fixed origin. Only the video id,
 * Vimeo's unlisted hash and a start time are carried over; any other input is dropped.
 */
export function videoEmbedSource(value: string): string | null {
  const url = parseHttpUrl(value);
  if (!url || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"].includes(host)) return youtubeEmbed(url, host);
  if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(host)) return vimeoEmbed(url, host);
  return null;
}

/**
 * Decides how a video URL should be shown before any request is made.
 * `canPlay` is injectable so the browser capability check stays testable.
 */
export function videoSourceKind(value: string, canPlay: (type: string) => boolean = browserCanPlay): VideoSourceKind {
  const url = parseHttpUrl(value);
  if (!url) return "invalid";
  const host = url.hostname.toLowerCase();
  if (externalVideoHosts.some(known => hostIs(host, known))) return videoEmbedSource(value) ? "embed" : "external";
  const extension = url.pathname.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  const type = extension ? mediaTypes[extension] : undefined;
  if (type && !canPlay(type)) return "unsupported";
  return "inline";
}

function browserCanPlay(type: string) {
  if (typeof document === "undefined") return true;
  return document.createElement("video").canPlayType(type) !== "";
}
