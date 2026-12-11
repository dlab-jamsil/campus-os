import type { KeyboardEvent } from "react";

export type StudentCodeAnswerProps = {
  disabled?: boolean;
  value: string;
  onChange: (value: string) => void;
};

export function StudentCodeAnswer({ disabled = false, value, onChange }: StudentCodeAnswerProps) {
  const lineCount = Math.max(8, value.split("\n").length);
  const insertIndent = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "]" || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const input = event.currentTarget;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const nextValue = `${value.slice(0, start)}    ${value.slice(end)}`;
    onChange(nextValue);
    window.requestAnimationFrame(() => {
      input.selectionStart = start + 4;
      input.selectionEnd = start + 4;
    });
  };

  return (
    <label className="student-code-answer">
      <span>코드 답안</span>
      <div className="student-code-editor">
        <div className="student-code-toolbar"><strong>main.py</strong><em>Python</em></div>
        <div className="student-code-input">
          <div aria-hidden="true" className="student-code-lines">{Array.from({ length: lineCount }, (_, index) => <span key={index}>{index + 1}</span>)}</div>
          <textarea
            aria-label="Python 코드 답안"
            autoCapitalize="none"
            autoCorrect="off"
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={insertIndent}
            placeholder="# 여기에 코드를 작성하세요"
            rows={lineCount}
            spellCheck={false}
            value={value}
            wrap="off"
          />
        </div>
      </div>
      <small>Tab과 Shift+Tab으로 이동하고, Ctrl/Cmd+]로 들여쓸 수 있습니다.</small>
    </label>
  );
}
