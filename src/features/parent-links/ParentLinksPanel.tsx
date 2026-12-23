import { useEffect, useRef, useState } from "react";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { isApiError } from "../../shared/api/api-error";
import { ParentLinkDialog } from "./ParentLinkDialog";

type Props = { workspace: ParentLinksWorkspace; studentId: string; onRefresh: () => void };

export function ParentLinksPanel({ workspace, studentId, onRefresh }: Props) {
  const { query, selected, select, pending } = workspace;
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    select(studentId);
    return () => select(null);
  }, [open, select, studentId]);

  const close = () => {
    setOpen(false);
    onRefresh();
    requestAnimationFrame(() => opener.current?.focus());
  };
  return <>
    <button ref={opener} className="ghost-button" type="button" aria-haspopup="dialog" aria-expanded={open}
      disabled={pending} onClick={open ? close : () => setOpen(true)}>
      보호자 링크 관리
    </button>
    {open && (selected ? <ParentLinkDialog workspace={workspace} student={selected} onClose={close} />
      : query.error ? <div role="alert">{isApiError(query.error) && query.error.status === 403 ? "이 캠퍼스의 관리자만 보호자 링크를 관리할 수 있습니다." : "보호자 링크를 불러오지 못했습니다."} <button className="ghost-button" type="button" onClick={query.retry}>다시 시도</button></div>
      : <p role="status">보호자 링크 확인 중…</p>)}
  </>;
}
