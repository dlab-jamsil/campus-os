import { AlignCenter, AlignLeft, AlignRight, Bold, Ellipsis, Italic, List, ListOrdered, Minus, Redo2, RemoveFormatting, Strikethrough, Undo2 } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { isLessonFontSize, LESSON_FONT_MIN, LESSON_FONT_MAX } from "../../entities/lesson/inline-size";
import { ClassroomFontSettingsContext } from "./classroom-studio-context";
import { LessonInsertTools } from "./LessonInsertTools";
import { Fragment, useContext, useEffect, useState } from "react";
import { useToolbarFit } from "./useToolbarFit";
import type { Editor } from "@tiptap/react";
import { richTextColors } from "../../entities/lesson/rich-text-codec";
import { lessonTextColors } from "../../entities/lesson/inline-format";
import styles from "./LessonRichEditor.module.css";

export function LessonRichToolbar({ editor, onInsertMedia }: { editor: Editor; onInsertMedia: (kind: "image" | "video") => void }) {
  const openFontSettings = useContext(ClassroomFontSettingsContext);
  // 자주 쓰지 않는 서식은 ⋯ 뒤로 접어 툴바를 한 줄로 유지합니다.
  const [more, setMore] = useState(false);
  // Alignment belongs to the top-level block, so it survives save/reload in lists and tables.
  const align = (value: "left" | "center" | "right") => editor.chain().focus().command(({ tr, state }) => {
    const { from, to } = state.selection;
    state.doc.forEach((node, position) => {
      if (position <= to && position + node.nodeSize > from && "textAlign" in node.attrs) tr.setNodeMarkup(position, undefined, { ...node.attrs, textAlign: value });
    });
    tr.setSelection(state.selection.getBookmark().resolve(tr.doc));
    return true;
  }).run();
  const button = (label: string, icon: React.ReactNode, action: () => void, active = false, disabled = false) => <button aria-label={label} title={label} aria-pressed={active} disabled={disabled} type="button" onMouseDown={event => event.preventDefault()} onClick={action}>{icon}</button>;
  // 한 줄에 들어가지 않는 기본 도구도 ⋯ 뒤로 접습니다. ⋯를 펼치면 모두 다음 줄로 이어집니다.
  // 접기는 뒤에서부터 일어나므로 실행 취소·다시 실행은 맨 앞에 두어 어떤 폭에서도 접히지 않게 합니다.
  const primary = [
    button("실행 취소", <Undo2 size={17} />, () => { editor.chain().focus().undo().run(); }, false, !editor.can().undo()),
    button("다시 실행", <Redo2 size={17} />, () => { editor.chain().focus().redo().run(); }, false, !editor.can().redo()),
    <select aria-label="문단 형식" value={editor.isActive("heading", { level: 2 }) ? "h2" : editor.isActive("heading", { level: 3 }) ? "h3" : "p"} onChange={event => event.target.value === "p" ? editor.chain().focus().setParagraph().run() : editor.chain().focus().setHeading({ level: event.target.value === "h2" ? 2 : 3 }).run()}><option value="p">본문</option><option value="h2">큰 제목</option><option value="h3">작은 제목</option></select>,
    <FontSizeControl editor={editor} />,
    button("굵게", <Bold size={17} />, () => { editor.chain().focus().toggleBold().run(); }, editor.isActive("bold")),
    button("기울임", <Italic size={17} />, () => { editor.chain().focus().toggleItalic().run(); }, editor.isActive("italic")),
    button("밑줄", <u>U</u>, () => {editor.chain().focus().toggleMark("classroom_u").run();}, editor.isActive("classroom_u")),
    <select aria-label="글자 색상" value={editor.getAttributes("textStyle").color ?? ""} onChange={event => { const chain = editor.chain().focus().unsetMark("classroom_ink"); (event.target.value ? chain.setColor(event.target.value) : chain.unsetColor()).run(); }}><option value="">기본 색상</option>{lessonTextColors.map(color => <option key={color.value} value={richTextColors[color.value]}>{color.label}</option>)}</select>,
    button("글머리 목록", <List size={17} />, () => { editor.chain().focus().toggleBulletList().run(); }, editor.isActive("bulletList")),
    button("번호 목록", <ListOrdered size={17} />, () => { editor.chain().focus().toggleOrderedList().run(); }, editor.isActive("orderedList")),
  ];
  const { row, fit } = useToolbarFit(primary.length, { alwaysMore: true });
  return <div className={styles.toolstack}><LessonInsertTools editor={editor} onMedia={onInsertMedia}/><div className={styles.toolbar} ref={row} role="group" aria-label="문서 서식" data-more={more || undefined}>
    {primary.slice(0, more ? primary.length : fit ?? primary.length).map((tool, index) => <Fragment key={index}>{tool}</Fragment>)}
    <button aria-label="서식 더 보기" title="서식 더 보기" aria-expanded={more} type="button" onMouseDown={event => event.preventDefault()} onClick={() => setMore(open => !open)}><Ellipsis size={17} /></button>
    {more && <>
    <select aria-label="글꼴" value={editor.getAttributes("classroom_font").value || "sans"} onChange={e => e.target.value === "manage" ? openFontSettings?.() : editor.chain().focus().setMark("classroom_font",{value:e.target.value}).run()}>
      <option value="sans">본문 글꼴</option><option value="serif">명조</option><option value="mono">고정폭</option>{openFontSettings && <option value="manage">교안 글꼴 파일 관리…</option>}</select>
    {button("취소선", <Strikethrough size={17} />, () => { editor.chain().focus().toggleStrike().run(); }, editor.isActive("strike"))}
    <label className={styles.color}>글자색<input type="color" aria-label="직접 글자 색" defaultValue="#b42318" onChange={e => editor.chain().focus().unsetColor().setMark("classroom_ink",{value:e.target.value}).run()}/></label>
    <label className={styles.color}>배경색<input type="color" aria-label="글자 배경 색" defaultValue="#ffe066" onChange={e => editor.chain().focus().setMark("classroom_highlight",{value:e.target.value}).run()}/></label>
    {button("왼쪽 정렬", <AlignLeft size={17} />, () => { align("left"); }, editor.isActive({ textAlign: "left" }))}
    {button("가운데 정렬", <AlignCenter size={17} />, () => { align("center"); }, editor.isActive({ textAlign: "center" }))}
    {button("오른쪽 정렬", <AlignRight size={17} />, () => { align("right"); }, editor.isActive({ textAlign: "right" }))}
    {button("수평선", <Minus size={17} />, () => { editor.chain().focus().setTextSelection(editor.state.selection.to).setHorizontalRule().run(); })}
    {button("위 첨자", <span>x²</span>, () => {editor.chain().focus().unsetMark("classroom_sub").toggleMark("classroom_sup").run();},editor.isActive("classroom_sup"))}
    {button("아래 첨자", <span>x₂</span>, () => {editor.chain().focus().unsetMark("classroom_sup").toggleMark("classroom_sub").run();},editor.isActive("classroom_sub"))}
    <IconButton label="서식 지우기" type="button" onClick={() => editor.chain().focus().unsetAllMarks().run()}><RemoveFormatting aria-hidden="true" size={18} /></IconButton>
    </>}
    {editor.isActive("table") && <div className={styles.tableTools} role="group" aria-label="표 편집">
      <button type="button" onClick={() => editor.chain().focus().addRowBefore().run()}>위에 행 추가</button><button type="button" onClick={() => editor.chain().focus().addColumnBefore().run()}>왼쪽에 열 추가</button>
      <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>행 추가</button><button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}>열 추가</button><button type="button" onClick={() => editor.chain().focus().deleteRow().run()}>행 삭제</button><button type="button" onClick={() => editor.chain().focus().deleteColumn().run()}>열 삭제</button><button type="button" onClick={() => editor.chain().focus().deleteTable().run()}>표 삭제</button>
    </div>}
  </div></div>;
}

function FontSizeControl({ editor }: { editor: Editor }) {
  const [value, setValue] = useState("16");
  useEffect(() => {
    const sync = () => setValue(String(Number.parseInt(editor.getAttributes("textStyle").fontSize ?? "16", 10)));
    editor.on("selectionUpdate", sync);
    return () => { editor.off("selectionUpdate", sync); };
  }, [editor]);
  const valid = isLessonFontSize(Number(value));
  const apply = () => { if (valid) editor.chain().focus().setFontSize(`${Number(value)}px`).run(); };
  return <div className={styles.fontSize}><label>크기<input aria-label="글자 크기" type="number" min={LESSON_FONT_MIN} max={LESSON_FONT_MAX} list="classroom-font-presets" step={1} value={value} onChange={event => setValue(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); apply(); } }} /></label><datalist id="classroom-font-presets">{[11,13,14,15,16,19,24,28,30,34,38].map(n=><option value={n} key={n}/>)}</datalist><button aria-label="글자 크기 적용" disabled={!valid} type="button" onClick={apply}>적용</button></div>;
}
