import { useContext } from "react";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { useId, useRef } from "react";
import { Ellipsis, Paperclip, Plus, Settings2, Trash2 } from "lucide-react";
import styles from "./LessonEditor.module.css";

export function LessonPageTools({ onResources, onSettings, onAdd, onDelete, last }: {
  onResources: () => void; onSettings: () => void; onAdd: () => void; onDelete: () => void; last: boolean;
}) {
  const canDelete = useContext(DeletionContext)?.canEditLessons === true;
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const run = (action: () => void) => { panel.current?.hidePopover(); trigger.current?.focus(); action(); };
  return <div className={styles.tools}>
    <button ref={trigger} className="ghost-button" type="button" aria-label="페이지 도구" title="페이지 도구" popoverTarget={id}><Ellipsis size={18}/></button>
    <div className={styles.toolMenu} ref={panel} popover="auto" id={id} role="group" aria-label="페이지 도구">
      <button type="button" onClick={() => run(onResources)}><Paperclip size={16}/>첨부 자료</button>
      <button type="button" onClick={() => run(onAdd)}><Plus size={16}/>페이지 추가</button>
      <button type="button" onClick={() => run(onSettings)}><Settings2 size={16}/>챕터 설정</button>
      {canDelete && <button className="danger-button" type="button" disabled={last} onClick={() => run(onDelete)}><Trash2 size={16}/>페이지 삭제</button>}
    </div>
  </div>;
}
