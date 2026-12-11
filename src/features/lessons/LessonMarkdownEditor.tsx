import { useEffect, useRef } from "react";
import { LessonTextToolbar } from "./LessonTextToolbar";
import { useLessonTextHistory } from "./useLessonTextHistory";
import { ImagePlus } from "lucide-react";
import styles from "./LessonMarkdownEditor.module.css";

export function LessonMarkdownEditor({ onChange, onInsertMedia, onCursorRestored, restoreCursor, value }: { onChange: (value: string) => void; onInsertMedia: (cursor: number) => void; onCursorRestored: () => void; restoreCursor: { position: number } | null; value: string }) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const history = useLessonTextHistory(textarea, value, onChange);
  useEffect(() => {
    if (!restoreCursor || !textarea.current) return;
    textarea.current.focus();
    textarea.current.setSelectionRange(restoreCursor.position, restoreCursor.position);
    onCursorRestored();
  }, [restoreCursor, onCursorRestored]);
  return <section className={styles.wrapper} aria-labelledby="lesson-markdown-title">
    <div className={styles.heading}>
      <div><strong id="lesson-markdown-title">Markdown으로 작성</strong><span>본문을 Markdown으로 작성합니다. 문제와 실행 실습은 문제와 실습 탭에서 수정하세요.</span></div>
    </div>
    <div className={styles.toolbar}><button className="ghost-button" onClick={() => onInsertMedia(textarea.current?.selectionEnd ?? value.length)} type="button"><ImagePlus size={16} aria-hidden="true" /> 이미지와 동영상 추가</button><span>현재 줄 뒤에 넣습니다. 코드나 문제 안에서는 블록 뒤에 넣습니다.</span></div>
    <LessonTextToolbar input={textarea} value={value} onChange={history.change} label="교안 Markdown" />
    <textarea
      ref={textarea}
      aria-label="교안 Markdown"
      onKeyDown={history.onKeyDown}
      onChange={(event) => history.change(event.target.value)}
      placeholder={`## 학습 목표

- 변수의 의미를 설명할 수 있습니다.
- print()로 값을 출력할 수 있습니다.

\`\`\`python
name = "민준"
print(name)
\`\`\``}
      spellCheck={false}
      value={value}
    />
    <p>이미지와 영상은 <code>![설명](attachment:자료번호)</code> 한 줄로 표시되며, 줄을 옮겨 위치를 바꿀 수 있습니다. 코드 뒤의 <code>{"{#코드 식별자}"}</code>는 채점 연결을 유지하므로 보존해 주세요.</p>
    <p>코드 울타리의 언어와 식별자 뒤에 <code>example</code>은 본문 예시, <code>practice</code>는 실행 실습을 뜻합니다. 새 코드의 용도를 생략하면 본문 예시로 넣습니다. 기존 실습 식별자로 붙여 넣으면 문제와 실습 탭의 코드를 갱신합니다.</p>
    <p><strong>추가 블록 표기:</strong> <code>&gt; [!NOTE] 참고</code>, <code>&gt; [!TIP] 팁</code>, <code>&gt; [!WARNING] 주의</code>, <code>&gt; [!PRACTICE] 실습명</code>, <code>&gt; [!OUTPUT]</code></p>
  </section>;
}
