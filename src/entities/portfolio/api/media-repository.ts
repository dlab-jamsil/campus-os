import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { createApiClient } from "../../../shared/api/api-client";
import { asEnum, asId, asIsoInstant, asRecord, asString } from "../../../shared/api/wire-contract";
import { safePortfolioUrl } from "../model";
import { studentPortfolioPath } from "./portfolio-repository";

export type PortfolioUploadPhase = "preparing" | "uploading" | "completing";
export type PortfolioUploadInput = { studentId: string; file: File; onPhase?: (phase: PortfolioUploadPhase) => void };
export type PortfolioUpload = { id: string; studentId: string; mediaType: "IMAGE" | "VIDEO" };
export async function uploadPortfolioMedia(requester: AuthenticatedRequester, studentId: string, file: File, onPhase?: (phase: PortfolioUploadPhase) => void): Promise<PortfolioUpload> {
  const video = ["video/mp4", "video/webm"].includes(file.type);
  if ((!video && !["image/png", "image/jpeg", "image/webp"].includes(file.type)) || file.size === 0 || file.size > (video ? 200 : 10) * 1024 * 1024) throw new Error("영상은 MP4·WebM 200MB 이하, 이미지는 PNG·JPEG·WebP 10MB 이하로 선택해 주세요.");
  onPhase?.("preparing");
  const base = studentPortfolioPath(studentId);
  const response = asRecord((await requester.request(`${base}/media-uploads`, { method: "POST", body: { contentType: file.type, sizeBytes: file.size } })).data);
  const id = String(asId(response.id, "id"));
  try {
    asEnum(response.method, ["PUT"] as const, "method");
    asEnum(response.state, ["UPLOADING"] as const, "state");
    asIsoInstant(response.uploadExpiresAt, "uploadExpiresAt");
    asIsoInstant(response.expiresAt, "expiresAt");
    if (asString(response.contentType, "contentType") !== file.type || asId(response.sizeBytes, "sizeBytes") !== file.size) throw new Error("업로드 정보를 확인하지 못했어요. 다시 선택해 주세요.");
    const uploadUrl = asString(response.uploadUrl, "uploadUrl");
    const localPath = `${base}/media-uploads/${id}/content`;
    onPhase?.("uploading");
    if (uploadUrl === `/api${localPath}` || uploadUrl === localPath) {
      await requester.request(localPath, { method: "PUT", body: file, headers: { "Content-Type": file.type }, timeoutMs: 600_000 });
    } else {
      const safe = safePortfolioUrl(uploadUrl);
      if (!safe) throw new Error("업로드 주소를 확인하지 못했어요.");
      const url = new URL(safe);
      await createApiClient({ baseUrl: url.origin }).request(`${url.pathname}${url.search}`, { method: "PUT", body: file, headers: { "Content-Type": file.type }, credentials: "omit", referrerPolicy: "no-referrer", timeoutMs: 600_000 });
    }
    onPhase?.("completing");
    await requester.request(`${base}/media-uploads/${id}/complete`, { method: "POST" });
    return { id, studentId, mediaType: video ? "VIDEO" : "IMAGE" };
  } catch {
    // Release a failed temporary upload so retry can allocate a fresh slot.
    await requester.request(`${base}/media-uploads/${id}/revoke`, { method: "POST" }).catch(() => undefined);
    // Never surface a signed bearer URL through a transport error.
    throw new Error("파일 업로드를 완료하지 못했어요. 파일을 다시 선택해 주세요.");
  }
}
