import { RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { Modal } from "../../shared/ui/Modal";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ParentLinkIssued, ParentStudentLink } from "../../entities/parent/models";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { parentInstant } from "../../entities/parent/config";
import { isApiError } from "../../shared/api/api-error";
import styles from "./ParentLinkDialog.module.css";
const auditLabels: Record<string, string> = {
  SEND_PENDING: "발송 대기", SEND_SENT: "발송 완료", SEND_FAILED: "발송 실패", SEND_UNKNOWN: "발송 결과 확인 필요", SEND_CANCELLED: "발송 취소",
  RESEND_SUPPRESSED: "인증번호 재발송 제한",
  DEVICE_CREATED: "기기 기억", DEVICE_FORGOTTEN: "기기 기억 삭제", DEVICE_SESSION: "기기로 입장", DEVICE_REJECTED: "기기 입장 실패",
  ISSUED: "링크 발급", REVOKED: "링크 폐기", UNLOCKED: "잠금 복구", LOCKED: "확인 시도 잠금", VERIFIED: "입장 확인", VERIFY_FAILED: "입장 확인 실패", READ: "공유 기록 조회", SESSION_CLOSED: "접속 종료", SESSION_REJECTED: "접속 거절", CHALLENGE_REJECTED: "확인 요청 거절" };
type Action = "issue" | "revoke" | "unlock";
export function ParentLinkDialog({ workspace, student, onClose }: { workspace: ParentLinksWorkspace; student: ParentStudentLink; onClose: () => void }) {
  const [relationId, setRelationId] = useState(""), [expires, setExpires] = useState("");
  const [confirm, setConfirm] = useState<Action | null>(null), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [issued, setIssued] = useState<ParentLinkIssued | null>(null);
  const result = useRef<HTMLParagraphElement>(null);
  useEffect(() => { result.current?.focus(); }, [notice, error]);
  const attempt = useRef({ body: "", key: "" });
  const last = workspace.history.data?.find(item => item.action.startsWith("SEND_"))?.action;
  const delivery = issued && (!last || student.link?.id !== issued.linkId) ? "SEND_" + issued.status : last;
  const blocked = delivery === "SEND_PENDING" || delivery === "SEND_UNKNOWN" || !!workspace.history.error || workspace.history.isLoading || !!workspace.query.error;
  const pending = workspace.pending || workspace.query.isLoading;
  const guardian = workspace.guardians.data?.find(g => g.relationId === relationId);
  const form = (event: FormEvent) => { event.preventDefault(); setError(""); if (!guardian || !expires || Date.parse(expires) <= Date.now() || Date.parse(expires) > Date.now() + 180 * 86400000) { setError("보호자와 앞으로 180일 이내의 만료 시각을 확인해 주세요."); return; } setConfirm("issue"); };
  const act = async () => {
    if (!confirm || pending) return;
    const action = confirm; setError(""); setNotice("");
    try {
      if (action === "issue") {
        if (!guardian || blocked) return;
        const input = { studentId: student.studentId, guardianRelationId: relationId, expiresAt: new Date(expires).toISOString() };
        const body = JSON.stringify(input);
        if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
        const result = await workspace.issue({ ...input, idempotencyKey: attempt.current.key });
        attempt.current.body = "";
        setIssued(result); setNotice("알림톡 요청을 접수했습니다. 최근 이력에서 발송 결과를 확인해 주세요.");
      }
      else if (student.link) { await workspace.change(action, student.link); setNotice(action === "revoke" ? "링크를 폐기했습니다. 접속 중이던 보호자도 로그아웃되었습니다." : "잠금을 복구했습니다. 보호자가 링크에서 새 인증번호를 요청해야 합니다."); }
      setConfirm(null);
    } catch (cause) {
      if (isApiError(cause) && cause.kind === "aborted") return;
      setConfirm(null);
      const status = isApiError(cause) ? cause.status : null;
      setError(status === 403 ? "이 캠퍼스의 관리자만 발송할 수 있습니다."
        : status === 429 && isApiError(cause) ? `발송 요청이 많습니다. ${cause.retryAfterSeconds ?? 60}초 후 다시 확인해 주세요.`
        : status === 503 ? "알림톡 발송 상태를 확인해 주세요. 결과가 확인될 때까지 다시 보내지 마세요."
        : status === 400 ? "입력한 보호자와 만료 시각을 확인해 주세요."
        : status === 409 ? "다른 변경이 있거나 처리할 수 없는 상태입니다. 최신 목록을 다시 확인한 뒤 진행해 주세요." : isApiError(cause) && cause.status === 422 ? "보호자 관계와 미래의 만료 시각을 확인해 주세요." : action === "issue" ? "발송 결과를 확인하지 못했습니다. 이력을 확인하고 같은 정보로 다시 시도해 주세요." : "처리 결과를 확인하지 못했어요. 최신 상태를 다시 확인해 주세요.");
    }
  };
  return <Modal title={`${student.studentName} 보호자 링크`} dismissible={!pending} onClose={onClose}>
    <div className={styles.content}>
    {error && <p ref={result} tabIndex={-1} role="alert" className={styles.error}>{error}</p>}{notice && <p ref={result} tabIndex={-1} role="status">{notice}</p>}
    {confirm ? <section className={styles.confirm}><h3>{confirm === "issue" ? student.link ? "링크를 재발급하고 알림톡을 보낼까요?" : "입장 알림톡을 보낼까요?" : confirm === "revoke" ? "링크를 폐기할까요?" : "확인 잠금을 복구할까요?"}</h3>
      {confirm === "issue" ? <><p>{guardian?.label} · 번호 끝 {guardian?.phoneLast4}</p><p>만료 {parentInstant(new Date(expires).toISOString(), "Asia/Seoul")}</p><p>{student.link ? "이 학생의 다른 보호자를 포함해 기존 링크와 기기 기억이 모두 해제됩니다. 접속 중인 보호자도 새 링크로 다시 접속해야 합니다." : "이 학생의 공유 기록을 확인할 수 있는 링크를 만듭니다."}</p><p>링크와 인증번호를 알림톡 한 건으로 보냅니다.</p></> : <p>{confirm === "revoke" ? "기존 링크를 더 이상 사용할 수 없고 접속 중인 보호자도 바로 로그아웃됩니다. 학생의 기록은 삭제되지 않습니다." : "확인 실패로 잠긴 링크를 다시 사용할 수 있게 합니다. 만료·폐기된 링크는 새로 발급해야 합니다."}</p>}
      <div className={styles.actions}><button autoFocus className="ghost-button" disabled={pending} type="button" onClick={() => setConfirm(null)}>돌아가기</button><button className="primary-button" disabled={pending} type="button" onClick={() => void act()}>{pending ? "처리 중" : confirm === "issue" ? "알림톡 보내기" : confirm === "revoke" ? "폐기" : "잠금 복구"}</button></div></section> : <>
      {student.link && <section className={styles.current}><h3>현재 링크</h3><p>만료 {parentInstant(student.link.expiresAt, "Asia/Seoul")}</p><p>{student.link.lastVerifiedAt ? `최근 입장 확인 ${parentInstant(student.link.lastVerifiedAt, "Asia/Seoul")}` : "아직 입장 확인 기록이 없습니다."}</p><p>인증 실패 {student.link.failedAttempts}회</p><div className={styles.actions}>{student.link.status === "LOCKED" && <button type="button" className="ghost-button" disabled={pending} onClick={() => setConfirm("unlock")}>잠금 복구</button>}{student.link.status !== "REVOKED" && <button type="button" className="ghost-button" disabled={pending} onClick={() => setConfirm("revoke")}>링크 폐기</button>}</div></section>}
      {workspace.query.error && <p role="alert">최신 링크를 확인하지 못했습니다. 발송 상태를 새로고침해 주세요.</p>}
      {(student.link || issued || workspace.query.error) && <div className={styles.delivery}>
        {delivery && <p role="status">{auditLabels[delivery]}{delivery === "SEND_PENDING" && " · 발송이 끝날 때까지 재발급할 수 없습니다."}{delivery === "SEND_FAILED" && " · 보호자와 만료 시각을 확인하고 재발급해 주세요."}{delivery === "SEND_UNKNOWN" && " · 결과가 확인될 때까지 재발급할 수 없습니다."}</p>}
        <IconButton label="발송 상태 새로고침" disabled={pending} onClick={() => { workspace.query.retry(); workspace.history.retry(); }}><RefreshCw size={16} /></IconButton>
      </div>}
      <form onSubmit={form}><h3>{student.link ? "링크 재발급" : "입장 알림톡 발송"}</h3>{workspace.guardians.isLoading && <p role="status">보호자 정보를 확인하고 있습니다.</p>}{workspace.guardians.error && <div role="alert"><p>보호자를 불러오지 못했어요.</p><button type="button" className="ghost-button" onClick={workspace.guardians.retry}>보호자 다시 불러오기</button></div>}
        <label>보호자<select value={relationId} onChange={event => setRelationId(event.target.value)} required disabled={pending || workspace.guardians.isLoading}><option value="">보호자 선택</option>{workspace.guardians.data?.map(g => <option key={g.relationId} value={g.relationId}>{g.label} · 번호 끝 {g.phoneLast4}{g.primary ? " · 대표" : ""}</option>)}</select></label>{workspace.guardians.data?.length === 0 && <p>학생 관리에서 보호자 관계를 먼저 등록해 주세요.</p>}
        <label>만료 시각 (이 기기의 시간대)<input type="datetime-local" value={expires} onChange={event => setExpires(event.target.value)} required disabled={pending} /></label><button type="submit" className="primary-button" disabled={pending || blocked || !guardian || !!workspace.guardians.error}>{student.link ? "재발급 전 확인" : "발송 정보 확인"}</button>
      </form>
      {student.link && <section className={styles.history}><h3>최근 링크 이력</h3>{workspace.history.isLoading && <p role="status">이력을 불러오는 중입니다.</p>}{workspace.history.error && <div role="alert"><p>이력을 불러오지 못했어요.</p><button type="button" className="ghost-button" onClick={workspace.history.retry}>이력 다시 불러오기</button></div>}<ul>{workspace.history.data?.map(item => <li key={item.id}><strong>{auditLabels[item.action] ?? "기타 기록"}</strong><span>{parentInstant(item.occurredAt, "Asia/Seoul")}</span></li>)}</ul>{workspace.history.data?.length === 0 && <p>표시할 이력이 없습니다.</p>}</section>}
    </>}
  </div></Modal>;
}
