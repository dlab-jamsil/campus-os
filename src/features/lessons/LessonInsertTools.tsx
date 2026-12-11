import { LessonCommandMenu, type LessonCommand } from "./LessonCommandMenu";
import { useState, type ReactNode } from "react";
import { useToolbarFit } from "./useToolbarFit";
import type { Editor, JSONContent } from "@tiptap/core";
import {
  Braces,
  Ellipsis,
  Image,
  Keyboard,
  Link2,
  MessageCircle,
  Pilcrow,
  Square,
  Table2,
  Video,
} from "lucide-react";
import { Modal } from "../../shared/ui/Modal";
import { safeLessonLink } from "../../entities/lesson/classroom-text-style";
import styles from "./LessonInsertTools.module.css";

type InsertTool = { label: string; ariaLabel?: string; icon: ReactNode } & ({ run: () => void; items?: never } | { items: LessonCommand[]; run?: never });

export function LessonInsertTools({
  editor,
  onMedia,
}: {
  editor: Editor;
  onMedia: (kind: "image" | "video") => void;
}) {
  const [link, setLink] = useState<{ label: string; url: string } | null>(null);
  const [keys, setKeys] = useState<string | null>(null);
  const shortcut = keys?.trim() === "+" ? ["+"] : keys?.split(/\s*\+\s*/).map(key => key.trim()).filter(Boolean) ?? [];
  const insert = (content: JSONContent | JSONContent[]) =>
    editor
      .chain()
      .focus()
      .setTextSelection(editor.state.selection.to)
      .insertContent(content)
      .run();
  const paragraph = (text = ""): JSONContent => ({
    type: "paragraph",
    content: text ? [{ type: "text", text }] : [],
  });
  const box = (title: string, tone = "info", speakerSide?: "left" | "right") =>
    insert({
      type: "lessonCallout",
      attrs: { title, tone, speakerSide },
      content: [paragraph()],
    });
  const mark = (tag: string, placeholder: string) => {
    const chain = editor.chain().focus();
    if (editor.state.selection.empty)
      chain
        .insertContent({
          type: "text",
          text: placeholder,
          marks: [{ type: "classroom_" + tag }],
        })
        .run();
    else chain.toggleMark("classroom_" + tag).run();
  };
  // 첫 줄에 들어가지 않는 도구는 ⋯(삽입 도구 더 보기) 메뉴로 접습니다. 하위 메뉴는 항목을 펼쳐 담습니다.
  const tools: InsertTool[] = [
    { label: "사진", icon: <Image size={16} />, run: () => onMedia("image") },
    { label: "동영상", icon: <Video size={16} />, run: () => onMedia("video") },
    { label: "링크", icon: <Link2 size={16} />, run: () => setLink({ label: editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to), url: "" }) },
    { label: "표", ariaLabel: "표 넣기", icon: <Table2 size={16} />, run: () => editor.chain().focus().setTextSelection(editor.state.selection.to).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    { label: "코드", icon: <Braces size={16} />, items: [
      { label: "소스 코드", description: "어두운 Python 코드 상자", run: () => insert({ type: "codeBlock", attrs: { language: "python", purpose: "example" } }) },
      { label: "IDLE 코드", description: "밝은 배경의 코드 예시", run: () => insert({ type: "codeBlock", attrs: { language: "python", purpose: "example", presentation: "idle" } }) },
      { label: "실행 결과", description: "콘솔 출력 내용", run: () => insert({ type: "lessonOutput" }) },
      { label: "접기 블록", description: "눌러 펼치는 설명", run: () => {
        const id = "body-" + crypto.randomUUID();
        insert([{ type: "heading", attrs: { level: 3, foldEnd: id }, content: [{ type: "text", text: "펼쳐 보기" }] }, { ...paragraph("내용"), attrs: { id } }]);
      } },
    ] },
    { label: "상자", icon: <Square size={16} />, items: [
      { label: "안내 상자", run: () => box("안내") },
      { label: "팁", run: () => box("TIP", "tip") },
      { label: "비유", run: () => box("비유", "warning") },
      { label: "실습 문제", run: () => box("실습 문제", "tip", "right") },
    ] },
    { label: "표시", icon: <Keyboard size={16} />, items: [
      { label: "키 모양", run: () => setKeys(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to)) },
      { label: "이론 배지", run: () => mark("badge", "이론") },
    ] },
    { label: "기호", icon: <span>⌘</span>, items: ["⌘", "⌥", "⇧", "⌃", "⇪", "⏎", "⇥", "⌫", "←", "→", "↑", "↓"].map((symbol) => ({ label: symbol, run: () => editor.chain().focus().insertContent(symbol).run() })) },
    { label: "대화", icon: <MessageCircle size={16} />, items: [
      { label: "율이 대화", description: "왼쪽 말풍선", run: () => box("율이", "info", "left") },
      { label: "피코 대화", description: "오른쪽 말풍선", run: () => box("피코", "tip", "right") },
    ] },
    { label: "빈 줄", icon: <Pilcrow size={16} />, run: () => insert(paragraph()) },
  ];
  const { row, fit } = useToolbarFit(tools.length, { selector: ":scope > button", moreWidth: 36 });
  const shown = tools.slice(0, fit ?? tools.length);
  const folded = tools.slice(shown.length);
  return (
    <>
      <div role="toolbar" aria-label="본문 삽입" className={styles.row} ref={row} data-folded={folded.length || undefined}>
        {shown.map((tool) => tool.items
          ? <LessonCommandMenu key={tool.label} label={tool.label} icon={tool.icon} items={tool.items} />
          : <button key={tool.label} type="button" aria-label={tool.ariaLabel} onClick={tool.run}>{tool.icon}{tool.label}</button>)}
        {folded.length > 0 && <LessonCommandMenu compact label="삽입 도구 더 보기" icon={<Ellipsis size={16} aria-hidden="true" />}
          items={folded.flatMap((tool): LessonCommand[] => tool.items
            ? tool.items.map((item) => ({ ...item, description: item.description ? `${tool.label} · ${item.description}` : tool.label }))
            : [{ label: tool.ariaLabel ?? tool.label, icon: tool.icon, run: tool.run }])} />}
      </div>
      {keys !== null && <Modal title="키 모양 삽입" onClose={()=>setKeys(null)}>
        <form className={styles.form} onSubmit={e=>{
          e.preventDefault();if(!shortcut.length)return;
          const nodes = shortcut.flatMap((key,index) => [
            ...(index ? [{type:"text",text:"+"}] : []),
            {type:"text",text:key,marks:[{type:"classroom_key"}]},
          ]);
          editor.chain().focus().insertContent(nodes).unsetMark("classroom_key").run();setKeys(null);
        }}>
          <label>단축키<input autoFocus value={keys} maxLength={100} placeholder="Ctrl+Shift+S" onChange={e=>setKeys(e.target.value)}/></label>
          <button className="primary-button" disabled={!shortcut.length} type="submit">삽입</button>
        </form>
      </Modal>}
      {link && (
        <Modal title="본문에 링크 삽입" onClose={() => setLink(null)}>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault();
              const value = safeLessonLink(link.url);
              if (!value) return;
              editor
                .chain()
                .focus()
                .insertContent({
                  type: "text",
                  text: link.label || value,
                  marks: [{ type: "classroom_link", attrs: { value } }],
                })
                .run();
              setLink(null);
            }}
          >
            <label>
              표시할 글
              <input
                value={link.label}
                onChange={(e) => setLink({ ...link, label: e.target.value })}
              />
            </label>
            <label>
              웹 주소
              <input
                autoFocus
                type="url"
                value={link.url}
                onChange={(e) => setLink({ ...link, url: e.target.value })}
                placeholder="https://"
                required
              />
            </label>
            <button
              type="submit"
              className="primary-button"
              disabled={!safeLessonLink(link.url)}
            >
              삽입
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
