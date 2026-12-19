import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { IntegrationState, MessageIntegration, TestChannel } from "../../entities/campus-settings/api/message-integration";
import { isApiError } from "../../shared/api/api-error";
import { IconButton } from "../../shared/ui/IconButton";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { AttendanceTalkSwitch } from "./AttendanceTalkSwitch";
import styles from "./MessageIntegrationPanel.module.css";

const mode = (live: boolean, test: boolean) => live ? "운영 연동 완료" : test ? "테스트만 가능" : "미설정";
const unknown = "접수 여부를 알 수 없습니다. 다시 보내기 전에 뿌리오 발송 내역을 확인해 주세요.";

export function MessageIntegrationPanel({ api }: { api: MessageIntegration }) {
  const confirm = useConfirmation();
  const [state, setState] = useState<IntegrationState | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<TestChannel>("SMS");
  const [selected, setSelected] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");
  const current = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    current.current = controller;
    setState(null); setFailed(false); setPending(false); setSelected(""); setResult(""); setPhone("");
    api.load(controller.signal).then(data => {
      if (!controller.signal.aborted) {
        setState(data);
        setChannel(data.smsTest ? "SMS" : "ALIMTALK");
      }
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [api, reload]);

  const digits = phone.replace(/[- ]/g, "");
  const valid = /^010\d{8}$/.test(digits);
  const template = state?.templates.find(t => String(t.id) === selected);
  const sms = channel === "SMS";
  const content = sms ? state?.smsContent : template?.content;
  const send = async () => {
    const signal = current.current?.signal;
    if (pending || !valid || !content || !signal || signal.aborted) return;
    setPending(true);
    try {
      const label = sms ? "문자" : "알림톡";
      const target = digits.replace(/(\d{3})(\d{4})(\d{4})/, "$1-$2-$3");
      if (!await confirm({ title: label + " 테스트를 보낼까요?", destructive: false, confirmLabel: "1건 보내기",
        description: target + " 번호로 실제 발송되며 비용이 발생합니다.\n\n" + content }) || signal.aborted) return;
      setResult("");
      const status = await api.send(channel, digits, template, signal);
      if (!signal.aborted) setResult(status === "ACCEPTED" ? "뿌리오가 " + label + " 1건을 접수했습니다. 휴대전화에서 수신을 확인해 주세요."
        : ["PERMANENT_FAILURE", "TRANSIENT_FAILURE"].includes(status) ? "발송 요청이 거절됐습니다. 뿌리오 설정과 잔액을 확인해 주세요." : unknown);
    } catch (error) {
      if (!signal.aborted) setResult(isApiError(error) && error.status === 429 ? "30초 후 다시 시도해 주세요."
        : isApiError(error) && error.status === 409 ? "연동 설정이나 양식이 바뀌었습니다. 새로고침해 주세요."
        : isApiError(error) && error.status === 403 ? "관리자만 테스트를 보낼 수 있습니다." : unknown);
    } finally {
      if (!signal.aborted) setPending(false);
    }
  };

  return <section className={styles.panel} aria-labelledby="integration-heading">
    <header><h2 id="integration-heading">뿌리오 연동</h2>
      <IconButton label="연동 상태 새로고침" disabled={pending} onClick={() => setReload(v => v + 1)}><RefreshCw size={16} /></IconButton>
    </header>
    {!state ? <p role="status">{failed ? "연동 상태를 불러오지 못했습니다." : "설정 확인 중…"}</p> : <>
      <dl>
        <div><dt>문자</dt><dd>{mode(state.smsLive, state.smsTest)}</dd></div>
        <div><dt>알림톡</dt><dd>{state.alimtalkTest && !state.alimtalkLive && !state.templates.length ? "승인 양식 필요" : mode(state.alimtalkLive, state.alimtalkTest)}</dd></div>
        {state.sender && <div><dt>실제 발신번호</dt><dd>{state.sender}</dd></div>}
      </dl>
      <AttendanceTalkSwitch key={reload} requester={api.requester} live={state.alimtalkLive} />
      {(state.smsTest || state.alimtalkTest) && <details>
        <summary data-disclosure>테스트 발송</summary>
        <fieldset disabled={pending}>
          <label>발송 방식<select value={channel} onChange={e => { setChannel(e.target.value as TestChannel); setResult(""); }}>
            {state.smsTest && <option value="SMS">문자</option>}
            {state.alimtalkTest && <option value="ALIMTALK">알림톡</option>}
          </select></label>
          {!sms && (state.templates.length === 0 ? <p>사용 가능한 승인 양식이 없습니다.</p> :
            <label>승인 양식<select value={selected} onChange={e => { setSelected(e.target.value); setResult(""); }}>
              <option value="">양식 선택</option>
              {state.templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select></label>)}
          <label>받을 휴대전화 번호<input type="tel" autoComplete="off" placeholder="010-0000-0000" maxLength={13}
            value={phone} onChange={e => { setPhone(e.target.value); setResult(""); }} /></label>
          {phone && !valid && <p>010으로 시작하는 11자리를 입력해 주세요.</p>}
          <button type="button" className="primary-button" disabled={!valid || !content || pending} onClick={send}>발송 내용 확인</button>
        </fieldset>
        {result && <p role="status">{result}</p>}
      </details>}
    </>}
  </section>;
}
