import { rethrowLessonError } from "./lesson-errors";
import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { ApiError } from "../../../shared/api/api-error";
import type { Lesson, LessonAttachmentUpload, LessonCodeRunInput, LessonCodeRunResult, LessonCodeRuntime, LessonCodeSubmissionInput, LessonCodeSubmissionResult, LessonCollection, LessonCollectionClassAssignment, LessonProgress, LessonUnit } from "../../models";
import { getLessonUnitBlocks, getLessonUnits } from "../lesson-content";
import {
  parseClassLessonAssignmentDto, parseLessonAttachmentUploadDto, parseLessonCollectionClassAssignmentDto, parseLessonCollectionDto, parseLessonCollectionPageDto, parseLessonDto, parseLessonPageDto, parseLessonProgressDto, parseLessonSubmissionDto,
} from "./lesson-material-dto";
import { mapLesson, mapLessonCollection } from "./lesson-material-mapper";

export type LessonRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
const PAGE_SIZE = 100;
export const LESSON_ATTACHMENT_MAX_SIZE_BYTES = 50 * 1024 * 1024;
export const LESSON_ATTACHMENT_ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "application/zip",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "text/csv",
  "text/markdown",
  "text/plain",
] as const;
const allowedAttachmentTypes = new Set<string>(LESSON_ATTACHMENT_ALLOWED_CONTENT_TYPES);
const numericId = (value: string | undefined, label: string) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(`${label} 식별자가 올바르지 않습니다.`);
  return parsed;
};
const optionalNumericId = (value: string | undefined) => value && /^\d+$/.test(value) ? Number(value) : undefined;
const audience = (visibility: string) => {
  if (visibility === "학생 공개") return "STUDENT" as const;
  if (visibility === "강사 전용" || visibility === "강사용" || visibility === "비공개") return "INSTRUCTOR" as const;
  throw new Error("작성 중 상태는 서버 API가 아직 지원하지 않습니다. 강사 전용으로 바꾼 뒤 저장해 주세요.");
};

const allPages = async <T,>(load: (page: number) => Promise<{ content: T[]; totalPages: number }>) => {
  const first = await load(0);
  const pages = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => load(index + 1)));
  return [first, ...pages].flatMap((page) => page.content);
};

export const getLessons = async (requester: LessonRequester, signal?: AbortSignal) => {
  const dtos = await allPages(async (page) => parseLessonPageDto((await requester.request(`/v1/lessons?page=${page}&size=${PAGE_SIZE}`, { signal })).data));
  return dtos.map((dto) => mapLesson(dto));
};

export const getLessonCollections = async (requester: LessonRequester, signal?: AbortSignal) => {
  const dtos = await allPages(async (page) => parseLessonCollectionPageDto((await requester.request(`/v1/lesson-collections?page=${page}&size=${PAGE_SIZE}`, { signal })).data));
  return dtos.map((dto) => mapLessonCollection(dto));
};

export type ClassLessonAssignment = { classId: string; courseId: string; lessonIds: string[] };

const mapClassLessonAssignment = (value: unknown): ClassLessonAssignment => {
  const dto = parseClassLessonAssignmentDto(value);
  return { classId: String(dto.classId), courseId: String(dto.courseId), lessonIds: dto.lessonIds.map(String) };
};

export const getClassLessonAssignment = async (requester: LessonRequester, classIdValue: string, signal?: AbortSignal) => {
  const classId = numericId(classIdValue, "수업");
  return mapClassLessonAssignment((await requester.request(`/v1/lessons/class-assignments/${classId}`, { signal })).data);
};

export const replaceClassLessonAssignment = async (requester: LessonRequester, input: { classId: string; lessonIds: string[] }) => {
  const classId = numericId(input.classId, "수업");
  const lessonIds = input.lessonIds.map((lessonId) => numericId(lessonId, "교안"));
  return mapClassLessonAssignment((await requester.request(`/v1/lessons/class-assignments/${classId}`, {
    method: "PUT",
    body: { lessonIds },
  })).data);
};

const mapCollectionClassAssignment = (value: unknown): LessonCollectionClassAssignment => {
  const dto = parseLessonCollectionClassAssignmentDto(value);
  return {
    collectionId: String(dto.collectionId), courseId: dto.courseId ? String(dto.courseId) : undefined, version: dto.version,
    classIds: dto.classIds.map(String), partialClassIds: dto.partialClassIds.map(String),
  };
};

export const getLessonCollectionClassAssignment = async (requester: LessonRequester, collectionIdValue: string, signal?: AbortSignal) => {
  const collectionId = numericId(collectionIdValue, "교안 컬렉션");
  return mapCollectionClassAssignment((await requester.request(`/v1/lesson-collections/${collectionId}/class-assignments`, { signal })).data);
};

export const replaceLessonCollectionClassAssignment = async (requester: LessonRequester, input: { collectionId: string; classIds: string[]; version: number }) => {
  const collectionId = numericId(input.collectionId, "교안 컬렉션");
  return mapCollectionClassAssignment((await requester.request(`/v1/lesson-collections/${collectionId}/class-assignments`, {
    method: "PUT",
    body: { classIds: input.classIds.map((classId) => numericId(classId, "수업")), version: input.version },
  })).data);
};

export const runLessonCode = async (requester: LessonRequester, input: LessonCodeRunInput): Promise<LessonCodeRunResult> => {
  const lessonId = numericId(input.lessonId, "교안");
  const unitId = numericId(input.unitId, "단원");
  const response = await requester.request<LessonCodeRunResult>(`/v1/lessons/${lessonId}/code-runs`, {
    method: "POST",
    body: { unitId, blockId: input.blockId, language: input.language, code: input.code, input: input.input },
  });
  const result = response.data;
  if (!result || typeof result.ok !== "boolean" || typeof result.message !== "string" || typeof result.output !== "string" || typeof result.state !== "object") {
    throw new Error("코드 실행 결과 형식이 올바르지 않습니다.");
  }
  return result;
};

const runtimeLanguages = new Set(["python", "javascript", "typescript", "html", "css"]);
export const getLessonCodeRuntimes = async (requester: LessonRequester, signal?: AbortSignal): Promise<LessonCodeRuntime[]> => {
  const data = (await requester.request<unknown>("/v1/lesson-code-runtimes", { signal })).data;
  if (!Array.isArray(data)) throw new Error("코드 실행 환경 정보 형식이 올바르지 않습니다.");
  return data.map((item) => {
    if (!item || typeof item !== "object") throw new Error("코드 실행 환경 정보 형식이 올바르지 않습니다.");
    const value = item as Record<string, unknown>;
    if (typeof value.version !== "string" || typeof value.language !== "string" || !runtimeLanguages.has(value.language)
      || (value.mode !== "execution" && value.mode !== "preview") || typeof value.available !== "boolean"
      || (value.failureCode !== null && typeof value.failureCode !== "string") || !value.limits || typeof value.limits !== "object") {
      throw new Error("코드 실행 환경 정보 형식이 올바르지 않습니다.");
    }
    const limits = Object.fromEntries(Object.entries(value.limits as Record<string, unknown>).map(([key, limit]) => {
      if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 0) throw new Error("코드 실행 환경 제한값이 올바르지 않습니다.");
      return [key, limit];
    }));
    return { ...(value.interactive === true ? { interactive: true } : {}), version: value.version, language: value.language, mode: value.mode, available: value.available, failureCode: value.failureCode, limits } as LessonCodeRuntime;
  });
};

export const getLessonProgress = async (requester: LessonRequester, lessonIdValue: string): Promise<LessonProgress> => {
  const lessonId = numericId(lessonIdValue, "교안");
  const dto = parseLessonProgressDto((await requester.request(`/v1/lessons/${lessonId}/progress`)).data);
  return { lessonId: String(dto.lessonId), units: dto.units.map((unit) => ({ ...unit, unitId: String(unit.unitId) })) };
};

export const submitLessonCode = async (requester: LessonRequester, input: LessonCodeSubmissionInput): Promise<LessonCodeSubmissionResult> => {
  const lessonId = numericId(input.lessonId, "교안");
  const unitId = numericId(input.unitId, "단원");
  const dto = parseLessonSubmissionDto((await requester.request(`/v1/lessons/${lessonId}/units/${unitId}/submissions`, {
    method: "POST",
    body: { submissionId: input.submissionId, blockId: input.blockId, language: input.language, code: input.code },
  })).data);
  return { ...dto, unitId: String(dto.unitId) };
};

export const completeLessonUnit = async (requester: LessonRequester, lessonIdValue: string, unitIdValue: string): Promise<LessonProgress> => {
  const lessonId = numericId(lessonIdValue, "교안");
  const unitId = numericId(unitIdValue, "단원");
  const dto = parseLessonProgressDto((await requester.request(`/v1/lessons/${lessonId}/units/${unitId}/completion`, { method: "PUT" })).data);
  return { lessonId: String(dto.lessonId), units: dto.units.map((unit) => ({ ...unit, unitId: String(unit.unitId) })) };
};

const attachmentBody = (resource: NonNullable<Lesson["resources"]>[number], index: number) => {
  const type = resource.kind === "link" ? "LINK" as const : "FILE" as const;
  const url = resource.href?.trim();
  const uploadId = optionalNumericId(resource.uploadId);
  if (!url && (type === "LINK" || uploadId === undefined)) {
    throw new Error(type === "FILE" ? "파일 업로드를 먼저 완료해 주세요." : "첨부 링크 주소를 입력해 주세요.");
  }
  if (type === "FILE" && (!resource.fileName || !resource.contentType || resource.sizeBytes === undefined)) {
    throw new Error("파일명, 형식과 크기가 모두 필요합니다.");
  }
  return {
    ...(optionalNumericId(resource.id) ? { id: optionalNumericId(resource.id) } : {}), type, name: resource.title.trim(),
    ...(url ? { url } : {}),
    visibility: audience(resource.visibility), sequence: resource.sequence ?? index + 1,
    ...(type === "FILE" ? {
      originalFileName: resource.fileName, contentType: resource.contentType, sizeBytes: resource.sizeBytes,
      ...(uploadId ? { uploadId } : {}),
    } : {}),
  };
};

export type LessonAttachmentUploadOptions = {
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
};

const validateAttachmentFile = (file: File) => {
  if (file.size < 1 || file.size > LESSON_ATTACHMENT_MAX_SIZE_BYTES) {
    throw new Error("첨부 파일은 1바이트 이상 50MiB 이하여야 합니다.");
  }
  const declaredType = file.type.toLowerCase();
  const contentType = (!declaredType || declaredType === "application/octet-stream") && /\.mov$/i.test(file.name)
    ? "video/quicktime" : declaredType;
  if (!allowedAttachmentTypes.has(contentType)) {
    throw new Error("지원하지 않는 파일 형식입니다. 문서, 이미지, MP4·WebM·MOV 영상 또는 텍스트 파일을 선택해 주세요.");
  }
  return contentType;
};

const uploadErrorKind = (status: number) => status >= 500 ? "server" as const : "http" as const;

const uploadToSignedUrl = (
  target: string,
  method: string,
  headers: Record<string, string>,
  file: File,
  { signal, onProgress }: LessonAttachmentUploadOptions,
) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) {
    reject(new ApiError({ kind: "aborted", message: "파일 업로드가 취소되었습니다." }));
    return;
  }
  const request = new XMLHttpRequest();
  let settled = false;
  const finish = (callback: () => void) => {
    if (settled) return;
    settled = true;
    signal?.removeEventListener("abort", abort);
    callback();
  };
  const abort = () => request.abort();
  request.open(method, target);
  Object.entries(headers).forEach(([name, value]) => request.setRequestHeader(name, value));
  request.upload.onprogress = (event) => {
    if (event.lengthComputable && event.total > 0) onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
  };
  request.onload = () => finish(() => {
    if (request.status >= 200 && request.status < 300) resolve();
    else reject(new ApiError({ kind: uploadErrorKind(request.status), message: "파일을 전송하지 못했습니다.", status: request.status }));
  });
  request.onerror = () => finish(() => reject(new ApiError({ kind: "network", message: "파일 저장소에 연결할 수 없습니다." })));
  request.onabort = () => finish(() => reject(new ApiError({ kind: "aborted", message: "파일 업로드가 취소되었습니다." })));
  signal?.addEventListener("abort", abort, { once: true });
  onProgress?.(0);
  request.send(file);
});

const relativeApiPath = (target: string) => target.startsWith("/api/") ? target.slice(4) : target;

const uploadFileContent = async (
  requester: LessonRequester,
  target: string,
  method: string,
  headers: Record<string, string>,
  file: File,
  options: LessonAttachmentUploadOptions,
) => {
  if (/^https?:\/\//i.test(target)) return uploadToSignedUrl(target, method, headers, file, options);
  if (!target.startsWith("/") || target.startsWith("//")) throw new Error("서버가 올바르지 않은 파일 업로드 주소를 반환했습니다.");
  options.onProgress?.(0);
  await requester.request(relativeApiPath(target), { method, headers, body: file, signal: options.signal });
  options.onProgress?.(100);
};

export const uploadLessonAttachment = async (
  requester: LessonRequester,
  file: File,
  options: LessonAttachmentUploadOptions = {},
): Promise<LessonAttachmentUpload> => {
  const contentType = validateAttachmentFile(file);
  const uploadFile = file.type.toLowerCase() === contentType ? file : new File([file], file.name, { type: contentType, lastModified: file.lastModified });
  const pending = parseLessonAttachmentUploadDto((await requester.request("/v1/lesson-attachment-uploads", {
    method: "POST",
    body: { originalFileName: file.name, contentType, sizeBytes: file.size },
    signal: options.signal,
  })).data);
  if (pending.status !== "PENDING" || !pending.uploadUrl || pending.uploadMethod !== "PUT") {
    throw new Error("서버가 올바르지 않은 파일 업로드 세션을 반환했습니다.");
  }
  await uploadFileContent(requester, pending.uploadUrl, pending.uploadMethod, pending.requiredHeaders, uploadFile, options);
  const completed = parseLessonAttachmentUploadDto((await requester.request(`/v1/lesson-attachment-uploads/${pending.id}/complete`, {
    method: "POST",
    signal: options.signal,
  })).data);
  if (completed.status !== "COMPLETED"
    || completed.id !== pending.id
    || completed.originalFileName !== file.name
    || completed.contentType.toLowerCase() !== contentType
    || completed.sizeBytes !== file.size) {
    throw new Error("완료된 파일 업로드 정보가 요청과 일치하지 않습니다.");
  }
  return {
    uploadId: String(completed.id),
    originalFileName: completed.originalFileName,
    contentType: completed.contentType,
    sizeBytes: completed.sizeBytes,
  };
};

export const unitBody = (unit: LessonUnit) => {
  const contentBlocks = getLessonUnitBlocks(unit);
  const questionIds = new Set(contentBlocks.filter(block => block.type === "question" && block.kind !== "essay").map(block => block.id));
  // Keep drafts intact during Markdown editing; discard orphan rules only when saving.
  const answerRules = unit.answerRules?.filter(rule => questionIds.has(rule.blockId)) ?? [];
  return {
    ...(optionalNumericId(unit.id) ? { id: optionalNumericId(unit.id) } : {}),
    ...(unit.studyOptions ? { studyOptions: unit.studyOptions } : {}),
    ...(unit.settings ? {settings:unit.settings} : {}),
    sequence: unit.sequence,
    title: unit.title.trim(),
    contentSchemaVersion: 1 as const,
    contentBlocks,
    attachments: unit.resources.map(attachmentBody),
    gradingRules: unit.gradingRules?.length ? unit.gradingRules : null,
    answerRules: answerRules.length ? answerRules : null,
  };
};

export const lessonBody = (lesson: Lesson) => {
  const type = lesson.kind === "external" ? "EXTERNAL" as const : "DOCUMENT" as const;
  const units = getLessonUnits(lesson);
  if (type === "DOCUMENT" && units.length === 0) throw new Error("문서 교안에는 단원이 하나 이상 필요합니다.");
  const body = {
    title: lesson.title.trim(), description: lesson.summary.trim(), type,
    externalUrl: type === "EXTERNAL" ? lesson.href?.trim() : null, audience: audience(lesson.visibility),
    stageIds: (lesson.stageIds ?? []).map((value) => numericId(value, "단계")), classIds: (lesson.classIds ?? []).map((value) => numericId(value, "반")),
    tags: lesson.tags, units: type === "DOCUMENT" ? units.map(unitBody) : [],
  };
  if (type === "EXTERNAL" && !body.externalUrl) throw new Error("외부 교안 주소를 입력해 주세요.");
  return body;
};

export const saveLessonRecord = async (requester: LessonRequester, lesson: Lesson) => {
  const updating = lesson.version !== undefined;
  const path = updating ? `/v1/lessons/${numericId(lesson.id, "교안")}` : "/v1/lessons";
  const response = await requester.request(path, { method: updating ? "PUT" : "POST", body: { ...lessonBody(lesson), ...(updating ? { version: lesson.version } : {}) } }).catch(rethrowLessonError);
  return mapLesson(parseLessonDto(response.data));
};

export const saveLessonPage = async (requester: LessonRequester, lesson: Lesson, unitId: string) => {
  const unit = lesson.units?.find(item => item.id === unitId);
  if (!unit || lesson.version === undefined) throw new Error("저장할 페이지를 다시 선택해 주세요.");
  const response = await requester.request(`/v1/lessons/${numericId(lesson.id, "교안")}/units/${numericId(unitId, "페이지")}`, {
    method: "PUT", body: { version: lesson.version, unit: unitBody(unit) },
  }).catch(rethrowLessonError);
  return mapLesson(parseLessonDto(response.data));
};

const collectionBody = (collection: LessonCollection) => ({
  title: collection.title.trim(), summary: collection.summary.trim(),
  displayOrder: collection.displayOrder ?? 0, lessonIds: collection.lessonIds.map((value) => numericId(value, "교안")),
});

export const saveLessonCollection = async (requester: LessonRequester, collection: LessonCollection) => {
  const updating = collection.version !== undefined;
  const path = updating ? `/v1/lesson-collections/${numericId(collection.id, "교안 컬렉션")}` : "/v1/lesson-collections";
  const response = await requester.request(path, { method: updating ? "PUT" : "POST", body: { ...collectionBody(collection), ...(updating ? { version: collection.version } : {}) } });
  return mapLessonCollection(parseLessonCollectionDto(response.data));
};


export const addLessonCollectionChapter = async (requester: LessonRequester, input: { collectionId: string; version: number; lesson: Lesson }) => {
  const collectionId = numericId(input.collectionId, "교안");
  const version = input.lesson.importId ? parseLessonCollectionDto((await requester.request(`/v1/lesson-collections/${collectionId}`)).data).version : input.version;
  const response = await requester.request<unknown>(`/v1/lesson-collections/${collectionId}/chapters`, {
    method: "POST", body: { version, ...(input.lesson.importId ? { requestId: input.lesson.importId } : {}), lesson: lessonBody(input.lesson) },
  });
  if (!response.data || typeof response.data !== "object") throw new Error("챕터 저장 응답이 올바르지 않습니다.");
  const data = response.data as Record<string, unknown>;
  return { lesson: mapLesson(parseLessonDto(data.lesson)), collection: mapLessonCollection(parseLessonCollectionDto(data.collection)) };
};

export const setLessonPublication = async (requester: LessonRequester, input: { collectionId: string; published: boolean; allStudents?: boolean; version: number }) => {
  const id = numericId(input.collectionId, "교안");
  return mapLessonCollection(parseLessonCollectionDto((await requester.request(`/v1/lesson-collections/${id}/publication`, {
    method: "PUT", body: { allStudents: input.allStudents, published: input.published, version: input.version },
  })).data));
};

/** 교안 상세의 챕터 목차만 읽습니다. 순서는 sequence 오름차순입니다. */
export const getLessonCollectionOutline = async (requester: LessonRequester, collectionIdValue: string, signal?: AbortSignal) => {
  const dto = parseLessonCollectionDto((await requester.request(`/v1/lesson-collections/${numericId(collectionIdValue, "교안")}`, { signal })).data);
  return { id: String(dto.id), title: dto.title, chapters: [...dto.items].sort((a, b) => a.sequence - b.sequence).map(item => item.title) };
};
