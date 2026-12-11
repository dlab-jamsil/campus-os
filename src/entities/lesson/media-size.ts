export const LESSON_IMAGE_MIN_PERCENT = 20;
export const LESSON_IMAGE_MAX_PERCENT = 100;
export function isLessonImageWidth(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= LESSON_IMAGE_MIN_PERCENT && value <= LESSON_IMAGE_MAX_PERCENT;
}
export const lessonImageWidthSuffix = (width?: number) => width !== undefined && width !== 100 && isLessonImageWidth(width) ? ` {width=${width}%}` : "";

export type LessonImageCrop = { x: number; y: number; width: number; height: number };
export function isLessonImageCrop(value: unknown): value is LessonImageCrop {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const crop = value as Record<string, unknown>;
  if (Object.keys(crop).length !== 4 || !["x", "y", "width", "height"].every(key => Number.isInteger(crop[key]))) return false;
  const { x, y, width, height } = crop as LessonImageCrop;
  return x >= 0 && y >= 0 && width >= 1 && height >= 1 && x + width <= 100 && y + height <= 100;
}
