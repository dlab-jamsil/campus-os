import type {
  LessonAnswerRule,
  LessonQuestionBlock,
} from "../../entities/lesson/learning";
import type { LessonUnit } from "../../entities/models";
import { retainQuestionResources } from "../../entities/lesson/question-images";
import { LessonMedia } from "./LessonMedia";
import { ExerciseGuideFields } from "./ExerciseGuideFields";
import type { PageGuideEditor } from "./usePageGuideEditor";
import { QuestionImageField, type QuestionImageTarget } from "./QuestionImageField";
import { ArrowUp, ArrowDown, Plus, Trash2 } from "lucide-react";
import styles from "./ClassroomQuizEditor.module.css";
import { IconButton } from "../../shared/ui/IconButton";

export function ClassroomQuizEditor({
  block,
  unit,
  change,
  guide, advanced, onImage,
}: {
  block: LessonQuestionBlock;
  unit: LessonUnit;
  change: (update: (unit: LessonUnit) => LessonUnit) => void;
  guide: PageGuideEditor; advanced: boolean; onImage: (target: QuestionImageTarget) => void;
}) {
  const rule = unit.answerRules?.find((r) => r.blockId === block.id);
  const edit = (patch: Partial<LessonQuestionBlock>, answers?: string[]) =>
    change((current) => {
      const previous = current.answerRules?.find((r) => r.blockId === block.id);
      const next: LessonAnswerRule = {
        blockId: block.id,
        caseSensitive: false,
        ...previous,
        ...(patch.kind === "choice" && { compactText: undefined }),
        acceptedAnswers: answers ?? previous?.acceptedAnswers ?? [],
      };
      const blocks = current.blocks.map(item => item.id === block.id && item.type === "question" ? { ...item, ...patch } : item);
      return {
        ...current, blocks,
        resources: retainQuestionResources(current.blocks, blocks, current.resources),
        answerRules: answers
          ? [
              ...(current.answerRules ?? []).filter(
                (r) => r.blockId !== block.id,
              ),
              next,
            ]
          : current.answerRules,
      };
    });
  const imageField = (index?: number) => <QuestionImageField label={index === undefined ? "문제 이미지" : `보기 ${index + 1} 이미지`}
    image={index === undefined ? block.promptImage : block.choiceImages?.[index] ?? undefined} resources={unit.resources}
    onUpload={() => onImage({blockId:block.id, choiceIndex:index})} onChange={image => {
      if (index === undefined) edit({promptImage:image});
      else edit({choiceImages:block.choices.map((_,i) => i === index ? image ?? null : block.choiceImages?.[i] ?? null)});
    }}/>;
  const moveChoice = (index: number, offset: number) => {
    const choices = [...block.choices], images = choices.map((_,i) => block.choiceImages?.[i] ?? null);
    const next = index + offset;
    [choices[index],choices[next]] = [choices[next],choices[index]];
    [images[index],images[next]] = [images[next],images[index]];
    edit({choices, choiceImages:images.some(Boolean) ? images : undefined});
  };
  return (
    <div className={styles.quiz}>
      {!advanced && <div className={styles.kinds}>
        {(["short", "choice"] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={block.kind === kind}
            onClick={() => {
              if (block.kind !== kind)
                edit(
                  {
                    kind,
                    choices: kind === "choice" ? ["", ""] : [],
                    choiceImages: undefined,
                  },
                  [],
                );
            }}
          >
            {kind === "short" ? "단답형" : "객관식"}
          </button>
        ))}
      </div>}
      <label>
        문제
        <textarea
          aria-label="문제 내용" value={block.prompt}
          maxLength={10000}
          rows={2}
          onChange={(e) => edit({ prompt: e.target.value })}
        />
      </label>
      {advanced ? imageField() : block.promptImage && <LessonMedia {...block.promptImage}/>}
      {block.kind === "choice" ? (
        <fieldset>
          <legend>보기 · 정답에 표시하세요</legend>
          {block.choices.map((choice, i) => (
            <div key={i} className={styles.choice}>
              <label className={styles.answerTarget}><input
                type="radio"
                name={"correct-" + block.id}
                aria-label={`${i + 1}번을 정답으로`}
                disabled={!choice.trim()}
                checked={!!choice && rule?.acceptedAnswers?.[0] === choice}
                onChange={() => edit({}, [choice])}
              /></label>
              <span>{i + 1}</span>
              <input
                aria-label={`보기 ${i + 1} 내용`}
                value={choice}
                maxLength={1000}
                onChange={(e) => {
                  const value = e.target.value;
                  edit(
                    {
                      choices: block.choices.map((c, n) =>
                        n === i ? value : c,
                      ),
                    },
                    rule?.acceptedAnswers.includes(choice)
                      ? [value]
                      : undefined,
                  );
                }}
              />
              <IconButton className={styles.remove} label={`보기 ${i + 1} 삭제`} disabled={block.choices.length <= 2}
                onClick={() => {
                  const choices = block.choices.filter((_, index) => index !== i);
                  edit({ choices, choiceImages: block.choiceImages?.filter((_, index) => index !== i) },
                    rule?.acceptedAnswers.filter(answer => choices.includes(answer)));
                }}><Trash2 aria-hidden="true" size={16}/></IconButton>
              {advanced && <div className={styles.choiceOptions}><button type="button" disabled={!i} aria-label={`보기 ${i+1} 위로 이동`} onClick={()=>moveChoice(i,-1)}><ArrowUp size={16}/></button><button type="button" disabled={i+1===block.choices.length} aria-label={`보기 ${i+1} 아래로 이동`} onClick={()=>moveChoice(i,1)}><ArrowDown size={16}/></button>{imageField(i)}</div>}
              {!advanced && block.choiceImages?.[i] && (
                <LessonMedia {...block.choiceImages[i]!} />
              )}
            </div>
          ))}
          <button
            type="button"
            disabled={block.choices.length >= 10}
            onClick={() =>
              edit({
                choices: [...block.choices, ""],
                choiceImages: block.choiceImages && [
                  ...block.choiceImages,
                  null,
                ],
              })
            }
          >
            <Plus size={15}/> 보기 추가
          </button>
        </fieldset>
      ) : (
        <label>
          정답 · 한 줄에 하나씩
          <textarea aria-label={`${block.prompt} 허용 정답`}
            value={(rule?.acceptedAnswers ?? []).join("\n")}
            onChange={(e) => edit({}, e.target.value.split("\n"))}
          />
        </label>
      )}
      {advanced && block.kind === "short" && (["caseSensitive","compactText"] as const).map(key => <label key={key}><input type="checkbox" checked={rule?.[key] ?? false}
        onChange={e => { const checked=e.target.checked; change(current => {
          const existing=current.answerRules?.find(item=>item.blockId===block.id);
          return {...current,answerRules:[...(current.answerRules ?? []).filter(item=>item.blockId!==block.id),{blockId:block.id,caseSensitive:false,acceptedAnswers:[],...existing,[key]:checked}]};
        }); }}/>{key === "caseSensitive" ? "대소문자 구분" : "모든 공백과 따옴표 모양 무시"}</label>)}
      <ExerciseGuideFields model={guide} code={false} />
    </div>
  );
}
