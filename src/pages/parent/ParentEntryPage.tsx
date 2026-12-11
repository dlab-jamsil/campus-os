import { useState, type FormEvent } from "react";
import { parentCampusContact } from "../../entities/parent/config";
import type { ParentCredentials } from "../../entities/parent/models";
import { ParentContact } from "../../features/parent/ParentContact";
import { isApiError } from "../../shared/api/api-error";
import styles from "./ParentEntryPage.module.css";
import { BrandMark } from "../../shared/ui/BrandMark";

type Props = { hasLink: boolean; expired: boolean; ended: boolean; endingNotice: string; onVerify: (input: ParentCredentials) => Promise<void> };
export function ParentEntryPage({ hasLink, expired, ended, endingNotice, onVerify }: Props) {
  const [studentName, setStudentName] = useState(""), [phoneLast4, setPhoneLast4] = useState("");
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (pending) return;
    if (!studentName.trim()) { setError("학생 이름을 입력해 주세요."); return; }
    if (!/^[0-9]{4}$/.test(phoneLast4)) { setError("보호자 휴대폰 번호 끝 4자리를 입력해 주세요."); return; }
    setPending(true); setError("");
    try { await onVerify({ studentName: studentName.trim(), phoneLast4 }); setStudentName(""); setPhoneLast4(""); }
    catch (cause) {
      if (isApiError(cause) && cause.kind === "aborted") return;
      setError(isApiError(cause) && cause.status === 401 ? "입장 정보를 확인할 수 없어요. 이름과 번호를 확인하고 다시 시도해 주세요. 계속 열리지 않으면 학원에 새 링크를 요청해 주세요."
        : isApiError(cause) && cause.status === 429 ? "확인 요청이 많아요. 잠시 후 다시 시도해 주세요."
        : "연결하지 못했어요. 입력한 내용은 남아 있어요. 연결 상태를 확인하고 다시 시도해 주세요.");
    } finally { setPending(false); }
  };
  return <main className={styles.page}>
    <BrandMark className={styles.logo} decorative /><p className={styles.campus}>{parentCampusContact.name}</p><h1>우리 아이 학습 기록</h1>
    {ended ? <p role="status">{endingNotice || "이 기기에서 학습 기록을 닫았습니다."}</p> : expired && !error && <p role="status">확인 시간이 지났어요. 다시 확인하고 들어가 주세요.</p>}
    {!hasLink ? <div className={styles.notice}><h2>받은 링크를 다시 열어 주세요</h2><p>학원에서 받은 학생별 링크로 들어갈 수 있어요. 새로고침하거나 창을 닫았다면 원래 링크를 다시 열고 확인해 주세요.</p></div> : <form onSubmit={event => void submit(event)} aria-busy={pending}>
      <label>학생 이름<input autoComplete="off" maxLength={50} value={studentName} onChange={event => setStudentName(event.target.value)} required readOnly={pending} /></label>
      <label>보호자 휴대폰 번호 끝 4자리<input autoComplete="off" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={phoneLast4} onChange={event => setPhoneLast4(event.target.value.replace(/[^0-9]/g, ""))} required readOnly={pending} /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className="primary-button" disabled={pending} type="submit">{pending ? "확인하고 있어요" : "확인하고 들어가기"}</button>
      <p className={styles.help}>개인정보 보호를 위해 확인 후 일정 시간이 지나면 다시 확인합니다. 여러 번 확인되지 않으면 학원으로 문의해 주세요.</p>
    </form>}
    <ParentContact />
  </main>;
}
