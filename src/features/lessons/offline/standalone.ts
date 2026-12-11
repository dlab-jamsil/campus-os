import { visibleLessonBlocks } from "../../../entities/lesson/page-settings";
import { parseLessonInline, type LessonInline } from "../../../entities/lesson/inline-format";
import type { Lesson, LessonCollection } from "../../../entities/models";
import type { StudioApi } from "../../../entities/lesson/classroom-studio";
import type { LessonAttachmentDownloader } from "../../../entities/lesson/markdown-download";
import { getLessonUnits, getLessonUnitBlocks } from "../../../entities/lesson/lesson-content";
import grading from "./grading.js?raw";
import runtime from "./viewer.js?raw";
import css from "./viewer.css?raw";
import { frame } from "../studio/runtime/frame";

function scriptData(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
function asData(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
export async function standalone(
  collection: LessonCollection,
  chapters: Lesson[],
  api: StudioApi,
  download: LessonAttachmentDownloader,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const catalogue = await api.load();
  signal.throwIfAborted();
  const assets: Record<string, string> = {};
  let size = 0;
  const include = async (id: string) => {
    if (assets[id]) return;
    const blob = await download(id, signal);
    signal.throwIfAborted();
    size += blob.size;
    if (size > 100 * 1024 * 1024)
      throw new Error("첨부 용량이 100MiB를 넘습니다. 챕터별로 내려받아 주세요.");
    assets[id] = await asData(blob);
  };
  const inline: Record<string, LessonInline[]> = Object.create(null);
  const keepText = (value: string) => {
    if (!value || inline[value]) return;
    const nodes = parseLessonInline(value);
    if (nodes.length !== 1 || nodes[0].type !== "text" || nodes[0].text !== value) inline[value] = nodes;
  };
  const contents = [];
  for (const [i, chapter] of chapters.entries()) {
    progress(`오프라인 교안 준비 중 · ${i + 1}/${chapters.length} 챕터`);
    const units = [];
    for (const [index, unit] of getLessonUnits(chapter).entries()) {
      const blocks = getLessonUnitBlocks({...unit,blocks:visibleLessonBlocks(unit)});
      signal.throwIfAborted();
      const placed = new Set<string>();
      for (const block of blocks) {
        if (block.type === "heading" || block.type === "paragraph") keepText(block.text);
        if (block.type === "callout" || block.type === "practice") keepText(block.body);
        if (block.type === "table") block.rows.forEach(row => row.forEach(keepText));
        if (block.type === "list") block.items.forEach(keepText);
        if (block.type === "media") {
          placed.add(block.uploadId);
          await include(block.uploadId);
        }
        if (block.type === "question")
          for (const image of [block.promptImage, ...(block.choiceImages ?? [])])
            if (image) {
              placed.add(image.uploadId);
              await include(image.uploadId);
            }
      }
      const resources = [];
      for (const resource of unit.resources) {
        if (resource.uploadId && placed.has(resource.uploadId)) continue;
        if (resource.uploadId) await include(resource.uploadId);
        resources.push({
          title: resource.title,
          fileName: resource.fileName,
          id: resource.uploadId,
          href: resource.kind === "link" ? resource.href : undefined,
        });
      }
      const guide = unit.id ? await api.guide(unit.id) : undefined;
      units.push({
        id: unit.id ?? chapter.id + "-" + index,
        title: unit.title,
        settings: unit.settings,
        blocks,
        resources,
        answers: unit.answerRules ?? [],
        tests: unit.gradingRules ?? [],
        explanation: guide?.explanation ?? "",
        afterAttempt: guide?.afterAttempt ?? false,
        sample: guide?.sampleCode ?? "",
      });
    }
    contents.push({
      id: chapter.id,
      title: chapter.title,
      units,
      href: chapter.kind === "external" ? chapter.href : undefined,
    });
  }
  const fonts = await api.fonts();
  const selected = fonts.active ? await asData(await api.fontFile(fonts.active)) : null;
  signal.throwIfAborted();
  const seed = {
    inline,
    id: collection.id,
    title: collection.title,
    chapters: contents,
    templates: catalogue.templates.map(({ key, definition }) => ({
      key,
      definition: { title: definition.title, summary: definition.summary, cats: definition.cats },
    })),
    assets,
    font: selected,
    frame,
  };
  const doc =
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>오프라인 강의실</title><style>' +
    css +
    '</style><body><header><button id="home">강의 홈</button><button id="projects">프로젝트</button><button id="mine">내 작업</button><b id="title"></b></header><main id="main"></main><div id="announcement" role="status"></div><script type="application/json" id="book">' +
    scriptData(seed) +
    "</script><script>" +
    (grading + "\n" + runtime).replace(/<\/script/gi, "<\\/script") +
    "</script></body></html>";
  return new Blob([doc], { type: "text/html;charset=utf-8" });
}
