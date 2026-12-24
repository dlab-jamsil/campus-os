import { useId, useState, type RefObject } from "react";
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
 */
export function ParentReportPrintAction({ target, fileName }: { target: RefObject<HTMLElement | null>; fileName: string }) {
  const [preparing, setPreparing] = useState(false), hint = useId();
  const print = async () => {
    if (preparing || !target.current) return;
    setPreparing(true);
    try {
      await readyImages(target.current);
      if (!target.current?.isConnected) return;
      const title = document.title;
      // Browsers propose the document title as the PDF file name.
      document.title = fileName;
      try { window.print(); } finally { document.title = title; }
    } finally { setPreparing(false); }
  };
  return <div className={styles.action}>
    <button className="ghost-button" type="button" disabled={preparing} aria-describedby={hint} onClick={() => void print()}><Printer size={18} aria-hidden="true" />{preparing ? "인쇄 준비 중…" : "인쇄·PDF 저장"}</button>
    <p id={hint} className={styles.hint}>인쇄 창에서 대상을 ‘PDF로 저장’으로 고르면 파일로 보관할 수 있어요.</p>
  </div>;
}
