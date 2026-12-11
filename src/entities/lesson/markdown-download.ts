import { Zip, ZipPassThrough, strToU8 } from "fflate";
import { LESSON_EXPORT_MAX_BYTES, LESSON_EXPORT_README, type LessonExportPlan } from "./markdown-export";

export type LessonAttachmentDownloader = (uploadId: string, signal: AbortSignal) => Promise<Blob>;
export async function buildLessonMarkdownZip(plan: LessonExportPlan, download: LessonAttachmentDownloader, signal: AbortSignal, onProgress: (message: string) => void): Promise<Blob> {
  const chunks: BlobPart[] = [];
  let failure: Error | null = null;
  let finished = false;
  let totalBytes = 0;
  const zip = new Zip((error, chunk, final) => {
    if (error) failure = error;
    else chunks.push(chunk as Uint8Array<ArrayBuffer>);
    if (final) finished = true;
  });
  const check = () => { signal.throwIfAborted(); if (failure) throw failure; };
  const add = async (path: string, content: Uint8Array) => {
    check();
    const entry = new ZipPassThrough(path);
    zip.add(entry);
    const step = 1024 * 1024;
    for (let offset = 0; offset < content.length; offset += step) {
      check(); entry.push(content.subarray(offset, offset + step), offset + step >= content.length);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (!content.length) entry.push(content, true);
  };
  try {
    await add("읽어주세요.txt", strToU8(LESSON_EXPORT_README));
    for (const document of plan.documents) await add(document.path, strToU8(document.text));
    for (const [index, asset] of plan.assets.entries()) {
      check(); onProgress(`첨부 원본 ${index + 1}/${plan.assets.length} 준비 중 · ${asset.name}`);
      let blob: Blob;
      try { blob = await download(asset.uploadId, signal); }
      catch (cause) { check(); throw new Error(`‘${asset.name}’을 내려받지 못했습니다. ${cause instanceof Error ? cause.message : "연결을 확인해 주세요."}`); }
      check(); totalBytes += blob.size;
      if (totalBytes > LESSON_EXPORT_MAX_BYTES) throw new Error("첨부 원본이 250MiB를 넘습니다. 챕터별로 다운로드해 주세요.");
      if (!blob.size || (asset.sizeBytes > 0 && blob.size !== asset.sizeBytes)) throw new Error(`‘${asset.name}’의 파일 크기가 저장된 정보와 다릅니다. 자료를 확인한 뒤 다시 시도해 주세요.`);
      await add(asset.path, new Uint8Array(await blob.arrayBuffer()));
    }
    check(); onProgress("ZIP 파일 마무리 중…"); zip.end(); check();
    if (!finished) throw new Error("ZIP 파일을 만들지 못했습니다. 다시 시도해 주세요.");
    return new Blob(chunks, { type: "application/zip" });
  } finally { zip.terminate(); }
}
