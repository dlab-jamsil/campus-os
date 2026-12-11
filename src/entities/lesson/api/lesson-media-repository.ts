import type { LessonRequester } from "./lesson-material-repository";
import { asRecord, asNullableString, asString } from "../../../shared/api/wire-contract";

export type LessonMediaSource = { url: string; contentType: string; dispose?: () => void };
export type LessonMediaLoader = (uploadId: string, signal: AbortSignal) => Promise<LessonMediaSource>;
export const isLessonMedia = (type?: string) => ["image/gif", "image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"].includes(type ?? "");

export async function loadLessonMedia(requester: LessonRequester, uploadId: string, signal: AbortSignal): Promise<LessonMediaSource> {
  if (!/^[1-9][0-9]{0,17}$/.test(uploadId)) throw new Error("자료 식별자를 확인해 주세요.");
  const root = `/v1/lesson-attachment-files/${uploadId}`;
  const raw = asRecord((await requester.request(`${root}/media`, { signal })).data, "media");
  const contentType = asString(raw.contentType, "media.contentType");
  if (!isLessonMedia(contentType)) throw new Error("본문에서 표시할 수 없는 파일 형식입니다.");
  const signed = asNullableString(raw.url, "media.url");
  if (signed) {
    const url = new URL(signed);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("안전한 자료 주소가 아닙니다.");
    return { url: signed, contentType };
  }
  const blob = (await requester.request<Blob>(`${root}/content`, { signal, responseType: "blob", timeoutMs: 60_000 })).data;
  const url = URL.createObjectURL(blob);
  return { url, contentType, dispose: () => URL.revokeObjectURL(url) };
}

export async function downloadLessonAttachment(requester: LessonRequester, uploadId: string, signal: AbortSignal): Promise<Blob> {
  if (!/^[1-9][0-9]{0,17}$/.test(uploadId)) throw new Error("자료 식별자를 확인해 주세요.");
  return (await requester.request<Blob>(`/v1/lesson-attachment-files/${uploadId}/content`, {
    signal, responseType: "blob", timeoutMs: 120_000, headers: { accept: "application/octet-stream" },
  })).data;
}
