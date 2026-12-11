import { useState, type ImgHTMLAttributes } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> & { src: string | undefined };

/**
 * Decorative or supplementary image that may be absent: renders nothing without a URL and removes
 * itself when loading fails, so the surrounding content keeps its meaning without the picture.
 */
export function OptionalImage({ src, alt = "", ...props }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) return null;
  return <img {...props} src={src} alt={alt} data-optional-image onError={() => setFailedSrc(src)} />;
}
