import { useEffect, useState } from "react";
import { purposes, purposeLabels, type AiSettings } from "../../entities/campus-settings/ai";
import type { AiQueries } from "../../entities/campus-settings/api/ai";
import { isApiError } from "../../shared/api/api-error";
import styles from "./AiAssistSettings.module.css";
import form from "./CampusSettingsForm.module.css";

const dollars = (micro: number) => String(micro).padStart(7, "0").replace(/(\d{6})$/, ".$1").replace(/\.?0+$/, "");
const percent = (value: number) => value.toLocaleString("ko-KR", { style: "percent", maximumFractionDigits: 1 });

export function aiDraft(settings?: AiSettings) {
  return settings && { ...settings, daily: String(settings.dailyLimitPerAccount), budget: dollars(settings.monthlyBudgetMicroUsd) };
}

type Draft = NonNullable<ReturnType<typeof aiDraft>>;

export function parseDraft(value: Draft): AiSettings | null {
  if (!/^\d+(\.\d{1,6})?$/.test(value.budget) || !/^\d+$/.test(value.daily)) return null;
  const [whole, fraction = ""] = value.budget.split(".");
  const monthlyBudgetMicroUsd = Number(whole + fraction.padEnd(6, "0"));
  const dailyLimitPerAccount = Number(value.daily);
  if (!Number.isSafeInteger(monthlyBudgetMicroUsd) || dailyLimitPerAccount > 2147483647) return null;
  return { enabled: value.enabled, purposes: value.purposes, monthlyBudgetMicroUsd, dailyLimitPerAccount };
}

function useReading<T>(load: (signal: AbortSignal) => Promise<T>, retry: number) {
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    setResult({});
    load(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ data });
    }).catch(cause => {
      if (!controller.signal.aborted) setResult({ error: isApiError(cause) && cause.status === 422
        ? "전체 월 예산을 확인할 수 없습니다. 시스템 담당자에게 문의해 주세요."
        : "불러오지 못했습니다." });
    });
    return () => controller.abort();
  }, [load, retry]);
  return result;
}

function Usage({ api }: { api: AiQueries }) {
  const [retry, setRetry] = useState(0);
  const status = useReading(api.status, retry);
  const usage = useReading(api.usage, retry);
  const current = status.data;
  const month = usage.data;
  return <div className={styles.usage} aria-live="polite">
    <strong>저장된 설정 기준 · {current ? current.enabled ? "사용 가능" : "사용 불가" : status.error ?? "상태 확인 중…"}</strong>
    {current && <>
      {!current.providerReady && <span>AI 공급자가 준비되지 않아 캠퍼스에서 켜도 사용할 수 없습니다.</span>}
      {current.budget !== "OK" && <span>캠퍼스 또는 전체 월 예산을 {current.budget === "EXHAUSTED" ? "모두 사용했습니다." : "80% 이상 사용했습니다."}</span>}
      <span>내 계정 잔여 횟수 {current.remainingToday}회</span>
    </>}
    {month ? <>
      <strong>이번 달 사용량 ({month.month}) · {month.rows.reduce((sum, row) => sum + row.requests, 0)}회</strong>
      <span>예약액 포함 {dollars(month.committed)} / {dollars(month.budget)}달러
        {month.budget > 0 && " (" + percent(month.committed / month.budget) + ")"}</span>
      {month.budget > 0 && <progress aria-label="캠퍼스 월 예산 사용량" value={month.committed} max={month.budget} />}
      {month.rows.length > 0 && <table aria-label="용도별 이번 달 사용량">
        <thead><tr><th>용도</th><th>요청</th><th>성공률</th><th>삽입률</th><th>정산액<br />(달러)</th></tr></thead>
        <tbody>{month.rows.map(row => <tr key={row.purpose}>
          <th scope="row">{purposeLabels[row.purpose]}</th><td>{row.requests}회</td>
          <td>{percent(row.success)}</td><td>{percent(row.insertion)}</td><td>{dollars(row.cost)}</td>
        </tr>)}</tbody>
      </table>}
    </> : <span>이번 달 사용량 · {usage.error ?? "확인 중…"}</span>}
    {(status.error || usage.error) && <button className="ghost-button" type="button" onClick={() => setRetry(retry + 1)}>AI 상태와 사용량 다시 확인</button>}
  </div>;
}

export function AiAssistSettings({ api, value, change, version }: {
  api: AiQueries; value: Draft; change: (value: Draft) => void; version: number;
}) {
  return <section className={form.section} aria-labelledby="ai-title">
    <div className={form.heading}><h2 id="ai-title">AI 작성 도우미</h2></div>
    <p>사용 전에 개인정보 처리방침에 AI 처리와 국외 이전을 고지해 주세요. 초안은 자동으로 발송되지 않습니다.</p>
    <label className={styles.choice}><input type="checkbox" checked={value.enabled}
      onChange={event => change({ ...value, enabled: event.target.checked })} />이 캠퍼스에서 사용</label>
    <fieldset className={styles.options}><legend>허용할 용도</legend>
      {purposes.map(item => <label className={styles.choice} key={item}>
        <input type="checkbox" checked={value.purposes.includes(item)}
          onChange={event => change({ ...value, purposes: event.target.checked
            ? [...value.purposes, item] : value.purposes.filter(p => p !== item) })} />
        {purposeLabels[item]}
      </label>)}
    </fieldset>
    <div className={styles.limits}>
      <label>계정별 24시간 한도(회)<input inputMode="numeric" value={value.daily} onChange={event => change({ ...value, daily: event.target.value })} /></label>
      <label>캠퍼스 월 예산(미국 달러)<input inputMode="decimal" value={value.budget} onChange={event => change({ ...value, budget: event.target.value })} /></label>
    </div>
    <p>용도를 선택하지 않거나 한도 또는 예산이 0이면 사용할 수 없습니다.</p>
    <Usage api={api} key={version} />
  </section>;
}
