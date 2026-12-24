import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Printer } from "lucide-react";
import styles from "./ParentReportPrintAction.module.css";

const imageWait = 8000;

/** Waits for report images (lazy ones included) so the print copy is not missing pictures. */
async function readyImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll("img"));
  images.forEach(image => { image.loading = "eager"; });
  const decoded = Promise.allSettled([document.fonts.ready, ...images.map(image => image.decode())]);
  await Promise.race([decoded, new Promise(resolve => setTimeout(resolve, imageWait))]);
}

/**
 * Opens the browser print dialog for the open report. Saving as PDF is the browser's own
 * "PDF로 저장" destination; nothing is generated on the server.
 * Mount it with `key={report.id}`: switching reports unmounts it, which cancels a pending
 * request so a new body never prints under the previous report's file name.
 */
export function ParentReportPrintAction({ target, fileName }: { target: RefObject<HTMLElement | null>; fileName: string }) {
  const [preparing, setPreparing] = useState(false), hint = useId();
  const cancelled = useRef(false);
  useEffect(() => { cancelled.current = false; return () => { cancelled.current = true; }; }, []);
  // Any print (this button or the browser menu) shows closed details such as attendance records.
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    // Repeated beforeprint events add to the list so afterprint still closes what was opened first.
    const open = () => { const closed = Array.from(target.current?.querySelectorAll<HTMLDetailsElement>("details:not([open])") ?? []); closed.forEach(item => { item.open = true; }); opened = [...opened, ...closed]; };
    const restore = () => { opened.forEach(item => { item.open = false; }); opened = []; };
    window.addEventListener("beforeprint", open);
    window.addEventListener("afterprint", restore);
    return () => { window.removeEventListener("beforeprint", open); window.removeEventListener("afterprint", restore); restore(); };
  }, [target]);
  const print = async () => {
    if (preparing || !target.current) return;
    setPreparing(true);
    try {
      await readyImages(target.current);
      if (cancelled.current || !target.current?.isConnected) return;
      const title = document.title;
      // Browsers propose the document title as the PDF file name.
      document.title = fileName;
      try { window.print(); } finally { document.title = title; }
    } finally { if (!cancelled.current) setPreparing(false); }
  };
  return <div className={styles.action}>
    <button className="ghost-button" type="button" disabled={preparing} aria-describedby={hint} onClick={() => void print()}><Printer size={18} aria-hidden="true" />{preparing ? "인쇄 준비 중…" : "인쇄·PDF 저장"}</button>
    <p id={hint} className={styles.hint}>인쇄 창에서 대상을 ‘PDF로 저장’으로 고르면 파일로 보관할 수 있어요.</p>
  </div>;
}
