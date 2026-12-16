import { Copy } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { Modal } from "../../shared/ui/Modal";
import { useState, type FormEvent } from "react";
import type { ParentLinkIssued, ParentStudentLink } from "../../entities/parent/models";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { parentInstant } from "../../entities/parent/config";
import { isApiError } from "../../shared/api/api-error";
import styles from "./ParentLinkDialog.module.css";
import { brandPublicOrigin } from "../../shared/config/brand";
const auditLabels: Record<string, string> = { ISSUED: "링크 발급", REVOKED: "링크 폐기", UNLOCKED: "잠금 복구", LOCKED: "확인 시도 잠금", VERIFIED: "입장 확인", VERIFY_FAILED: "입장 확인 실패", READ: "공유 기록 조회", SESSION_CLOSED: "접속 종료", SESSION_REJECTED: "접속 거절", CHALLENGE_REJECTED: "확인 요청 거절" };
type Action = "issue" | "revoke" | "unlock";
export function ParentLinkDialog({ workspace, student, onClose }: { workspace: ParentLinksWorkspace; student: ParentStudentLink; onClose: () => void }) {
  const [relationId, setRelationId] = useState(""), [expires, setExpires] = useState("");
  const [confirm, setConfirm] = useState<Action | null>(null), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [issued, setIssued] = useState<ParentLinkIssued | null>(null), [copied, setCopied] = useState(false);
  const pending = workspace.pending || workspace.query.isLoading;
  const guardian = workspace.guardians.data?.find(g => g.relationId === relationId);
  const form = (event: FormEvent) => { event.preventDefault(); setError(""); if (!guardian || !expires || Date.parse(expires) <= Date.now()) { setError("보호자와 미래의 만료 시각을 확인해 주세요."); return; } setConfirm("issue"); };
  const act = async () => {
    if (!confirm || pending) return;
    const action = confirm; setError(""); setNotice("");
    try {
      if (action === "issue") { const result = await workspace.issue({ studentId: student.studentId, guardianRelationId: relationId, expiresAt: new Date(expires).toISOString() }); setIssued(result); setCopied(false); }
      else if (student.link) { await workspace.change(action, student.link); setNotice(action === "revoke" ? "링크를 폐기했습니다. 접속 중이던 보호자도 로그아웃되었습니다." : "잠금을 복구했습니다. 보호자가 받은 링크로 다시 확인할 수 있습니다."); }
      setConfirm(null);
    } catch (cause) {
      if (isApiError(cause) && cause.kind === "aborted") return;
      setConfirm(null);
      setError(isApiError(cause) && cause.status === 409 ? "다른 변경이 있거나 처리할 수 없는 상태입니다. 최신 목록을 다시 확인한 뒤 진행해 주세요." : isApiError(cause) && cause.status === 422 ? "보호자 관계와 미래의 만료 시각을 확인해 주세요." : action === "issue" ? "발급 결과를 확인하지 못했습니다. 목록을 확인한 뒤 링크가 필요하면 다시 발급할 수 있습니다." : "처리 결과를 확인하지 못했어요. 최신 상태를 다시 확인해 주세요.");
    }
  };
  const linkUrl = issued ? `${brandPublicOrigin()}/parent#key=${encodeURIComponent(issued.linkToken)}` : "";
  const copy = async () => { try { await navigator.clipboard.writeText(linkUrl); setCopied(true); setError(""); } catch { setError("복사하지 못했어요. 아래 링크를 직접 선택해 복사해 주세요."); } };
  return <Modal title={`${student.studentName} 보호자 링크`} dismissible={!pending} dismissOnBackdrop={!issued} onClose={onClose}>
    <div className={styles.content}>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status">{notice}</p>}
    {issued ? <section className={styles.issued}><h3>개인 링크를 발급했습니다</h3><p>이 화면을 닫기 전에 링크를 복사해 주세요. 선택한 보호자에게만 전달해 주세요.</p><label>발급한 링크<textarea readOnly value={linkUrl} rows={4} onFocus={event => event.target.select()} /></label><IconButton label={copied ? "다시 복사" : "링크 복사"} type="button" tone="primary" onClick={() => void copy()}><Copy aria-hidden="true" size={17} /></IconButton>{copied && <p role="status">클립보드에 복사했습니다.</p>}<p>만료 {parentInstant(issued.link.expiresAt, "Asia/Seoul")}</p><button type="button" className="ghost-button" onClick={onClose}>확인하고 닫기</button></section> : confirm ? <section className={styles.confirm}><h3>{confirm === "issue" ? student.link ? "링크를 재발급할까요?" : "개인 링크를 발급할까요?" : confirm === "revoke" ? "링크를 폐기할까요?" : "확인 잠금을 복구할까요?"}</h3>
      {confirm === "issue" ? <><p>{guardian?.label} · 번호 끝 {guardian?.phoneLast4}</p><p>만료 {parentInstant(new Date(expires).toISOString(), "Asia/Seoul")}</p><p>{student.link ? "기존 링크는 즉시 만료됩니다. 접속 중인 보호자도 새 링크로 다시 접속해야 합니다." : "이 학생의 공유 기록을 확인할 수 있는 링크를 만듭니다."}</p><p>링크는 한 번만 표시되니 발급 직후 복사해 주세요.</p></> : <p>{confirm === "revoke" ? "기존 링크를 더 이상 사용할 수 없고 접속 중인 보호자도 바로 로그아웃됩니다. 학생의 기록은 삭제되지 않습니다." : "확인 실패로 잠긴 링크를 다시 사용할 수 있게 합니다. 만료·폐기된 링크는 새로 발급해야 합니다."}</p>}
      <div className={styles.actions}><button className="ghost-button" disabled={pending} type="button" onClick={() => setConfirm(null)}>돌아가기</button><button className="primary-button" disabled={pending} type="button" onClick={() => void act()}>{pending ? "처리 중" : confirm === "issue" ? student.link ? "재발급" : "발급" : confirm === "revoke" ? "폐기" : "잠금 복구"}</button></div></section> : <>
      {student.link && <section className={styles.current}><h3>현재 링크</h3><p>만료 {parentInstant(student.link.expiresAt, "Asia/Seoul")}</p><p>{student.link.lastVerifiedAt ? `최근 입장 확인 ${parentInstant(student.link.lastVerifiedAt, "Asia/Seoul")}` : "아직 입장 확인 기록이 없습니다."}</p><p>인증 실패 {student.link.failedAttempts}회</p><div className={styles.actions}>{student.link.status === "LOCKED" && <button type="button" className="ghost-button" disabled={pending} onClick={() => setConfirm("unlock")}>잠금 복구</button>}{student.link.status !== "REVOKED" && <button type="button" className="ghost-button" disabled={pending} onClick={() => setConfirm("revoke")}>링크 폐기</button>}</div></section>}
      <form onSubmit={form}><h3>{student.link ? "링크 재발급" : "개인 링크 발급"}</h3>{workspace.guardians.isLoading && <p role="status">보호자 정보를 확인하고 있습니다.</p>}{workspace.guardians.error && <div role="alert"><p>보호자를 불러오지 못했어요.</p><button type="button" className="ghost-button" onClick={workspace.guardians.retry}>보호자 다시 불러오기</button></div>}
        <label>보호자<select value={relationId} onChange={event => setRelationId(event.target.value)} required disabled={pending || workspace.guardians.isLoading}><option value="">보호자 선택</option>{workspace.guardians.data?.map(g => <option key={g.relationId} value={g.relationId}>{g.label} · 번호 끝 {g.phoneLast4}{g.primary ? " · 대표" : ""}</option>)}</select></label>{workspace.guardians.data?.length === 0 && <p>학생 관리에서 보호자 관계를 먼저 등록해 주세요.</p>}
        <label>만료 시각 (이 기기의 시간대)<input type="datetime-local" value={expires} onChange={event => setExpires(event.target.value)} required disabled={pending} /></label><button type="submit" className="primary-button" disabled={pending || !guardian || !!workspace.guardians.error}>{student.link ? "재발급 전 확인" : "발급 정보 확인"}</button>
      </form>
      {student.link && <section className={styles.history}><h3>최근 링크 이력</h3>{workspace.history.isLoading && <p role="status">이력을 불러오는 중입니다.</p>}{workspace.history.error && <div role="alert"><p>이력을 불러오지 못했어요.</p><button type="button" className="ghost-button" onClick={workspace.history.retry}>이력 다시 불러오기</button></div>}<ul>{workspace.history.data?.map(item => <li key={item.id}><strong>{auditLabels[item.action] ?? "기타 기록"}</strong><span>{parentInstant(item.occurredAt, "Asia/Seoul")}</span></li>)}</ul>{workspace.history.data?.length === 0 && <p>표시할 이력이 없습니다.</p>}</section>}
    </>}
  </div></Modal>;
}
