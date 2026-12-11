import { isQuestionImageResource, questionImages, parseLessonQuestion } from "./question-images";
import { isLessonImageWidth } from "./media-size";
import type { Lesson } from "../models";
import { getLessonUnits } from "./lesson-content";
import { isLessonPracticeCode } from "./code-purpose";

export type LessonValidationIssue = { key: string; message: string; unitIndex?: number; tab: "content" | "practice" | "grading" | "resources" };
export const lessonFieldKey = (unitIndex: number, field: string) => `unit.${unitIndex}.${field}`;

/** Import preflight for size and structural limits only; incomplete content is a valid draft. */
export function validateLesson(lesson: Lesson): LessonValidationIssue[] {
  const issues: LessonValidationIssue[] = [];
  const add = (key: string, message: string, unitIndex?: number, tab: LessonValidationIssue["tab"] = "content") => { if (!issues.some(issue => issue.key === key)) issues.push({ key, message, unitIndex, tab }); };
  const text = (key: string, value: string, label: string, max: number, unitIndex?: number, tab?: LessonValidationIssue["tab"]) => {
    if (value.length > max) add(key, `${label} ${max.toLocaleString("ko-KR")}자 이내로 입력해 주세요.`, unitIndex, tab);
  };
  text("title", lesson.title.trim(), "챕터명을", 150);
  text("summary", lesson.summary.trim(), "챕터 설명을", 10000);
  const units = getLessonUnits(lesson);
  if (units.length > 100) add("units", "챕터에는 페이지를 100개까지 추가할 수 있습니다.");
  units.forEach((unit, unitIndex) => {
    const key = (field: string) => lessonFieldKey(unitIndex, field);
    text(key("title"), unit.title.trim(), "페이지 제목을", 150, unitIndex);
    if (unit.blocks.length > 100) add(key("blocks"), "페이지에는 블록을 100개까지 추가할 수 있습니다. 일부 내용을 다른 페이지로 옮겨 주세요.", unitIndex);
    const ids = new Set<string>();
    unit.blocks.forEach(block => {
      const field = (name: string) => key(`block.${block.id}.${name}`);
      const tab = isLessonPracticeCode(block) ? "practice" : "content";
      const check = (name: string, value: string, label: string, max = 100000) => text(field(name), value, label, max, unitIndex, tab);
      if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(block.id) || ids.has(block.id)) add(key("blocks"), "블록 식별자가 중복되거나 올바르지 않습니다. Markdown의 코드·문제 식별자를 확인해 주세요.", unitIndex);
      ids.add(block.id);
      switch (block.type) {
        case "heading": check("text", block.text, "제목을"); break;
        case "paragraph": check("text", block.text, "본문을"); break;
        case "output": check("text", block.text, "실행 결과를"); break;
        case "code": check("code", block.code, "코드를"); break;
        case "practice": case "callout": check("title", block.title, "제목을"); check("body", block.body, "안내 내용을"); break;
        case "list":
          if (block.items.length > 100) add(field("items"), "목록은 100줄 이내로 입력해 주세요.", unitIndex);
          else if (block.items.some(item => item.length > 5000)) add(field("items"), "목록의 각 항목을 5,000자 이내로 입력해 주세요.", unitIndex);
          break;
        case "media":
          text(field("alt"), block.alt, "이미지·영상 설명을", 100000, unitIndex, tab);
          if (block.widthPercent !== undefined && !isLessonImageWidth(block.widthPercent)) add(field("widthPercent"), "이미지 크기는 20~100%의 정수로 설정해 주세요.", unitIndex);
          if (!unit.resources.some(resource => resource.uploadId === block.uploadId)) add(field("alt"), "연결된 파일이 없습니다. 이 블록을 삭제한 뒤 이미지·영상을 다시 추가해 주세요.", unitIndex);
          break;
        case "question": {
          text(field("prompt"), block.prompt, "문제 내용을", 10000, unitIndex, tab);
          if (!parseLessonQuestion(block)) add(field("prompt"), "문제 이미지 설정이 올바르지 않습니다. 이미지와 크기를 다시 선택해 주세요.", unitIndex);
          for (const image of questionImages(block)) {
            if (!unit.resources.some(resource => resource.uploadId === image.uploadId && isQuestionImageResource(resource))) add(field("prompt"), "연결된 학생 공개 이미지가 없습니다. 문제와 보기에서 이미지를 다시 선택해 주세요.", unitIndex);
          }
          if (block.kind === "choice" && (block.choices.length > 10 || block.choices.some(choice => choice.length > 1000))) add(field("choices"), "선택지는 10개까지, 각 선택지는 1,000자까지 입력할 수 있습니다.", unitIndex);
          if (block.kind !== "essay") {
            const answers = unit.answerRules?.find(rule => rule.blockId === block.id)?.acceptedAnswers ?? [];
            if (answers.length > 20 || answers.some(answer => answer.length > 1000)) add(field("answers"), "허용 정답은 20개까지, 각 정답은 1,000자까지 입력할 수 있습니다.", unitIndex, "grading");
          }
          break;
        }
      }
    });
    const pythonIds = new Set(unit.blocks.filter(block => isLessonPracticeCode(block) && block.language === "python").map(block => block.id));
    if ((unit.gradingRules?.length ?? 0) > 20) add(key("grading"), "제출형 코드 실습은 페이지당 20개까지 설정할 수 있습니다.", unitIndex, "grading");
    unit.gradingRules?.forEach(rule => {
      if (!pythonIds.has(rule.blockId)) add(key("grading"), "연결된 Python 실습이 없습니다. 끊긴 채점 규칙을 해제하거나 코드 식별자를 복원해 주세요.", unitIndex, "grading");
      if (rule.tests.length > 20) add(key("grading"), "채점 테스트는 실습당 20개까지 설정할 수 있습니다.", unitIndex, "grading");
      rule.tests.forEach((test, index) => {
        text(key(`block.${rule.blockId}.test.${index}.input`), test.input, "테스트 입력을", 10000, unitIndex, "grading");
        text(key(`block.${rule.blockId}.test.${index}.expectedOutput`), test.expectedOutput, "기대 출력을", 100000, unitIndex, "grading");
      });
    });
    if (unit.resources.length > 50) add(key("resources"), "첨부 자료는 페이지당 50개까지 추가할 수 있습니다.", unitIndex, "resources");
  });
  return issues;
}
