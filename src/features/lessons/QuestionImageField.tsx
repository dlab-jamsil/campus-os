import { ImagePlus } from "lucide-react";
import type { LessonResource } from "../../entities/models";
import type { LessonQuestionImage } from "../../entities/lesson/learning";
import { isQuestionImageResource } from "../../entities/lesson/question-images";
import { LessonMedia } from "./LessonMedia";
import styles from "./QuestionImageField.module.css";

export type QuestionImageTarget = { blockId: string; choiceIndex?: number };

export function QuestionImageField({ label, image, resources, onChange, onUpload }: { label: string; image?: LessonQuestionImage; resources: LessonResource[]; onChange: (image: LessonQuestionImage | undefined) => void; onUpload: () => void }) {
  const available = resources.filter(isQuestionImageResource);
  return <section className={styles.image} aria-label={label}>
    {image && <><LessonMedia {...image} onCropChange={crop => onChange({ ...image, crop })} onWidthChange={widthPercent => onChange({ ...image, widthPercent })} /><label>이미지 설명<input aria-label={`${label} 설명`} value={image.alt} onChange={event => onChange({ ...image, alt: event.target.value })} /></label></>}
    <div className={styles.imageActions}>
      <button className="ghost-button" type="button" onClick={onUpload}><ImagePlus size={16} />{label} {image ? "교체" : "추가"}</button>
      {available.length > 0 && <select aria-label={`${label} 기존 파일 선택`} value="" onChange={event => { if (event.target.value) onChange({ uploadId: event.target.value, alt: "" }); }}><option value="">기존 이미지 선택</option>{available.map(resource => <option value={resource.uploadId} key={resource.id}>{resource.title}</option>)}</select>}
      {image && <button className="ghost-button" type="button" onClick={() => onChange(undefined)}>연결 해제</button>}
    </div>
  </section>;
}
