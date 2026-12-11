import { lessonBlockUploadIds } from "./question-images";
import type { LessonContentBlock, LessonResource, LessonUnit } from "../models";
import { isLessonMedia } from "./api/lesson-media-repository";
import { getLessonUnitBlocks } from "./lesson-content";

export function isInlineLessonResource(resource: LessonResource): resource is LessonResource & { uploadId: string } {
  return resource.kind === "file" && Boolean(resource.uploadId) && isLessonMedia(resource.contentType);
}

/** Existing attachments remain readable in the page; explicitly positioned media keeps its place. */
export function getLessonReadingBlocks(unit: LessonUnit): LessonContentBlock[] {
  const media = unit.resources.filter(resource => resource.visibility === "학생 공개" && isInlineLessonResource(resource));
  const allowedIds = new Set(media.map(resource => resource.uploadId));
  const blocks = getLessonUnitBlocks(unit).filter(block => block.type !== "media" || allowedIds.has(block.uploadId));
  const placed = new Set(blocks.flatMap(lessonBlockUploadIds));
  const ids = new Set(blocks.map(block => block.id));
  const attached: LessonContentBlock[] = [];
  for (const resource of media) {
    if (!isInlineLessonResource(resource) || placed.has(resource.uploadId)) continue;
    let id = `attachment-${resource.uploadId}`;
    while (ids.has(id)) id += "-media";
    ids.add(id); placed.add(resource.uploadId);
    attached.push({ id, type: "media", uploadId: resource.uploadId, alt: resource.title });
  }
  return [...blocks, ...attached];
}
