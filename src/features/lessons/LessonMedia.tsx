import { Crop } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { LessonImageCrop } from "./LessonImageCrop";
import type { LessonImageCrop as ImageCrop } from "../../entities/lesson/media-size";
import { useContext, useEffect, useId, useState } from "react";
import type { LessonMediaSource } from "../../entities/lesson/api/lesson-media-repository";
import { LESSON_IMAGE_MIN_PERCENT, LESSON_IMAGE_MAX_PERCENT } from "../../entities/lesson/media-size";
import { LessonMediaContext } from "./lesson-media-context";
import styles from "./LessonMedia.module.css";

type Props = { align?: "left" | "center" | "right"; eager?: boolean; crop?: ImageCrop; onCropChange?: (crop?: ImageCrop) => void; uploadId: string; alt: string; widthPercent?: number; onWidthChange?: (width: number) => void };

export function LessonMedia({ align, eager = false, uploadId, alt, widthPercent = 100, onWidthChange, crop, onCropChange }: Props) {
  const load = useContext(LessonMediaContext);
  const sizeId = useId();
  const [cropping, setCropping] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 1, height: 1 });
  const [source, setSource] = useState<LessonMediaSource | null>(null);
  const [naturalFit, setNaturalFit] = useState<number>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let dispose: (() => void) | undefined;
    setSource(null); setError(""); setNaturalFit(undefined);
    if (!load) { setError("자료를 불러올 수 없습니다."); return; }
    load(uploadId, controller.signal).then((next) => {
      if (controller.signal.aborted) { next.dispose?.(); return; }
      dispose = next.dispose; setSource(next);
    }).catch(() => { if (!controller.signal.aborted) setError("자료를 불러오지 못했습니다. 접근 권한이나 연결 상태를 확인해 주세요."); });
    return () => { controller.abort(); dispose?.(); };
  }, [load, uploadId, retry]);
  return <figure className={styles.media} data-align={align} data-media-state={error ? "error" : !source ? "loading" : "ready"}>
    {error ? <div className={styles.error} role="status"><p>{error}</p><button className="ghost-button" onClick={() => setRetry((value) => value + 1)} type="button">자료 다시 불러오기</button></div>
      : !source ? <p role="status">자료를 불러오는 중…</p>
        : source.contentType.startsWith("video/") ? <video aria-label={alt.trim() || "교안 영상"} controls onError={() => setError(source.contentType === "video/quicktime" ? "MOV 영상을 재생하지 못했습니다. 다시 불러와도 재생되지 않으면 H.264 MP4 파일로 변환해 등록해 주세요." : "영상을 재생하지 못했습니다. 자료를 다시 불러와 주세요.")} playsInline preload="metadata" src={source.url} />
          : <div data-image-frame className={styles.imageFrame} style={naturalFit ? { width: `min(100%, ${crop ? Math.min(dimensions.width * crop.width / 100, 560 * dimensions.width * crop.width / (dimensions.height * crop.height)) : naturalFit}px)` } : undefined}>
            <div className={crop ? styles.cropped : undefined} style={{ width: `${widthPercent}%`, ...(crop ? { aspectRatio: `${dimensions.width * crop.width} / ${dimensions.height * crop.height}` } : {}) }}>
              <img alt={alt} loading={eager ? "eager" : "lazy"} onLoad={event => {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                if (naturalWidth && naturalHeight) { setDimensions({ width: naturalWidth, height: naturalHeight }); setNaturalFit(Math.min(naturalWidth, 560 * naturalWidth / naturalHeight)); }
              }} onError={() => setError("이미지를 표시하지 못했습니다. 자료를 다시 불러와 주세요.")} src={source.url} style={crop ? { width: `${10000 / crop.width}%`, left: `${-100 * crop.x / crop.width}%`, top: `${-100 * crop.y / crop.height}%` } : { width: "100%" }} />
            </div>
          </div>}

    {alt.trim() && <figcaption>{alt}</figcaption>}
    {onCropChange && source && naturalFit && !error && <IconButton label="이미지 자르기" type="button" onClick={() => setCropping(true)}><Crop aria-hidden="true" size={18} /></IconButton>}
    {cropping && source && onCropChange && <LessonImageCrop src={source.url} crop={crop} onApply={onCropChange} onClose={() => setCropping(false)} />}
    {onWidthChange && naturalFit && !error && <div className={styles.resize}>
      <div className={styles.resizeHeader}><label htmlFor={sizeId}>이미지 크기 <output htmlFor={sizeId}>{widthPercent}%</output></label><button className="ghost-button" disabled={widthPercent === 100} onClick={() => onWidthChange(100)} type="button">기본 크기</button></div>
      <input aria-label="이미지 크기" aria-describedby={`${sizeId}-help`} id={sizeId} max={LESSON_IMAGE_MAX_PERCENT} min={LESSON_IMAGE_MIN_PERCENT} onChange={event => onWidthChange(Number(event.target.value))} step={1} type="range" value={widthPercent} />
      <small id={`${sizeId}-help`}>원본 비율을 유지하며 크기를 조절합니다.</small>
    </div>}
  </figure>;
}
