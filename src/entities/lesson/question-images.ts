import type { LessonContentBlock, LessonResource } from "../models";
import type { LessonQuestionBlock, LessonQuestionImage } from "./learning";
import { isLessonImageCrop, isLessonImageWidth } from "./media-size";

export const lessonQuestionImageTypes = ["image/gif", "image/jpeg", "image/png", "image/webp"];
export const isQuestionImageResource = (resource: LessonResource) => resource.kind === "file" && Boolean(resource.uploadId) && resource.visibility === "학생 공개" && lessonQuestionImageTypes.includes(resource.contentType ?? "");

function isImage(value: unknown): value is LessonQuestionImage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const image = value as Record<string, unknown>;
  return Object.keys(image).every(key => ["uploadId", "alt", "widthPercent", "crop"].includes(key))
    && typeof image.uploadId === "string" && /^[1-9][0-9]{0,17}$/.test(image.uploadId)
    && typeof image.alt === "string" && image.alt.length <= 100000
    && (image.widthPercent === undefined || isLessonImageWidth(image.widthPercent))
    && (image.crop === undefined || isLessonImageCrop(image.crop));
}

/** Shared shape decoder for wire responses and the lossless Markdown question envelope. */
export function parseLessonQuestion(value: unknown): LessonQuestionBlock | null {
  if (!value || typeof value !== "object") return null;
  const q = value as Record<string, unknown>;
  if (q.type !== "question" || typeof q.id !== "string" || !["choice", "short", "essay"].includes(String(q.kind))
    || (q.padStarter !== undefined && (q.kind !== "essay" || typeof q.padStarter !== "string" || q.padStarter.length > 4000))
    || (q.tabTitle !== undefined && (typeof q.tabTitle !== "string" || q.tabTitle.length > 80))
    || typeof q.prompt !== "string" || typeof q.required !== "boolean" || !Array.isArray(q.choices)
    || !q.choices.every(choice => typeof choice === "string") || (q.kind !== "choice" && q.choices.length > 0)
    || (q.promptImage !== undefined && !isImage(q.promptImage))
    || (q.choiceImages !== undefined && (q.kind !== "choice" || !Array.isArray(q.choiceImages)
      || q.choiceImages.length !== q.choices.length || !q.choiceImages.every(image => image === null || isImage(image))))) return null;
  return { id: q.id, type: "question", kind: q.kind as LessonQuestionBlock["kind"], prompt: q.prompt, choices: q.choices, required: q.required,
    ...(typeof q.padStarter === "string" ? {padStarter:q.padStarter} : {}),
    ...(q.tabTitle === undefined ? {} : { tabTitle: q.tabTitle as string }),
    ...(q.promptImage === undefined ? {} : { promptImage: q.promptImage as LessonQuestionImage }),
    ...(q.choiceImages === undefined ? {} : { choiceImages: q.choiceImages as (LessonQuestionImage | null)[] }) };
}

export function questionImages(block: LessonQuestionBlock): LessonQuestionImage[] {
  return [block.promptImage, ...(block.choiceImages ?? [])].filter((image): image is LessonQuestionImage => Boolean(image));
}
export function lessonBlockUploadIds(block: LessonContentBlock): string[] {
  return block.type === "media" ? [block.uploadId] : block.type === "question" ? questionImages(block).map(image => image.uploadId) : [];
}
export function setQuestionImage(block: LessonQuestionBlock, image: LessonQuestionImage | undefined, choiceIndex?: number): LessonQuestionBlock {
  if (choiceIndex === undefined) return { ...block, promptImage: image };
  const choiceImages = block.choices.map((_, index) => index === choiceIndex ? image ?? null : block.choiceImages?.[index] ?? null);
  return { ...block, choiceImages: choiceImages.some(Boolean) ? choiceImages : undefined };
}
export function removeLessonUpload(blocks: LessonContentBlock[], uploadId: string | undefined): LessonContentBlock[] {
  return blocks.filter(block => block.type !== "media" || block.uploadId !== uploadId).map(block => {
    if (block.type !== "question") return block;
    const choiceImages = block.choiceImages?.map(image => image?.uploadId === uploadId ? null : image);
    return { ...block, promptImage: block.promptImage?.uploadId === uploadId ? undefined : block.promptImage, choiceImages: choiceImages?.some(Boolean) ? choiceImages : undefined };
  });
}

/** Replacing/removing the last question use must not reappear as a legacy appended image. */
export function retainQuestionResources(before: LessonContentBlock[], after: LessonContentBlock[], resources: LessonResource[]): LessonResource[] {
  const previous = new Set(before.flatMap(block => block.type === "question" ? questionImages(block).map(image => image.uploadId) : []));
  const retained = new Set(after.flatMap(lessonBlockUploadIds));
  return resources.filter(resource => !resource.uploadId || !previous.has(resource.uploadId) || retained.has(resource.uploadId));
}
