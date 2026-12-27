import type { Lesson, LessonCollection, LessonContentBlock, LessonUnit } from "../../models";
import { legacyMarkdownToBlocks } from "../lesson-content";
import type { LessonAudienceDto, LessonCollectionDto, LessonDto, LessonUnitDto } from "./lesson-material-dto";

const audienceLabels: Record<LessonAudienceDto, "학생 공개" | "강사 전용"> = {
  STUDENT: "학생 공개",
  INSTRUCTOR: "강사 전용",
};

const legacyBlocks = (unitId: number, content: string | null): LessonContentBlock[] => content
  ? legacyMarkdownToBlocks(content, `legacy-${unitId}`)
  : [];

const mapUnit = (unit: LessonUnitDto): LessonUnit => ({
  ...(unit.studyOptions ? { studyOptions: unit.studyOptions } : {}),
  ...(unit.settings ? {settings:unit.settings} : {}),
  id: String(unit.id),
  sequence: unit.sequence,
  title: unit.title,
  legacyContent: unit.content ?? undefined,
  contentSchemaVersion: unit.contentSchemaVersion ?? undefined,
  blocks: unit.contentBlocks ?? legacyBlocks(unit.id, unit.content),
  resources: [...unit.attachments].sort((left, right) => left.sequence - right.sequence).map((attachment) => ({
    id: String(attachment.id), uploadId: attachment.uploadId ? String(attachment.uploadId) : undefined,
    sequence: attachment.sequence, title: attachment.name,
    kind: attachment.type === "LINK" ? "link" : "file", href: attachment.url,
    fileName: attachment.originalFileName ?? undefined, contentType: attachment.contentType ?? undefined,
    sizeBytes: attachment.sizeBytes ?? undefined, visibility: audienceLabels[attachment.visibility],
  })),
  gradingRules: unit.gradingRules ?? undefined,
  answerRules: unit.answerRules ?? undefined,
});

export const mapLesson = (dto: LessonDto, courseName?: string): Lesson => {
  const units = dto.type === "DOCUMENT"
    ? [...dto.units].sort((left, right) => left.sequence - right.sequence).map(mapUnit)
    : [];
  const unit = units[0];
  return {
    id: String(dto.id), courseId: dto.courseId ? String(dto.courseId) : undefined, version: dto.version,
    unitId: unit?.id, unitTitle: unit?.title, legacyContent: unit?.legacyContent,
    stageIds: dto.stageIds.map(String), classIds: dto.classIds.map(String),
    title: dto.title, course: courseName ?? "", level: dto.stageIds.length ? `${dto.stageIds.length}개 단계` : "전체 단계",
    visibility: audienceLabels[dto.audience], summary: dto.description ?? "", tags: dto.tags,
    kind: dto.type === "EXTERNAL" ? "external" : "document", href: dto.externalUrl ?? undefined,
    units,
    contentSchemaVersion: unit?.contentSchemaVersion,
    blocks: unit?.blocks,
    resources: unit?.resources ?? [],
    sections: [],
  };
};

export const mapLessonCollection = (dto: LessonCollectionDto, courseName?: string): LessonCollection => ({
  allStudents: dto.allStudents, published: dto.published,
  id: String(dto.id), courseId: dto.courseId ? String(dto.courseId) : undefined, version: dto.version, displayOrder: dto.displayOrder,
  title: dto.title, course: courseName ?? "", summary: dto.summary ?? "",
  lessonIds: [...dto.items].sort((left, right) => left.sequence - right.sequence).map((item) => String(item.lessonId)),
});
