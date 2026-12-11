import { useContext } from "react";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { LessonContentBlocks } from "./LessonContentBlocks";
import { useLessonFields } from "./LessonValidation";
import { LessonTextField } from "./LessonTextField";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { Fragment, useEffect, useRef, useState } from "react";
import { convertLessonBlock, type TextBlockType } from "../../entities/lesson/block-conversion";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { LessonCodeLanguage, LessonContentBlock } from "../../entities/models";
import { createLessonBlock } from "../../entities/lesson/lesson-content";
import styles from "./LessonBlockEditor.module.css";
import { LessonMedia } from "./LessonMedia";
import { IconButton } from "../../shared/ui/IconButton";

const blockOptions: { type: LessonContentBlock["type"]; label: string }[] = [
  { type: "media", label: "이미지와 동영상" },
  { type: "heading", label: "제목" },
  { type: "paragraph", label: "본문" },
  { type: "list", label: "목록" },
  { type: "code", label: "코드 예시" },
  { type: "output", label: "실행 결과" },
  { type: "practice", label: "실습 안내" },
  { type: "callout", label: "안내 상자" },
  { type: "table", label: "표" },
  { type: "divider", label: "수평선" },
];

const languageOptions: { value: LessonCodeLanguage; label: string }[] = [
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "text", label: "일반 텍스트" },
];

export function LessonBlockEditor({ blocks, lessonId, onChange, onInsertMedia, onMoveToPractice }: { blocks: LessonContentBlock[]; lessonId: string; onChange: (blocks: LessonContentBlock[]) => void; onInsertMedia?: (index: number, replaceId?: string) => void; onMoveToPractice?: (id: string) => void }) {
  const canDelete = useContext(DeletionContext)?.canEditLessons === true;
  const confirm = useConfirmation();
  const container = useRef<HTMLElement>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusId) return;
    const block = Array.from(container.current?.querySelectorAll<HTMLElement>("[data-block-id]") ?? []).find(item => item.dataset.blockId === focusId);
    block?.querySelector<HTMLElement>("textarea, input")?.focus();
    block?.scrollIntoView({ block: "nearest" });
    setFocusId(null);
  }, [blocks, focusId]);
  const update = (index: number, block: LessonContentBlock) => onChange(blocks.map((item, itemIndex) => itemIndex === index ? block : item));
  const visibleBlocks = blocks.map((block, index) => ({ block, index })).filter(({ block }) => block.type !== "code" || block.purpose !== "practice");
  const move = (index: number, offset: -1 | 1) => {
    const target = visibleBlocks[visibleBlocks.findIndex(item => item.index === index) + offset]?.index;
    if (target === undefined) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  const add = (type: LessonContentBlock["type"], index = blocks.length) => {
    if (type === "media") { onInsertMedia?.(index); return; }
    const created = createLessonBlock(type, `${lessonId}-block-${crypto.randomUUID()}`);
    const block = created.type === "code" ? { ...created, purpose: "example" as const } : created;
    onChange([...blocks.slice(0, index), block, ...blocks.slice(index)]); setFocusId(block.id);
  };
  const convert = async (index: number, type: LessonContentBlock["type"]) => {
    const block = blocks[index];
    if (block.type === type) return;
    const losses = [
      block.type === "media" ? "본문의 미디어 연결은 해제되며 파일은 첨부 자료에 남습니다." : "",
      type === "divider" ? "기존 글 내용이 수평선으로 바뀝니다." : "",
      type === "media" ? "새 이미지와 동영상으로 교체하며 기존 글 내용은 대체됩니다." : "",
    ].filter(Boolean);
    if (losses.length && !(await confirm({ title: "블록 유형을 변경할까요?", description: losses.join(" "), confirmLabel: "유형 변경" }))) return;
    if (type === "media") { onInsertMedia?.(index, block.id); return; }
    const converted = convertLessonBlock(block, type as TextBlockType);
    update(index, converted.type === "code" ? { ...converted, purpose: "example" } : converted); setFocusId(block.id);
  };

  return (
    <section ref={container} className={styles.wrapper} aria-label="교안 본문 편집">
      <div className={styles.heading}>
        <div><strong>본문</strong><span>글을 선택한 뒤 서식 도구로 강조하세요. 블록 사이의 +로 내용을 추가할 수 있습니다.</span></div>
        <label><span className="sr-only">추가할 블록</span><select defaultValue="" onChange={(event) => { if (event.target.value) add(event.target.value as LessonContentBlock["type"]); event.target.value = ""; }}><option value="">+ 블록 추가</option>{blockOptions.filter(option => option.type !== "media" || onInsertMedia).map((option) => <option key={option.type} value={option.type}>{option.label}</option>)}</select></label>
      </div>

      {visibleBlocks.length === 0 && <div className={styles.empty}><p>본문이 비어 있습니다.</p><button className="primary-button" onClick={() => add("heading")} type="button"><Plus size={16} /> 첫 제목 추가</button></div>}

      <div className={styles.list}>
        <BlockInsert index={0} onAdd={type => add(type, 0)} mediaEnabled={Boolean(onInsertMedia)} />
        {visibleBlocks.map(({ block, index }) => (
          <Fragment key={block.id}><article className={styles.block} data-type={block.type} data-block-id={block.id}>
            <header>
              <label className={styles.typePicker}><span className="sr-only">{index + 1}번 블록 유형</span><select aria-label={`${index + 1}번 블록 유형`} value={block.type} onChange={event => convert(index, event.target.value as LessonContentBlock["type"])}>{blockOptions.filter(option => option.type !== "media" || onInsertMedia || block.type === "media").map(option => <option key={option.type} value={option.type}>{option.label}</option>)}</select></label>
              <div>
                <IconButton label={`${index + 1}번 블록 위로 이동`} disabled={index === visibleBlocks[0]?.index} onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" size={16} /></IconButton>
                <IconButton label={`${index + 1}번 블록 아래로 이동`} disabled={index === visibleBlocks[visibleBlocks.length - 1]?.index} onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" size={16} /></IconButton>
                {canDelete && <IconButton label={`${index + 1}번 블록 삭제`} tone="danger" onClick={async () => { if (await confirm({ title: "블록을 삭제할까요?", description: `본문 블록이 삭제되며 되돌릴 수 없습니다.${block.type === "question" || (block.type === "code" && block.purpose !== "example") ? " 문항 답안·코드 제출이 있으면 삭제를 저장할 수 없습니다." : ""}`, confirmLabel: "블록 삭제" })) onChange(blocks.filter((_, itemIndex) => itemIndex !== index)); }}><Trash2 aria-hidden="true" size={16} /></IconButton>}
              </div>
            </header>
            <BlockFields block={block} onChange={(next) => update(index, next)} />
            {block.type === "code" && onMoveToPractice && <div><small>{block.purpose === "example" ? "본문의 이 위치에 읽기 전용 코드로 표시됩니다." : "기존 실습 코드입니다. 보기 화면에서는 오른쪽 문제 탭에 표시됩니다."}</small><button className="ghost-button" onClick={() => onMoveToPractice(block.id)} type="button">코드 실습으로 옮기기</button></div>}
          </article><BlockInsert index={index + 1} onAdd={type => add(type, index + 1)} mediaEnabled={Boolean(onInsertMedia)} /></Fragment>
        ))}
      </div>
    </section>
  );
}

function BlockInsert({ index, onAdd, mediaEnabled }: { index: number; onAdd: (type: LessonContentBlock["type"]) => void; mediaEnabled: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) first.current?.focus(); }, [open]);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  return <div className={styles.insert} data-open={open} onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); close(); } }}>
    <button ref={trigger} className={styles.insertTrigger} aria-label={index === 0 ? "맨 앞에 블록 추가" : `${index}번 블록 뒤에 추가`} aria-expanded={open} onClick={() => setOpen(value => !value)} type="button"><Plus size={16} aria-hidden="true" /><span>블록 추가</span></button>
    {open && <div className={styles.insertOptions} role="group" aria-label={`${index}번째 위치에 추가할 블록`}>
      {blockOptions.filter(option => option.type !== "media" || mediaEnabled).map((option, optionIndex) => <button ref={optionIndex === 0 ? first : undefined} key={option.type} onClick={() => { setOpen(false); trigger.current?.focus(); onAdd(option.type); }} type="button">{option.label}</button>)}
      <button className={styles.closeInsert} onClick={close} type="button">닫기</button>
    </div>}
  </div>;
}

function BlockFields({ block, onChange }: { block: LessonContentBlock; onChange: (block: LessonContentBlock) => void }) {
  const field = useLessonFields(`block.${block.id}.`);
  switch (block.type) {
    case "table": return <div><p>표의 내용과 행·열은 문서 편집에서 수정할 수 있습니다.</p><LessonContentBlocks blocks={[block]} /></div>;
    case "divider": return <hr />;
    case "question": return null;
    case "media": return <div className={styles.stack}><LessonMedia crop={block.crop} onCropChange={crop => onChange({ ...block, crop })} uploadId={block.uploadId} alt={block.alt} widthPercent={block.widthPercent} onWidthChange={widthPercent => onChange({ ...block, widthPercent })} /><label><span>이미지와 영상 설명</span><input {...field("alt").props} aria-label="자료 설명" onChange={(event) => onChange({ ...block, alt: event.target.value })} value={block.alt} />{field("alt").error}</label></div>;
    case "heading": return <div className={styles.inlineFields}><label><span>제목 단계</span><select aria-label="제목 단계" onChange={(event) => onChange({ ...block, level: Number(event.target.value) as 2 | 3 })} value={block.level}><option value="2">큰 제목</option><option value="3">작은 제목</option></select></label><LessonTextField blockId={block.id} field="text" label="제목 내용" value={block.text} onChange={text => onChange({ ...block, text })} singleLine /></div>;
    case "paragraph": return <LessonTextField blockId={block.id} field="text" label="본문 내용" value={block.text} onChange={text => onChange({ ...block, text })} rows={5} />;
    case "list": return <div className={styles.inlineFields}><label><span>목록 모양</span><select aria-label="목록 모양" onChange={(event) => onChange({ ...block, style: event.target.value as "ordered" | "unordered" })} value={block.style}><option value="unordered">글머리표</option><option value="ordered">번호</option></select></label><LessonTextField blockId={block.id} field="items" label="목록 내용" hint="한 줄에 하나씩 입력" value={block.items.join("\n")} onChange={text => onChange({ ...block, items: text.split("\n") })} rows={5} /></div>;
    case "code": return <div className={styles.codeFields}><label><span>코드 언어</span><select aria-label="코드 언어" onChange={(event) => onChange({ ...block, language: event.target.value as LessonCodeLanguage })} value={block.language}>{languageOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label><label><span>예제 코드</span><textarea {...field("code").props} aria-label="예제 코드" className={styles.code} onChange={(event) => onChange({ ...block, code: event.target.value })} rows={8} spellCheck={false} value={block.code} />{field("code").error}</label></div>;
    case "output": return <label><span>실행 결과</span><textarea {...field("text").props} aria-label="실행 결과" className={styles.code} onChange={(event) => onChange({ ...block, text: event.target.value })} rows={5} spellCheck={false} value={block.text} />{field("text").error}</label>;
    case "practice": return <div className={styles.stack}><LessonTextField blockId={block.id} field="title" label="실습 제목" value={block.title} onChange={title => onChange({ ...block, title })} singleLine /><LessonTextField blockId={block.id} field="body" label="실습 안내" value={block.body} onChange={body => onChange({ ...block, body })} rows={5} /></div>;
    case "callout": return <div className={styles.stack}><div className={styles.inlineFields}><label><span>안내 종류</span><select aria-label="안내 종류" onChange={(event) => onChange({ ...block, tone: event.target.value as "info" | "tip" | "warning" })} value={block.tone}><option value="info">참고</option><option value="tip">팁</option><option value="warning">주의</option></select></label><LessonTextField blockId={block.id} field="title" label="안내 제목" value={block.title} onChange={title => onChange({ ...block, title })} singleLine /></div><LessonTextField blockId={block.id} field="body" label="안내 내용" value={block.body} onChange={body => onChange({ ...block, body })} /></div>;
  }
}
