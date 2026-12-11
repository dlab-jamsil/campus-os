import { useContext } from "react";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { Node, Extension, mergeAttributes } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { LessonDialogue } from "./LessonDialogue";
import { LessonMedia } from "./LessonMedia";
import styles from "./LessonRichEditor.module.css";

function MediaNode({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const canDelete = useContext(DeletionContext)?.canEditLessons ?? false;
  const confirm = useConfirmation();
  const remove = async () => {
    if (canDelete && await confirm({ title: "이미지를 삭제할까요?", description: "이미지를 삭제하고 저장하면 되돌릴 수 없습니다.", confirmLabel: "이미지 삭제" })) deleteNode();
  };
  return <NodeViewWrapper className={styles.mediaNode} data-lesson-media="true" contentEditable={false}>
    <LessonMedia align={node.attrs.textAlign} uploadId={node.attrs.uploadId} alt={node.attrs.alt ?? ""} widthPercent={node.attrs.widthPercent ?? 100} crop={node.attrs.crop ?? undefined} onWidthChange={widthPercent => updateAttributes({ widthPercent })} onCropChange={crop => updateAttributes({ crop: crop ?? null })} />
    <div className={styles.mediaActions}><label>설명<input aria-label="자료 설명" value={node.attrs.alt ?? ""} onChange={event => updateAttributes({ alt: event.target.value })} /></label>{canDelete && <button type="button" className="danger-button" onClick={() => void remove()}>이미지 삭제</button>}</div>
  </NodeViewWrapper>;
}
function CalloutNode({ node, updateAttributes }: NodeViewProps) {
  if (node.attrs.speakerSide) return <NodeViewWrapper><LessonDialogue side={node.attrs.speakerSide} name={node.attrs.title}>
    <input contentEditable={false} aria-label="상자 제목" value={node.attrs.title ?? ""} onChange={event => updateAttributes({title:event.target.value})}/>
    <NodeViewContent className={styles.calloutBody}/>
  </LessonDialogue></NodeViewWrapper>;
  return <NodeViewWrapper className={styles.callout} style={{ textAlign: node.attrs.textAlign }} data-tone={node.attrs.tone} data-speaker={node.attrs.speakerSide}>
    <input contentEditable={false} aria-label="상자 제목" placeholder="제목" value={node.attrs.title ?? ""} onChange={event => updateAttributes({ title: event.target.value })} />
    <NodeViewContent className={styles.calloutBody} />
  </NodeViewWrapper>;
}
export const lessonRichNodes = [
  Node.create({
    name: "lessonMedia", group: "block", atom: true, draggable: true,
    addAttributes: () => ({ uploadId: { default: "" }, alt: { default: "" }, widthPercent: { default: null }, crop: { default: null } }),
    parseHTML: () => [], // Remote pasted images never become unverified attachment references.
    renderHTML: ({ HTMLAttributes }) => ["figure", mergeAttributes(HTMLAttributes, { "data-lesson-media": "true" })],
    addNodeView: () => ReactNodeViewRenderer(MediaNode),
  }),
  Node.create({
    name: "lessonCallout", group: "block", content: "paragraph+", defining: true,
    addAttributes: () => ({ tone: { default: "info" }, title: { default: "" }, kind: { default: "callout" }, tabTitle: { default: null } }),
    parseHTML: () => [{ tag: "aside" }], renderHTML: () => ["aside", 0],
    addNodeView: () => ReactNodeViewRenderer(CalloutNode),
  }),
  Node.create({
    name: "lessonOutput", group: "block", content: "text*", code: true, marks: "",
    parseHTML: () => [{ tag: "pre[data-output]" }], renderHTML: () => ["pre", { "data-output": "true" }, 0],
  }),
  Extension.create({
    name: "lessonCodeAttributes",
    addGlobalAttributes: () => [{types:["heading"],attributes:{foldEnd:{default:undefined,rendered:false}}},{types:["lessonCallout"],attributes:{speakerSide:{default:undefined,rendered:false},projectKey:{default:undefined,rendered:false}}},{ types: ["codeBlock"], attributes: { presentation: { default: undefined, renderHTML: attrs => attrs.presentation === "idle" ? {"data-code-presentation":"idle"} : {} }, purpose: { default: "example" }, tabTitle: { default: undefined } } }],
  }),
];
