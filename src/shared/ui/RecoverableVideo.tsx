import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * `unsupported` is a decode error: this browser cannot play the file. Everything else is `failed`,
 * including MEDIA_ERR_SRC_NOT_SUPPORTED, which Chromium also reports for HTTP errors and aborted fetches.
 */
export type VideoFailure = "failed" | "unsupported";

type Props = {
  url: string;
  label: string;
  className?: string;
  /** Ask the owner for a freshly signed URL. A new `url` prop replaces the source only while recovering. */
  onRefresh: () => void;
  /** Rendered after one automatic recovery attempt has failed. `retry` reloads and asks for a new URL. */
  renderFailure: (failure: VideoFailure, retry: () => void) => ReactNode;
  /**
   * Changes whenever the owner finishes a refresh, even if the URL is unchanged (unsigned direct links).
   * A pending recovery then reloads the same URL instead of waiting forever.
   */
  version?: unknown;
  /** Hide the broken player while the failure notice is shown. */
  hideOnFailure?: boolean;
};

/** Keep a buffered resource alive; signed URL rotation is not a media reload. */
export function RecoverableVideo({ url, label, className, onRefresh, renderFailure, version, hideOnFailure = false }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef({ url, receivedAt: Date.now() });
  const position = useRef({ time: 0, playing: false });
  const recovering = useRef(false);
  const restored = useRef(false);
  const waiting = useRef(false);
  const [failure, setFailure] = useState<VideoFailure | null>(null);
  const replaceSource = (next: string) => {
    const element = video.current;
    if (!element) return;
    waiting.current = false;
    element.src = next;
    element.load();
  };
  useLayoutEffect(() => {
    latest.current = { url, receivedAt: Date.now() };
    if (video.current && (!video.current.getAttribute("src") || waiting.current)) replaceSource(url);
  }, [url, version]);
  useLayoutEffect(() => {
    const element = video.current;
    return () => {
      // Access revocation/unmount must stop even an already buffered resource.
      element?.pause();
      element?.removeAttribute("src");
      element?.load();
    };
  }, []);
  const recover = () => {
    const element = video.current;
    if (!element) return;
    if (recovering.current) {
      setFailure(element.error?.code === 3 ? "unsupported" : "failed");
      return;
    }
    position.current.time = element.currentTime;
    recovering.current = true;
    restored.current = false;
    const next = latest.current;
    if (next.url !== element.getAttribute("src") && Date.now() - next.receivedAt < 45_000) replaceSource(next.url);
    else { waiting.current = true; onRefresh(); }
  };
  const retry = () => {
    setFailure(null);
    recovering.current = true;
    restored.current = false;
    // Reload now so an unchanged URL (external host, transient network error) is retried too.
    replaceSource(latest.current.url);
    waiting.current = true;
    onRefresh();
  };
  return <>
    <video ref={video} className={className} controls playsInline preload="metadata" aria-label={label} hidden={hideOnFailure && failure !== null}
      onPlay={() => { position.current.playing = true; }}
      onPause={() => { if (!recovering.current && !video.current?.error) position.current.playing = false; }}
      onEnded={() => { position.current.playing = false; }}
      onLoadedMetadata={() => {
        const element = video.current;
        if (!element || !recovering.current) return;
        restored.current = true;
        element.currentTime = Math.min(position.current.time, Number.isFinite(element.duration) ? element.duration : position.current.time);
        if (position.current.playing) void element.play().catch(() => { /* Native controls remain available. */ });
      }}
      onCanPlay={() => {
        // The old resource can emit canplay while its replacement is being fetched.
        // Only the replacement's metadata handler can complete recovery.
        if (recovering.current && !restored.current) return;
        recovering.current = false;
        waiting.current = false;
        setFailure(null);
      }} onError={recover} />
    {failure && renderFailure(failure, retry)}
  </>;
}
