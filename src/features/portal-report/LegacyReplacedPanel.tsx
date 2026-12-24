import { useEffect, useRef, useState } from "react";
import { reportSectionLabels, type ReportSections } from "../../entities/portal-report/models";
import styles from "./PortalReportEditor.module.css";

/**
 * Shown when someone else created a template-based report for the same phase while this
 * three-section draft was unsaved. The input stays visible so it can be copied before switching.
 */
export function LegacyReplacedPanel({ sections, onOpen }: { sections: ReportSections; onOpen: () => void }) {
  const [copy, setCopy] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.scrollIntoView?.({ block: "start" }); heading.current?.focus({ preventScroll: true }); }, []);
  const text = (Object.keys(reportSectionLabels) as Array<keyof ReportSections>).map(key => `[${reportSectionLabels[key]}]\n${sections[key]}`).join("\n\n");
  const copyAll = async () => {
    try { await navigator.clipboard.writeText(text); setCopy("작성한 내용을 복사했어요. 양식 리포트에 붙여 넣어 주세요."); }
    catch { setCopy("복사하지 못했어요. 아래 글을 직접 선택해 복사해 주세요."); }
  };
  return <section className={styles.notice} aria-labelledby="legacy-replaced-title">
    <h3 id="legacy-replaced-title" ref={heading} tabIndex={-1}>양식 리포트가 먼저 만들어졌어요</h3>
    <p>다른 곳에서 이 유형의 리포트를 양식으로 만들어 세 칸 내용은 저장하지 않았어요. 아래 내용을 복사한 뒤 양식 리포트를 열어 주세요.</p>
    <p className={styles.preview} data-testid="legacy-replaced-text">{text}</p>
    {copy && <p role="status">{copy}</p>}
    <div className={styles.actions}>
      <button type="button" className="ghost-button" onClick={() => void copyAll()}>작성한 내용 복사</button>
      <button type="button" className="ghost-button" onClick={onOpen}>양식 리포트 열기 (이 입력은 닫혀요)</button>
    </div>
  </section>;
}
