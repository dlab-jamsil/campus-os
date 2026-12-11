import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "../../shared/ui/Modal";
import styles from "./ParentRecords.module.css";

export function ParentMakeupGuidance({ count, scope, requestedIds }: { count: number; scope: string | null; requestedIds: string[] | null }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const handled = useRef<string | null>(null);
  const preferenceKey = scope ? `campus-os.parent.makeup-guidance.seen:${scope}` : null;
  const signature = requestedIds ? JSON.stringify([...new Set(requestedIds)].sort()) : null;
  useEffect(() => {
    if (!preferenceKey || !signature || handled.current === `${preferenceKey}:${signature}`) return;
    const ids = JSON.parse(signature) as string[];
    let seen: unknown = [];
    try { seen = JSON.parse(localStorage.getItem(preferenceKey) ?? "[]"); } catch { /* Device storage may be unavailable. */ }
    if (ids.some(id => !Array.isArray(seen) || !seen.includes(id))) {
      handled.current = `${preferenceKey}:${signature}`;
      trigger.current?.focus({ preventScroll: true });
      setOpen(true);
    }
  }, [preferenceKey, signature]);
  const close = () => {
    if (preferenceKey && signature) {
      try { localStorage.setItem(preferenceKey, signature); } catch { /* Closing remains available without storage. */ }
      handled.current = `${preferenceKey}:${signature}`;
    }
    setOpen(false);
  };
  return <section className={styles.notice} aria-label="보강 필요 안내">
    <h2>보강 시간 선택이 필요해요 · {count}건</h2>
    <p>나중에 선택해도 필요한 보강은 홈과 일정에서 확인할 수 있어요.</p>
    <button ref={trigger} type="button" className="ghost-button" onClick={() => setOpen(true)}>보강 안내 보기</button>
    {open && <Modal title="보강할 시간을 확인해 주세요" placement="bottom" onClose={close}>
      <div className={styles.section}><p>시간을 선택해야 하는 보강이 {count}건 있어요. 보강별로 안내된 시간 중에서 선택할 수 있습니다.</p>
        <Link className="primary-button" to="/parent/schedule" onClick={close}>보강 시간 확인하기</Link>
        <button type="button" className="ghost-button" onClick={close}>나중에</button>
        <p className={styles.meta}>나중에를 선택하면 이 기기에서 같은 보강 안내를 다시 띄우지 않아요. 새 보강이 생기면 다시 알려 드려요. 필요한 보강 표시는 계속 남아 있어요.</p>
      </div>
    </Modal>}
  </section>;
}
