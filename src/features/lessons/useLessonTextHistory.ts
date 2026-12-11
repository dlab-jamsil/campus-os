import { useRef, type KeyboardEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { lessonFormatShortcut } from "./LessonTextToolbar";

type TextInput = HTMLInputElement | HTMLTextAreaElement;
type Snapshot = { value: string; start: number; end: number };

/** Include toolbar changes in the same undo history as typing, without browser editing commands. */
export function useLessonTextHistory(input: RefObject<TextInput | null>, value: string, onChange: (value: string) => void) {
  const history = useRef({ current: value, undo: [] as Snapshot[], redo: [] as Snapshot[] });
  if (history.current.current !== value) history.current = { current: value, undo: [], redo: [] };
  const snapshot = (): Snapshot => ({ value, start: input.current?.selectionStart ?? 0, end: input.current?.selectionEnd ?? 0 });
  const change = (next: string) => {
    if (next === value) return;
    history.current.undo.push(snapshot());
    if (history.current.undo.length > 100) history.current.undo.shift();
    history.current.redo = [];
    history.current.current = next;
    onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent<TextInput>) => {
    if (event.nativeEvent.isComposing || !(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") { lessonFormatShortcut(event, value, change); return; }
    event.preventDefault();
    const redo = key === "y" || event.shiftKey;
    const from = redo ? history.current.redo : history.current.undo;
    const to = redo ? history.current.undo : history.current.redo;
    const next = from.pop();
    if (!next) return;
    to.push(snapshot()); history.current.current = next.value;
    flushSync(() => onChange(next.value));
    input.current?.setSelectionRange(next.start, next.end);
  };
  return { change, onKeyDown };
}
