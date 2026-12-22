import { useState, type FormEvent } from "react";
import { rememberedChildren } from "../../entities/parent/link-storage";
import { parentCampusContact } from "../../entities/parent/config";
import type { ParentCredentials } from "../../entities/parent/models";
import { ParentContact } from "../../features/parent/ParentContact";
import { isApiError } from "../../shared/api/api-error";
import styles from "./ParentEntryPage.module.css";
import { BrandMark } from "../../shared/ui/BrandMark";

type Props = { hasLink: boolean; expired: boolean; ended: boolean; endingNotice: string; onForget: () => Promise<void>; onVerify: (input: ParentCredentials) => Promise<void> };
export function ParentEntryPage({ hasLink, expired, ended, endingNotice, onForget, onVerify }: Props) {
  const [phoneLast4, setPhoneLast4] = useState("");
  const [remember, setRemember] = useState(false);
  const [selected, setSelected] = useState("");
  const [code, setCode] = useState("");
  const [adding, setAdding] = useState(false);
  const saved = hasLink ? [] : rememberedChildren();
  const needsCode = adding || (!hasLink && !saved.length);
  const children = needsCode ? [] : saved;
  const deviceId = needsCode ? undefined : children.length === 1 ? children[0].id : selected || undefined;
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (pending) return;
    if (!hasLink && !deviceId && !needsCode) return;
    if (!/^[0-9]{4}$/.test(phoneLast4)) { setError("보호자 휴대폰 번호 끝 4자리를 입력해 주세요."); return; }
    setPending(true); setError("");
    try { await onVerify({ phoneLast4, deviceId, code: needsCode ? code : undefined, remember: !deviceId && remember }); setPhoneLast4(""); setCode(""); }
    catch (cause) {
      if (isApiError(cause) && cause.kind === "aborted") return;
      setError(isApiError(cause) && cause.status === 401 ? needsCode ? "휴대폰 번호와 가장 최근 알림톡의 확인번호를 확인해 주세요. 번호가 만료됐다면 학원에 새 번호를 요청해 주세요." : "입장 정보를 확인할 수 없어요. 번호를 확인하고 다시 시도해 주세요. 계속 열리지 않으면 학원에 새 링크를 요청해 주세요."
        : isApiError(cause) && cause.status === 429 ? "확인 요청이 많아요. 잠시 후 다시 시도해 주세요."
        : "연결하지 못했어요. 입력한 내용은 남아 있어요. 연결 상태를 확인하고 다시 시도해 주세요.");
    } finally { setPending(false); }
  };
  return <main className={styles.page}>
    <BrandMark className={styles.logo} decorative /><p className={styles.campus}>{parentCampusContact.name}</p><h1>우리 아이 학습 기록</h1>
    {ended ? <p role="status">{endingNotice || "이 기기에서 학습 기록을 닫았습니다."}</p> : expired && !error && <p role="status">확인 시간이 지났어요. 다시 확인하고 들어가 주세요.</p>}
    {ended && saved.length > 0 && <p>이 기기에 자녀 연결이 남아 있어요. 기억하지 않으려면 아래에서 모든 자녀 연결을 해제해 주세요.</p>}
    <form onSubmit={event => void submit(event)} aria-busy={pending}>
      {children.length > 1 && <fieldset disabled={pending}><legend>자녀 선택</legend>
        {children.map(child => <label key={child.id}><input type="radio" name="child" required checked={selected === child.id} onChange={() => setSelected(child.id)} />{child.label}</label>)}
      </fieldset>}
      <label>보호자 휴대폰 번호 끝 4자리<input autoComplete="off" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={phoneLast4} onChange={event => setPhoneLast4(event.target.value.replace(/[^0-9]/g, ""))} required readOnly={pending} /></label>
      {needsCode && <label>알림톡 확인번호 6자리<input autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ""))} required readOnly={pending} /></label>}
      {(hasLink || needsCode) && <label className={styles.remember}><input type="checkbox" checked={remember} disabled={pending} onChange={event => setRemember(event.target.checked)} />이 기기에서 기억하기</label>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className="primary-button" disabled={pending} type="submit">{pending ? "확인하고 있어요" : "확인하고 들어가기"}</button>
      {!!children.length && <button className={styles.forget} type="button" disabled={pending} onClick={async () => {
        setPending(true);
        try { await onForget(); setSelected(""); setPhoneLast4(""); }
        catch { setError("연결을 해제하지 못했어요. 다시 시도해 주세요."); }
        finally { setPending(false); }
      }}>이 기기에서 모든 자녀 연결 해제</button>}
      {(hasLink || !!saved.length) && <button type="button" disabled={pending} onClick={() => {
        setAdding(!adding); setError(""); setCode(""); setRemember(false); setSelected("");
      }}>{adding ? (hasLink ? "기존 링크로 돌아가기" : "기억한 자녀로 돌아가기") : "확인번호로 다시 연결하거나 자녀 추가하기"}</button>}
    </form>
    <ParentContact />
  </main>;
}
