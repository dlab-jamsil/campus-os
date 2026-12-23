import { useEffect, useRef, useState, type FormEvent } from "react";
import { individualChildren, rememberedChildren } from "../../entities/parent/link-storage";
import { parentCampusContact } from "../../entities/parent/config";
import type { ParentCredentials } from "../../entities/parent/models";
import { ParentContact } from "../../features/parent/ParentContact";
import { isApiError } from "../../shared/api/api-error";
import styles from "./ParentEntryPage.module.css";
import { BrandMark } from "../../shared/ui/BrandMark";

type Props = { onCommon: () => void; hasLink: boolean; expired: boolean; ended: boolean; endingNotice: string; onForget: () => Promise<void>; onVerify: (input: ParentCredentials) => Promise<number | undefined>;
  onResend: () => Promise<number>; onDevice: (id: string) => Promise<void>; onRemove: (id: string) => Promise<void> };
export function ParentEntryPage({ onCommon, hasLink, expired, ended, endingNotice, onForget, onVerify, onResend, onDevice, onRemove }: Props) {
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
  const input = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const run = async (action: () => Promise<void>) => {
    if (pending) return;
    setPending(true); setError(""); setNotice("");
    try { await action(); }
    catch (cause) {
      const status = isApiError(cause) ? cause.status : null;
      if (status === 429) setWait(60);
      setError(status === 429 ? "요청이 많아요. 1분 뒤 다시 시도해 주세요."
        : status === 503 ? "지금은 알림톡을 보낼 수 없어요. 학원에 문의해 주세요."
        : status === 401 ? "이 기기에서 확인할 수 없어요. 알림톡 링크를 열고 새 인증번호를 요청해 주세요."
        : "요청을 마치지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.");
    } finally { setPending(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (pending) return;
    if (!hasLink && !deviceId && !needsCode) return;
    if (!hasLink && !/^[0-9]{4}$/.test(phoneLast4)) { setError("보호자 휴대폰 번호 끝 4자리를 입력해 주세요."); return; }
    setPending(true); setError("");
    try {
      setNotice("");
      const seconds = await onVerify({ phoneLast4, deviceId, code: hasLink || needsCode ? code : undefined, remember: !deviceId && remember });
      setPhoneLast4(""); setCode("");
      if (seconds) {
        setNotice("인증번호가 만료되어 새 번호 발송을 요청했어요. 새 알림톡이 오면 입력해 주세요.");
        setWait(seconds); input.current?.focus();
      }
    }
    catch (cause) {
      if (isApiError(cause) && cause.kind === "aborted") return;
      if (hasLink) {
        input.current?.focus();
        if (isApiError(cause) && cause.status === 429) setWait(60);
        if (isApiError(cause) && cause.status === 400) return setError("알림톡에 적힌 인증번호를 그대로 입력해 주세요.");
        if (isApiError(cause) && cause.status === 503) return setError("지금은 새 번호를 보낼 수 없어요. 학원에 문의해 주세요.");
      }
      setError(isApiError(cause) && cause.status === 401 ? needsCode ? "휴대폰 번호와 가장 최근 알림톡의 확인번호를 확인해 주세요. 번호가 만료됐다면 학원에 새 번호를 요청해 주세요." : "입장 정보를 확인할 수 없어요. 가장 최근 알림톡의 인증번호를 확인해 주세요. 여러 번 틀려 잠겼다면 학원에 문의해 주세요."
        : isApiError(cause) && cause.status === 429 ? "확인 요청이 많아요. 1분 뒤 다시 시도해 주세요."
        : "연결하지 못했어요. 입력한 내용은 남아 있어요. 연결 상태를 확인하고 다시 시도해 주세요.");
    } finally { setPending(false); }
  };
  return <main className={styles.page}>
    <BrandMark className={styles.logo} decorative /><p className={styles.campus}>{parentCampusContact.name}</p><h1>우리 아이 학습 기록</h1>
    {ended ? <p role="status">{endingNotice || "이 기기에서 학습 기록을 닫았습니다."}</p> : expired && !error && <p role="status">확인 시간이 지났어요. 다시 확인하고 들어가 주세요.</p>}
    <form onSubmit={event => void submit(event)} aria-busy={pending}>
      {children.length > 1 && <fieldset disabled={pending}><legend>자녀 선택</legend>
        {children.map(child => <label key={child.id}><input type="radio" name="child" required checked={selected === child.id} onChange={() => setSelected(child.id)} />{child.label}</label>)}
      </fieldset>}
      {!hasLink && individualChildren().map(child => <section key={child.id} aria-label={child.label}>
        <button type="button" className="ghost-button" disabled={pending} onClick={() => void run(() => onDevice(child.id))}>{child.label} 기록 열기</button>
        <button type="button" className="ghost-button" disabled={pending} onClick={() => void run(async () => {
          await onRemove(child.id); setNotice("이 기기에서 자녀 연결을 해제했어요.");
        })}>{child.label} 기기 기억 삭제</button>
      </section>)}
      {hasLink ? <label>알림톡 인증번호<input ref={input} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]+" value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ""))} required readOnly={pending} /></label> : <label>보호자 휴대폰 번호 끝 4자리<input autoComplete="off" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={phoneLast4} onChange={event => setPhoneLast4(event.target.value.replace(/[^0-9]/g, ""))} required readOnly={pending} /></label>}
      {needsCode && <label>알림톡 확인번호 6자리<input autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ""))} required readOnly={pending} /></label>}
      {(hasLink || needsCode) && <label className={styles.remember}><input type="checkbox" checked={remember} disabled={pending} onChange={event => setRemember(event.target.checked)} />{hasLink ? "이 기기에서 30일 동안 인증번호 없이 입장하기" : "이 기기에서 기억하기"}</label>}
      {notice && <p role="status" className={styles.help}>{notice}</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className="primary-button" disabled={pending} type="submit">{pending ? "확인하고 있어요" : "확인하고 들어가기"}</button>
      {hasLink && <button className="ghost-button" type="button" disabled={pending || wait > 0} onClick={() => void run(async () => {
        setWait(await onResend()); setCode(""); input.current?.focus();
        setNotice("새 인증번호 요청을 접수했어요. 알림톡이 오지 않으면 학원에 문의해 주세요.");
      })}>{wait ? `새 번호 요청까지 ${wait}초` : "새 인증번호 요청하기"}</button>}
      {hasLink && <button type="button" className="ghost-button" disabled={pending} onClick={() => {
        setCode(""); setRemember(false); setError(""); setNotice(""); setWait(0); setAdding(true); onCommon();
      }}>공용 주소 확인번호로 다시 입장하기</button>}
      {!!children.length && <button type="button" disabled={pending} onClick={async () => {
        setPending(true);
        try { await onForget(); setSelected(""); setPhoneLast4(""); }
        catch { setError("연결을 해제하지 못했어요. 다시 시도해 주세요."); }
        finally { setPending(false); }
      }}>공용 주소에서 기억한 모든 자녀 연결 해제</button>}
      {!!saved.length && <button type="button" disabled={pending} onClick={() => {
        setAdding(!adding); setError(""); setCode(""); setRemember(false); setSelected("");
      }}>{adding ? "기억한 자녀로 돌아가기" : "확인번호로 다시 연결하거나 자녀 추가하기"}</button>}
    </form>
    <ParentContact />
  </main>;
}
