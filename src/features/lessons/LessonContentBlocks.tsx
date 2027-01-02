import { InlineExample } from "./InlineExample";
import { LessonDialogue } from "./LessonDialogue";
import { Link, useLocation } from "react-router-dom";
import { MessageCircle, CornerDownRight, PanelsTopLeft } from "lucide-react";
import { LessonInlineText } from "./LessonInlineText";
import { LessonQuestion } from "./LessonQuestion";
import type { LessonCodeRunInput, LessonCodeRunResult, LessonContentBlock } from "../../entities/models";
import { ExecutableCodeBlock } from "./ExecutableCodeBlock";
import { LessonMedia } from "./LessonMedia";
import { HighlightedLessonCode } from "./HighlightedLessonCode";
import styles from "./LessonContentBlocks.module.css";

const languageLabels: Record<string, string> = {
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  html: "HTML",
  css: "CSS",
  text: "Text",
};

export function LessonContentBlocks({ runtimeQuery, studyOptions, blocks, lessonId, onRunCode, onSelectCode, unitId }: { runtimeQuery?: import("../../entities/models").LessonCodeRuntimeQuery; studyOptions?: import("../../entities/lesson/page-settings").LessonStudyOptions; blocks: LessonContentBlock[]; lessonId?: string; onRunCode?: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>; onSelectCode?: (id: string) => void; unitId?: string }) {
  const location = useLocation();
  const collection = new URLSearchParams(location.search).get("collection");
  if (blocks.length === 0) return <p className={styles.empty}>아직 작성된 본문이 없습니다.</p>;

  const renderBlock = (block: LessonContentBlock, blockIndex: number) => {
        const alignment = block.align ? { textAlign: block.align } : undefined;
        switch (block.type) {
          case "question": return <LessonQuestion block={block} key={block.id} lessonId={lessonId} unitId={unitId} />;
          case "media": return <LessonMedia align={block.align} alt={block.alt} crop={block.crop} key={block.id} uploadId={block.uploadId} widthPercent={block.widthPercent} />;
          case "heading":
            return block.level === 2
              ? <h2 style={alignment} className={styles.heading2} key={block.id}><LessonInlineText text={block.text} /></h2>
              : <h3 style={alignment} className={styles.heading3} key={block.id}><LessonInlineText text={block.text} /></h3>;
          case "paragraph":
            return <p style={alignment} className={styles.paragraph} key={block.id}><LessonInlineText text={block.text} /></p>;
          case "list": {
            const List = block.style === "ordered" ? "ol" : "ul";
            return <List style={alignment} className={styles.list} key={block.id}>{block.items.map((item, index) => <li key={`${block.id}-${index}`}><LessonInlineText text={item} /></li>)}</List>;
          }
          case "code":
            if (studyOptions?.allowExampleRun !== false && block.purpose === "example" && lessonId && unitId && onRunCode &&
              (block.language === "python" || block.language === "javascript" || block.language === "typescript")) {
              return <InlineExample runtimeQuery={runtimeQuery} editable={studyOptions?.allowExampleEdit !== false} key={JSON.stringify([studyOptions?.allowExampleEdit, lessonId, unitId, block.id, block.language, block.code])}
                lessonId={lessonId} unitId={unitId} blockId={block.id} language={block.language} original={block.code}
                title={`예제 ${blocks.slice(0, blockIndex + 1).filter(item => item.type === "code").length} · ${languageLabels[block.language]}`}
                label={`${languageLabels[block.language]} 코드 예시`} presentation={block.presentation} onRun={onRunCode} />;
            }
            if (block.purpose !== "example" && block.language === "python" && lessonId && unitId && onRunCode) return <ExecutableCodeBlock blockId={block.id} initialCode={block.code} key={block.id} language={block.language} lessonId={lessonId} onRun={onRunCode} unitId={unitId} />;
            return <div className={styles.codeBlock} data-presentation={block.presentation} key={block.id}><div><strong>예제 {blocks.slice(0, blockIndex + 1).filter(item => item.type === "code").length} · {languageLabels[block.language] ?? block.language}</strong>{onSelectCode && block.purpose !== "example" && <button className={styles.openPractice} onClick={() => onSelectCode(block.id)} type="button">이 코드 실습</button>}</div><pre aria-label={`${languageLabels[block.language]} 코드 예시`} tabIndex={0}><HighlightedLessonCode code={block.code} language={block.language} /></pre></div>;
          case "divider": return <hr className={styles.divider} key={block.id} />;
          case "table": return <div className={styles.tableContainer} key={block.id}><table style={alignment}><tbody>{block.rows.map((row, index) => <tr key={index}>{row.map((cell, column) => block.header && index === 0 ? <th key={column} scope="col"><LessonInlineText text={cell} /></th> : <td key={column}><LessonInlineText text={cell} /></td>)}</tr>)}</tbody></table></div>;
          case "output":
            return <div style={alignment} className={styles.output} key={block.id}><strong>실행 결과</strong><pre>{block.text}</pre></div>;
          case "practice":
            return <aside style={alignment} className={styles.practice} key={block.id}><strong><LessonInlineText text={block.title || "실습"} /></strong><p><LessonInlineText text={block.body} /></p></aside>;
          case "callout":
            if (block.projectKey && collection) return <Link key={block.id} className={styles.projectLink} to={{pathname:"/lessons",search:new URLSearchParams({collection,view:"projects",template:block.projectKey}).toString()}}><PanelsTopLeft size={22}/><span>{block.title}<strong>{block.body}</strong></span><CornerDownRight size={18}/></Link>;
            if (block.speakerSide) return <LessonDialogue key={block.id} side={block.speakerSide} name={block.title}><strong>{block.title}</strong><p><LessonInlineText text={block.body}/></p></LessonDialogue>;
            return <aside style={alignment} className={styles.callout} data-tone={block.tone} key={block.id}><strong><LessonInlineText text={block.title || "참고"} /></strong><p><LessonInlineText text={block.body} /></p></aside>;
        }
  };
  const rows = [];
  for (let i=0; i<blocks.length; i++) {
    const block=blocks[i];
    const end=block.foldEnd ? blocks.findIndex((other,index)=>index>i && other.id===block.foldEnd) : -1;
    if(block.type==="heading" && end>i) {
      rows.push(<details className={styles.disclosure} key={block.id}><summary data-disclosure><LessonInlineText text={block.text}/></summary><div>{blocks.slice(i+1,end+1).map((child,index)=>renderBlock(child,i+index+1))}</div></details>);
      i=end;
    } else rows.push(renderBlock(block,i));
  }
  return <div className={styles.document}>{rows}</div>;
}
