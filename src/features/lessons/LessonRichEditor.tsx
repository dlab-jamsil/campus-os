import { LessonCommandMenu } from "./LessonCommandMenu";
import { classroomMarks } from "./LessonRichMarks";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle, Color, FontSize } from "@tiptap/extension-text-style";
import UniqueID from "@tiptap/extension-unique-id";
import { ListItem } from "@tiptap/extension-list";
import type { LessonContentBlock, LessonResource } from "../../entities/models";
import { blocksToRichDocument, richDocumentToBlocks } from "../../entities/lesson/rich-text-codec";
import { lessonRichNodes } from "./LessonRichNodes";
import { LessonRichToolbar } from "./LessonRichToolbar";
import styles from "./LessonRichEditor.module.css";

const signature = (value: unknown) => JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const types = ["paragraph", "heading", "bulletList", "orderedList", "codeBlock", "table", "horizontalRule", "lessonMedia", "lessonCallout", "lessonOutput"];

function syncCaretBeforeEnter(view: EditorView, event: KeyboardEvent) {
  const selection = view.state.selection;
  if (event.key !== "Enter" || event.isComposing || !(selection instanceof TextSelection) || selection.empty) return false;
  // Chromium can deliver Enter before selectionchange after collapsing a text range.
  const caret = view.dom.ownerDocument.getSelection();
  if (caret?.isCollapsed && caret.anchorNode && view.dom.contains(caret.anchorNode)) {
    const position = view.posAtDOM(caret.anchorNode, caret.anchorOffset);
    if ((position === selection.from || position === selection.to) && view.state.doc.resolve(position).parent.inlineContent) {
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, position)));
    }
  }
  return false;
}

export function LessonRichEditor({ blocks, onChange, onInsertMedia }: {
  blocks: LessonContentBlock[]; onChange: (blocks: LessonContentBlock[]) => void;
  onInsertMedia: (insert: (resource: LessonResource) => void, kind: "image" | "video") => void;
}) {
  const [tableMenu,setTableMenu] = useState<{x:number;y:number}>();
  const lastEmitted = useRef(signature(blocks));
  const originals = useRef(blocks);
  const sourceNodes = useRef(blocksToRichDocument(blocks).content ?? []);
  const onChangeRef = useRef(onChange); onChangeRef.current = onChange;
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: false, underline: false, blockquote: false, listItem: false, trailingNode: false }),
      ListItem.extend({ content: "paragraph" }),
      TableKit.configure({ table: { resizable: false } }), TextStyle, Color, FontSize,
      TextAlign.configure({ types: ["heading", "paragraph", "bulletList", "orderedList", "table", "lessonMedia", "lessonCallout", "lessonOutput", "codeBlock"], alignments: ["left", "center", "right"], defaultAlignment: null }),
      UniqueID.configure({ types, generateID: () => `body-${crypto.randomUUID()}` }), ...lessonRichNodes, ...classroomMarks],
    content: blocksToRichDocument(blocks),
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { role: "textbox", "aria-label": "교안 문서", "aria-multiline": "true", class: styles.document },
      handleKeyDown: syncCaretBeforeEnter,
    },
    onCreate: ({ editor: current }) => { sourceNodes.current = current.getJSON().content ?? []; },
    onUpdate: ({ editor: current, transaction }) => {
      if (transaction.getMeta("addToHistory") === false) { sourceNodes.current = current.getJSON().content ?? []; return; }
      const document = current.getJSON();
      const converted = richDocumentToBlocks(document).map((block, index) => {
        const old = originals.current.find(item => item.id === block.id);
        const node = sourceNodes.current.find(item => item.attrs?.id === block.id);
        return old && JSON.stringify(node) === JSON.stringify(document.content?.[index]) ? old : block;
      });
      lastEmitted.current = signature(converted);
      originals.current = converted; sourceNodes.current = document.content ?? [];
      onChangeRef.current(converted);
    },
  });
  useEffect(() => {
    if (!editor || signature(blocks) === lastEmitted.current) return;
    lastEmitted.current = signature(blocks); originals.current = blocks;
    const document = blocksToRichDocument(blocks);
    editor.commands.setContent(document, { emitUpdate: false });
    sourceNodes.current = editor.getJSON().content ?? [];
  }, [blocks, editor]);
  if (!editor) return <p role="status">편집기를 준비하고 있습니다…</p>;
  return <section className={styles.wrapper} aria-label="교안 문서 편집" onContextMenu={event=>{
    const target=event.target as HTMLElement;if(!target.closest("td,th"))return;
    event.preventDefault();const position=editor.view.posAtDOM(target,0);editor.commands.setTextSelection(position);setTableMenu({x:event.clientX,y:event.clientY});
  }}>
    {tableMenu && <LessonCommandMenu label="표 편집" icon={null} at={tableMenu} onDismiss={()=>setTableMenu(undefined)} restoreFocus={()=>editor.commands.focus()} items={[
      {label:"위에 행 추가",run:()=>editor.chain().focus().addRowBefore().run()},
      {label:"아래에 행 추가",run:()=>editor.chain().focus().addRowAfter().run()},
      {label:"왼쪽에 열 추가",run:()=>editor.chain().focus().addColumnBefore().run()},
      {label:"오른쪽에 열 추가",run:()=>editor.chain().focus().addColumnAfter().run()},
      {label:"행 삭제",run:()=>editor.chain().focus().deleteRow().run()},
      {label:"열 삭제",run:()=>editor.chain().focus().deleteColumn().run()},
      {label:"표 삭제",run:()=>editor.chain().focus().deleteTable().run()},
    ]}/>}
    <LessonRichToolbar editor={editor} onInsertMedia={kind => {
      const position = editor.state.selection.to;
      onInsertMedia(resource => {
        editor.chain().focus().setTextSelection(Math.min(position, editor.state.doc.content.size)).insertContent({ type: "lessonMedia", attrs: { uploadId: resource.uploadId, alt: "" } }).run();
      }, kind);
    }} />
    <EditorContent editor={editor} />
    <p className={styles.help}>글을 선택해 서식을 바꾸거나, 커서가 있는 곳에 표와 이미지를 넣으세요.</p>
  </section>;
}
