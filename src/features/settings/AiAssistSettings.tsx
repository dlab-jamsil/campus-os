import { useEffect, useState } from "react";
import { otherPurposeLabel, purposeDescriptions, purposes, purposeLabels, type AiSettings } from "../../entities/campus-settings/ai";
import type { AiQueries } from "../../entities/campus-settings/api/ai";
import { isApiError } from "../../shared/api/api-error";
import styles from "./AiAssistSettings.module.css";
import form from "./CampusSettingsForm.module.css";

const usd = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" });
const money = (micro: number) => micro > 0 && micro < 10000 ? "$0.01 미만" : usd.format(micro / 1000000);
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
  return { enabled: value.enabled, purposes: value.purposes, otherPurposes: value.otherPurposes, monthlyBudgetMicroUsd, dailyLimitPerAccount };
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

export function AiAssistSettings({ api, value, change }: {
  api: AiQueries; value: Draft; change: (value: Draft) => void;
}) {
  const [retry, setRetry] = useState(0);
  const status = useReading(api.status, retry);
  const usage = useReading(api.usage, retry);
  const current = status.data;
  const month = usage.data;
  const warning = status.error || (current && (!current.enabled || current.budget !== "OK"));
  return <section className={form.section} aria-labelledby="ai-title">
    <div className={form.heading}><h2 id="ai-title">AI 작성 도우미</h2></div>
    <p><strong>사용 전에 개인정보 처리방침에 AI 처리와 국외 이전을 고지해 주세요.</strong> 초안은 자동으로 발송되지 않습니다.</p>
    <div className={styles.activation}>
      <label className={styles.choice}><input type="checkbox" aria-describedby="ai-status" checked={value.enabled}
        onChange={event => change({ ...value, enabled: event.target.checked })} />이 캠퍼스에서 사용</label>
      <div id="ai-status" role="status" className={styles.status} data-warning={Boolean(warning)}>
        <strong>현재 상태 · {current ? current.enabled ? "사용 가능" : "사용 불가" : status.error ?? "확인 중…"}</strong>
        {current && !current.providerReady && <span>AI 공급자가 준비되지 않아 캠퍼스에서 켜도 사용할 수 없습니다.</span>}
        {current?.budget === "EXHAUSTED" && <span>사용할 수 있는 월 예산이 없습니다.</span>}
        {current?.budget === "NEAR_LIMIT" && <span>캠퍼스 또는 전체 월 예산을 80% 이상 사용했습니다.</span>}
        {current?.budget === "UNKNOWN" && <span>월 예산 상태를 확인할 수 없습니다. 아래 사용량에서 예산을 확인해 주세요.</span>}
      </div>
      {!value.enabled && <small>꺼진 상태에서도 용도와 한도를 미리 설정할 수 있습니다.</small>}
    </div>
    <fieldset className={styles.options} aria-describedby={value.otherPurposes.length > 0 ? "ai-other-purposes" : undefined}><legend>허용할 용도</legend>
      {purposes.map(item => {
        const description = purposeDescriptions[item];
        const choice = <label className={styles.choice} key={item}>
          <input type="checkbox" checked={value.purposes.includes(item)} aria-describedby={description ? `ai-purpose-${item}` : undefined}
            onChange={event => change({ ...value, purposes: event.target.checked
              ? [...value.purposes, item] : value.purposes.filter(p => p !== item) })} />
          {purposeLabels[item]}
        </label>;
        return description ? <div className={styles.purpose} key={item}>{choice}<span id={`ai-purpose-${item}`}>{description}</span></div> : choice;
      })}
      {value.otherPurposes.length > 0 && <small id="ai-other-purposes">{otherPurposeLabel} {value.otherPurposes.length}개는 켜진 상태 그대로 저장됩니다. 모두 끄려면 이 캠퍼스에서 AI 사용을 해제하세요.</small>}
    </fieldset>
    <div className={styles.limits}>
      <label>계정별 24시간 한도(회)<input inputMode="numeric" value={value.daily} onChange={event => change({ ...value, daily: event.target.value })} /></label>
      <label>캠퍼스 월 예산(미국 달러)<input inputMode="decimal" value={value.budget} onChange={event => change({ ...value, budget: event.target.value })} /></label>
    </div>
    <p>용도를 선택하지 않거나 한도 또는 예산이 0이면 사용할 수 없습니다.</p>
    <div className={styles.usage}>
      {current && <span>내 계정 잔여 횟수 · 직전 24시간 기준 {current.remainingToday}회</span>}
      {month ? <>
        <strong>{month.month.replace(/^(\d{4})-0?(\d+)$/, "$1년 $2월")} 사용량 · {month.rows.reduce((sum, row) => sum + row.requests, 0)}회</strong>
        <span>{money(month.committed)} / {money(month.budget)}
          {month.budget > 0 && " (" + percent(month.committed / month.budget) + ")"} · 진행 중인 요청 포함</span>
        {month.budget > 0 && <progress aria-label="캠퍼스 월 예산 사용량" value={month.committed} max={month.budget} />}
        {month.rows.length > 0 && <table aria-label="용도별 이번 달 사용량">
          <thead><tr><th>용도</th><th>요청</th><th>성공률</th><th>삽입률</th><th>정산액</th></tr></thead>
          <tbody>{month.rows.map(row => <tr key={row.purpose ?? "other"}>
            <th scope="row">{row.purpose ? purposeLabels[row.purpose] : otherPurposeLabel}</th><td>{row.requests}회</td>
            <td>{percent(row.success)}</td><td>{percent(row.insertion)}</td><td>{money(row.cost)}</td>
          </tr>)}</tbody>
        </table>}
      </> : usage.error && usage.error === status.error ? null : <span>이번 달 사용량 · {usage.error ?? "확인 중…"}</span>}
      {(status.error || usage.error) && <button className="ghost-button" type="button" onClick={() => setRetry(retry + 1)}>AI 상태와 사용량 다시 확인</button>}
    </div>
  </section>;
}
