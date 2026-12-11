import { questionImages } from "./question-images";
import { lessonImageWidthSuffix } from "./media-size";
import type { Lesson, LessonContentBlock, LessonResource } from "../models";
import { getLessonUnitBlocks, getLessonUnits, lessonBlocksToMarkdown } from "./lesson-content";
import { MARKDOWN_PAGE_MARKER } from "./markdown-format";

export type LessonExportAsset = { uploadId: string; path: string; name: string; sizeBytes: number };
export type LessonExportPlan = { documents: { path: string; text: string }[]; assets: LessonExportAsset[] };
export const LESSON_EXPORT_MAX_BYTES = 250 * 1024 * 1024;
export function exportFileName(title: string) {
  const encoder = new TextEncoder();
  const clean = new TextDecoder().decode(encoder.encode(title)).normalize("NFC")
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, "-").replace(/^\.+|[. ]+$/g, "").trim();
  let result = ""; let bytes = 0;
  for (const character of clean) {
    bytes += encoder.encode(character).length;
    if (bytes > 180) break; // Leave room for sequence, upload ID and extension on 255-byte filesystems.
    result += character;
  }
  return result || "교안";
}
const assetFileName = (name: string) => {
  const extension = name.match(/\.[a-zA-Z0-9]{1,10}$/)?.[0] ?? "";
  return extension ? `${exportFileName(name.slice(0, -extension.length))}${extension}` : exportFileName(name);
};
const singleLine = (text: string) => text.replace(/[\r\n]+/g, " ");
const label = (text: string) => singleLine(text).replace(/[\[\]\\<>]/g, "");
const html = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fileLink = (path: string) => path.split("/").map(part => encodeURIComponent(part).replace(/[()]/g, char => char === "(" ? "%28" : "%29")).join("/");
const safeLink = (href?: string) => { try { const url = new URL(href ?? ""); return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href.replace(/[()]/g, encodeURIComponent) : ""; } catch { return ""; } };

export function planLessonMarkdownExport(chapters: Lesson[]): LessonExportPlan {
  const assets = new Map<string, LessonExportAsset>();
  for (const chapter of chapters) for (const unit of getLessonUnits(chapter)) for (const resource of unit.resources) {
    if (resource.kind !== "file") continue;
    if (!resource.uploadId || !/^[1-9][0-9]{0,17}$/.test(resource.uploadId)) throw new Error(`‘${resource.title}’의 원본 파일을 찾을 수 없습니다. 자료를 다시 첨부한 뒤 다운로드해 주세요.`);
    if (!assets.has(resource.uploadId)) assets.set(resource.uploadId, {
      uploadId: resource.uploadId, path: `assets/${resource.uploadId}-${assetFileName(resource.fileName || resource.title)}`,
      name: resource.fileName || resource.title, sizeBytes: resource.sizeBytes ?? 0,
    });
  }
  if ([...assets.values()].reduce((sum, asset) => sum + asset.sizeBytes, 0) > LESSON_EXPORT_MAX_BYTES) throw new Error("첨부 원본이 250MiB를 넘습니다. 다운로드 범위에서 챕터를 하나씩 선택해 주세요.");
  const resourceMarkdown = (resource: LessonResource, alt = resource.title, widthPercent?: number) => {
    if (resource.kind === "link") { const url = safeLink(resource.href); return url ? `[${label(alt)}](<${url}>)` : label(alt); }
    const asset = assets.get(resource.uploadId ?? "");
    if (!asset) throw new Error(`‘${alt}’의 원본 파일을 찾을 수 없습니다.`);
    const path = fileLink(asset.path);
    if (resource.contentType?.startsWith("image/")) return `![${label(alt)}](${path})${lessonImageWidthSuffix(widthPercent)}`;
    if (resource.contentType?.startsWith("video/")) return `<video controls src="${html(path)}" aria-label="${html(alt)}"></video>\n\n[${label(alt)} · 영상 열기](${path})`;
    return `[${label(alt)}](${path})`;
  };
  const documents = chapters.map((chapter, index) => {
    const pages = getLessonUnits(chapter).map(unit => {
      const placed = new Set<string>();
      const blocks = getLessonUnitBlocks(unit).map((block: LessonContentBlock) => {
        if (block.type === "question") {
          for (const image of questionImages(block)) {
            if (!unit.resources.some(resource => resource.kind === "file" && resource.uploadId === image.uploadId)) throw new Error(`‘${unit.title}’ 페이지의 문제 이미지 연결을 확인한 뒤 다시 다운로드해 주세요.`);
            placed.add(image.uploadId);
          }
        }
        if (block.type !== "media") return lessonBlocksToMarkdown([block]);
        const resource = unit.resources.find(item => item.kind === "file" && item.uploadId === block.uploadId);
        if (!resource) throw new Error(`‘${unit.title}’ 페이지의 이미지·영상 연결을 확인한 뒤 다시 다운로드해 주세요.`);
        placed.add(block.uploadId);
        return resourceMarkdown(resource, resource.contentType?.startsWith("image/") ? block.alt : block.alt || resource.title, block.widthPercent);
      });
      const extras = unit.resources.filter(resource => !resource.uploadId || !placed.has(resource.uploadId)).map(resource => resourceMarkdown(resource));
      return `${MARKDOWN_PAGE_MARKER}\n## ${singleLine(unit.title)}\n\n${[...blocks, ...extras].join("\n\n")}`;
    });
    const external = chapter.kind === "external" ? safeLink(chapter.href) : "";
    return { path: `${String(index + 1).padStart(2, "0")}-${exportFileName(chapter.title)}.md`, text: `# ${singleLine(chapter.title)}\n\n${external ? `[외부 교안 열기](<${external}>)` : pages.join("\n\n")}\n` };
  });
  return { documents, assets: [...assets.values()] };
}

export const LESSON_EXPORT_README = `교안 Markdown 다운로드

번호 순서대로 챕터를 읽으세요. 파일 하나가 챕터이며 ## 제목이 페이지 제목입니다.
본문 소제목과 구분하려고 페이지 제목 앞에 <!-- campus-os:page --> 표시를 넣었습니다.
assets 폴더의 첨부 원본과 Markdown 파일은 같은 상대 위치를 유지하세요.
이미지는 Markdown 미리보기로, 영상은 HTML을 지원하는 뷰어 또는 영상 열기 링크로 볼 수 있습니다.
이미지 뒤의 {width=60%}는 이 서비스의 크기 설정입니다. 외부 Markdown 뷰어는 이를 지원하지 않을 수 있습니다.
글자 크기는 [size=24]글[/size]로 보존합니다. 크기·색상과 문제 블록은 이 서비스 전용 문법입니다.
MOV 등 영상의 재생 가능 여부는 뷰어와 코덱에 따라 달라집니다.

다시 가져오기
ZIP을 푼 뒤 .md 파일을 선택하세요. 페이지 구분과 코드 용도는 유지합니다.
이미지·영상 등 첨부 파일은 자동 업로드되지 않습니다. 원본을 본문에서 다시 삽입하세요.
문제와 문제 이미지는 :::question 형식으로 보존하며 원본 파일은 assets의 업로드 번호로 찾을 수 있습니다. 정답·채점·완료 조건은 다시 설정하세요.
외부 교안 링크는 일반 본문으로 가져옵니다.

저장된 본문과 첨부 원본(초안·강사 전용 포함)을 내보냅니다.
정답·채점 설정, 공개 설정, 과정·수업 연결, 학생 답안·학습 기록은 포함하지 않습니다.
전체 서비스 데이터의 백업 파일은 아닙니다.
`;
