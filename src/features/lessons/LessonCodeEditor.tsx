import CodeMirror from "@uiw/react-codemirror";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { LessonCodeLanguage } from "../../entities/models";
import { lessonCodeLanguages } from "./lesson-code-languages";
import { lessonCodeTheme } from "./lesson-code-theme";
import styles from "./LessonCodeEditor.module.css";

const languageLabel: Record<LessonCodeLanguage, string> = { python: "Python", javascript: "JavaScript", typescript: "TypeScript", html: "HTML", css: "CSS", text: "Text" };

export function LessonCodeEditor({ autoFocus, ariaLabel, fillAvailableSpace = false, extensions = [], language, onChange, value, readOnly = false }: { autoFocus?: boolean; ariaLabel?: string; fillAvailableSpace?: boolean; readOnly?: boolean; extensions?: Extension[]; language: LessonCodeLanguage; onChange: (value: string) => void; value: string }) {
  const label = ariaLabel ?? `실행할 ${languageLabel[language]} 코드`;
  const focusEditor = autoFocus && window.matchMedia("(pointer: fine)").matches;
  const support = lessonCodeLanguages[language];
  return <div className={styles.editor} data-fill={fillAvailableSpace}>
    <CodeMirror autoFocus={focusEditor}
      onCreateEditor={view => {
        if (autoFocus && !focusEditor) view.dom.scrollIntoView({ block: "nearest" });
      }}
      basicSetup={{
        autocompletion: true,
        bracketMatching: true,
        closeBrackets: true,
        foldGutter: true,
        highlightActiveLine: true,
        highlightActiveLineGutter: true,
        indentOnInput: true,
        tabSize: 4,
        lineNumbers: true,
      }}
      extensions={[EditorState.tabSize.of(4), ...(support ? [support] : []), ...extensions, ...(["html", "css", "javascript"].includes(language) ? [EditorView.lineWrapping] : []), EditorView.contentAttributes.of({ "aria-label": label })]}
      editable={!readOnly}
      readOnly={readOnly}
      height="100%"
      onChange={onChange}
      theme={lessonCodeTheme}
      value={value}
    />
  </div>;
}
