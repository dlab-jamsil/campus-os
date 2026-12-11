import { parseLessonQuestion } from "./question-images";
import { isLessonImageWidth, isLessonImageCrop } from "./media-size";
import type { LessonContentBlock } from "../models";
import { WireContractError, asArray, asBoolean, asEnum, asId, asInteger, asRecord, asString } from "../../shared/api/wire-contract";
const blockTypes = ["heading", "paragraph", "list", "code", "output", "practice", "callout", "media", "question", "table", "divider"] as const;
const codeLanguages = ["python", "javascript", "typescript", "html", "css", "text"] as const;
const listStyles = ["unordered", "ordered"] as const;
const calloutTones = ["info", "tip", "warning"] as const;
const parseTextList = (value: unknown, path: string) => asArray(value, path).map((item, index) => asString(item, `${path}[${index}]`));
const parseBlockValue = (value: unknown, path: string): LessonContentBlock => {
  const item = asRecord(value, path);
  const id = asString(item.id, `${path}.id`);
  if (!/^[A-Za-z0-9._:-]{1,100}$/.test(id)) throw new WireContractError(`${path}.id`, "stable block ID");
  const type = asEnum(item.type, blockTypes, `${path}.type`);
  switch (type) {
    case "divider": return { id, type };
    case "table": {
      const rows = asArray(item.rows, `${path}.rows`).map((row, index) => parseTextList(row, `${path}.rows[${index}]`));
      if (rows.flat().reduce((sum, cell) => sum + cell.length, 0) > 100000 || !rows.length || rows.length > 100 || !rows[0].length || rows[0].length > 20 || rows.some(row => row.length !== rows[0].length || row.some(cell => cell.length > 5000))) throw new WireContractError(path, "rectangular table with 1–100 rows and 1–20 columns");
      return { id, type, rows, header: asBoolean(item.header, `${path}.header`) };
    }
    case "heading": {
      const level = asInteger(item.level, `${path}.level`);
      if (level !== 2 && level !== 3) throw new WireContractError(`${path}.level`, "2 | 3");
      return { id, type, level, text: asString(item.text, `${path}.text`) };
    }
    case "question": {
      const question = parseLessonQuestion(item);
      if (!question) throw new WireContractError(path, "question with valid image metadata");
      return question;
    }
    case "media": {
      if (item.widthPercent !== undefined && !isLessonImageWidth(item.widthPercent)) throw new WireContractError(`${path}.widthPercent`, "integer from 20 to 100");
      if (item.crop !== undefined && !isLessonImageCrop(item.crop)) throw new WireContractError(`${path}.crop`, "crop inside original image");
      return { ...(item.crop === undefined ? {} : { crop: item.crop }), id, type, uploadId: String(asId(Number(item.uploadId), `${path}.uploadId`)), alt: asString(item.alt, `${path}.alt`), ...(item.widthPercent === undefined ? {} : { widthPercent: item.widthPercent }) };
    }
    case "paragraph": return { id, type, text: asString(item.text, `${path}.text`) };
    case "list": return { id, type, style: asEnum(item.style, listStyles, `${path}.style`), items: parseTextList(item.items, `${path}.items`) };
    case "code": return { id, type, language: asEnum(item.language, codeLanguages, `${path}.language`), code: asString(item.code, `${path}.code`), ...(item.purpose === undefined ? {} : { purpose: asEnum(item.purpose, ["example", "practice"] as const, `${path}.purpose`) }) };
    case "output": return { id, type, text: asString(item.text, `${path}.text`) };
    case "practice": return { id, type, title: asString(item.title, `${path}.title`), body: asString(item.body, `${path}.body`) };
    case "callout": return { id, type, tone: asEnum(item.tone, calloutTones, `${path}.tone`), title: asString(item.title, `${path}.title`), body: asString(item.body, `${path}.body`) };
  }
};

export const parseLessonBlock = (value: unknown, path = "block"): LessonContentBlock => {
  const item = asRecord(value, path);
  const block = parseBlockValue(value, path);
  const align = item.align === undefined ? undefined : asEnum(item.align, ["left", "center", "right"] as const, `${path}.align`);
  const title = item.tabTitle === undefined ? undefined : asString(item.tabTitle, `${path}.tabTitle`);
  if (title !== undefined && (title.length > 80 || !["code", "question", "practice"].includes(block.type))) throw new WireContractError(path, "problem tab name up to 80 characters");
  const foldEnd = item.foldEnd === undefined ? undefined : asString(item.foldEnd, path + ".foldEnd");
  const projectKey = item.projectKey === undefined ? undefined : asString(item.projectKey, path + ".projectKey");
  const speakerSide = item.speakerSide === undefined ? undefined : asEnum(item.speakerSide, ["left","right"] as const, path + ".speakerSide");
  if (foldEnd !== undefined && (block.type !== "heading" || !/^[A-Za-z0-9._:-]{1,100}$/.test(foldEnd))) throw new WireContractError(path,"valid disclosure end");
  if (projectKey !== undefined && (block.type !== "callout" || !/^[A-Za-z0-9_-]{1,100}$/.test(projectKey))) throw new WireContractError(path,"valid project key");
  if (item.presentation !== undefined && (block.type !== "code" || item.presentation !== "idle")) throw new WireContractError(path,"valid code presentation");
  return { ...block, ...(item.presentation === "idle" && {presentation: "idle" as const}), ...(foldEnd && {foldEnd}), ...(projectKey && {projectKey}), ...(speakerSide && {speakerSide}), ...(align === undefined ? {} : { align }), ...(title === undefined ? {} : { tabTitle: title }) };
};

export const parseLessonBlocks = (value: unknown, path: string) => {
  if (value === null) return null;
  const blocks = asArray(value, path).map((item, index) => parseLessonBlock(item, `${path}[${index}]`));
  const ids = new Set(blocks.map((block) => block.id));
  if (ids.size !== blocks.length) throw new WireContractError(path, "blocks with unique IDs");
  return blocks;
};
