import { useState } from "react";
import type { LessonImageCrop } from "../../entities/lesson/media-size";
import { Modal } from "../../shared/ui/Modal";
import styles from "./LessonImageCrop.module.css";

export function LessonImageCrop({ src, crop, onApply, onClose }: { src: string; crop?: LessonImageCrop; onApply: (crop?: LessonImageCrop) => void; onClose: () => void }) {
  const [area, setArea] = useState<LessonImageCrop>(crop ?? { x: 0, y: 0, width: 100, height: 100 });
  const update = (key: keyof LessonImageCrop, value: number) => setArea(current => {
    const next = { ...current, [key]: value };
    return { ...next, x: Math.min(next.x, 100 - next.width), y: Math.min(next.y, 100 - next.height) };
  });
  return <Modal title="이미지 자르기" onClose={onClose} dismissOnBackdrop={false} className={styles.modal}>
    <p>남길 영역을 조절하세요. 원본은 그대로 보관합니다.</p>
    <div className={styles.preview}><img src={src} alt="자르기 전 원본" /><div className={styles.area} style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.width}%`, height: `${area.height}%` }} /></div>
    <div className={styles.controls}>{([['width', '가로 범위'], ['height', '세로 범위'], ['x', '가로 위치'], ['y', '세로 위치']] as const).map(([key, label]) => <label key={key}>{label}<output>{area[key]}%</output><input aria-label={label} type="range" min={key === "x" || key === "y" ? 0 : 1} max={key === "x" ? 100 - area.width : key === "y" ? 100 - area.height : 100} step={1} value={area[key]} onChange={event => update(key, Number(event.target.value))} /></label>)}</div>
    <div className={styles.actions}><button type="button" className="ghost-button" onClick={() => { onApply(undefined); onClose(); }}>원본으로 되돌리기</button><button type="button" className="ghost-button" onClick={onClose}>취소</button><button type="button" className="primary-button" onClick={() => { onApply(area); onClose(); }}>자르기 적용</button></div>
  </Modal>;
}
