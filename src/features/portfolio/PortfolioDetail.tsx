import { Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState } from "react";
import { statusLabels, toolLabels, type PortfolioWork } from "../../entities/portfolio/model";
import type { PortfolioCommands } from "../../entities/portfolio/ports";
import { Modal } from "../../shared/ui/Modal";
import { PortfolioViewer } from "./PortfolioViewer";
import styles from "./Portfolio.module.css";
export function PortfolioDetail({ work, commands, onEdit, onClose, onUpdated, onRefresh }: { work: PortfolioWork; onRefresh: () => void; commands: PortfolioCommands; onEdit: () => void; onClose: () => void; onUpdated: (work: PortfolioWork) => void }) {
  const [withdraw, setWithdraw] = useState(false);
  const [error, setError] = useState("");
  const act = async (action: "submit" | "withdraw" | "featured") => {
    setError("");
    try { onUpdated(await commands.act.execute({ work, action })); setWithdraw(false); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "변경하지 못했어요."); }
  };
  const pending = commands.act.isPending;
  return <Modal title={work.title} placement="drawer" onClose={onClose} dismissible={!pending}>
    <div className={styles.detail}><p>{work.courseName} · {toolLabels[work.tool]} · {statusLabels[work.status]}{work.featured && " · 대표 작품"}</p>
      <p>{work.studentName}의 작품 · {work.uploadedOnBehalf ? `${work.uploaderName} 대리 등록` : `${work.uploaderName} 등록`}</p>
      <p className={styles.description}>{work.description}</p>
      {work.reviewNote && <section className={styles.notice}><h3>선생님의 수정 요청</h3><p>{work.reviewNote}</p></section>}
      {work.publicComment && <section><h3>선생님의 한마디</h3><p>{work.publicComment}</p></section>}
      <PortfolioViewer key={`${work.id}:${work.mediaUploadId ?? "legacy"}`} work={work} onRefresh={onRefresh} />
      <div className={styles.actions}><IconButton tone="primary" label="작품 수정" type="button" onClick={onEdit} disabled={pending}><Pencil aria-hidden="true" size={18} /></IconButton>
        {["DRAFT", "CHANGES_REQUESTED", "WITHDRAWN"].includes(work.status) && <button type="button" className="ghost-button" disabled={pending} onClick={() => void act("submit")}>선생님께 제출</button>}
        {work.status === "APPROVED" && <button type="button" className="ghost-button" disabled={pending} onClick={() => void act("featured")}>{work.featured ? "대표 작품 해제" : "대표 작품으로 지정"}</button>}
        {work.status !== "WITHDRAWN" && <button type="button" className="ghost-button" disabled={pending} onClick={() => setWithdraw(true)}>작품 내리기</button>}
      </div>
      {withdraw && <section className={styles.notice}><p>작품을 내리면 보호자에게 보이지 않고 대표 작품 지정도 해제돼요. 작품과 등록 이력은 남습니다.</p><div className={styles.actions}><button type="button" className="ghost-button" onClick={() => setWithdraw(false)} disabled={pending}>취소</button><button type="button" className="primary-button" onClick={() => void act("withdraw")} disabled={pending}>내리기 확인</button></div></section>}
      {(error || commands.act.error) && <p role="alert" className={styles.error}>{error || commands.act.error?.message}</p>}
    </div>
  </Modal>;
}
