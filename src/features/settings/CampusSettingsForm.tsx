import { AiAssistSettings, aiDraft, parseDraft } from "./AiAssistSettings";
import type { AiQueries } from "../../entities/campus-settings/api/ai";
import { useEffect, useState, type FormEvent } from "react";
import type {
  CampusNotificationPolicy,
  CampusNotificationTiming,
  CampusSettings,
} from "../../entities/campus-settings/models";
import type { UpdateCampusSettingsInput } from "../../entities/campus-settings/api/campus-settings-repository";
import styles from "./CampusSettingsForm.module.css";

type PolicyKey = "absence" | "makeup" | "feedback";

const policyLabels: Record<PolicyKey, string> = {
  absence: "결석 안내",
  makeup: "보강 안내",
  feedback: "피드백 안내",
};

const timingOptions: Record<PolicyKey, { value: CampusNotificationTiming; label: string }[]> = {
  absence: [
    { value: "immediate", label: "즉시" },
    { value: "after-class", label: "수업 후" },
  ],
  makeup: [
    { value: "immediate", label: "즉시" },
    { value: "one-day-before", label: "하루 전" },
  ],
  feedback: [
    { value: "immediate", label: "즉시" },
    { value: "manual", label: "직접 발송" },
  ],
};

const enabledPolicy = (policy: CampusNotificationPolicy, key: PolicyKey): CampusNotificationPolicy => ({
  enabled: policy.enabled,
  timing: policy.enabled && policy.timing !== "disabled" ? policy.timing : timingOptions[key][0].value,
});

export function CampusSettingsForm({
  ai,
  error,
  isLocked,
  isPending,
  onSave,
  settings,
}: {
  ai: AiQueries | null;
  error: string | null;
  isLocked: boolean;
  isPending: boolean;
  onSave: (input: UpdateCampusSettingsInput) => Promise<unknown>;
  settings: CampusSettings;
}) {
  const [draft, setDraft] = useState(() => aiDraft(settings.aiAssist));
  const [prefix, setPrefix] = useState(settings.temporaryPasswordPrefix);
  const [digits, setDigits] = useState(settings.temporaryPasswordDigitCount);
  const [name, setName] = useState(settings.name);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [defaultWeeks, setDefaultWeeks] = useState(settings.semesterDefaults.defaultWeeks?.toString() ?? "");
  const [smsSenderNumber, setSmsSenderNumber] = useState("");
  const [clearSmsSender, setClearSmsSender] = useState(false);
  const [notifications, setNotifications] = useState(() => ({
    absence: enabledPolicy(settings.notifications.absence, "absence"),
    makeup: enabledPolicy(settings.notifications.makeup, "makeup"),
    feedback: enabledPolicy(settings.notifications.feedback, "feedback"),
  }));
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(aiDraft(settings.aiAssist));
    setPrefix(settings.temporaryPasswordPrefix);
    setDigits(settings.temporaryPasswordDigitCount);
    setName(settings.name);
    setTimezone(settings.timezone);
    setDefaultWeeks(settings.semesterDefaults.defaultWeeks?.toString() ?? "");
    setSmsSenderNumber("");
    setClearSmsSender(false);
    setNotifications({
      absence: enabledPolicy(settings.notifications.absence, "absence"),
      makeup: enabledPolicy(settings.notifications.makeup, "makeup"),
      feedback: enabledPolicy(settings.notifications.feedback, "feedback"),
    });
    setValidationError(null);
  }, [settings]);

  const updatePolicy = (key: PolicyKey, patch: Partial<CampusNotificationPolicy>) => {
    setNotifications((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    if (!/^[\x21-\x7E]{0,20}$/.test(prefix) || !Number.isInteger(digits) || digits < 4 || digits > 8) {
      setValidationError("접두어는 공백 없는 영문, 숫자, 기호 20자 이하, 숫자 자리수는 4~8자리로 입력해 주세요.");
      return;
    }
    if (prefix.length + digits < 5) {
      setValidationError("임시 비밀번호가 5자 이상이 되도록 접두어나 자리수를 늘려 주세요");
      return;
    }
    const parsedWeeks = defaultWeeks.trim() === "" ? null : Number(defaultWeeks);
    if (!name.trim() || !timezone.trim()) {
      setValidationError("캠퍼스명과 시간대를 입력해 주세요.");
      return;
    }
    if (parsedWeeks !== null && (!Number.isSafeInteger(parsedWeeks) || parsedWeeks < 1 || parsedWeeks > 52)) {
      setValidationError("기본 학기 주수는 1주에서 52주 사이로 입력해 주세요.");
      return;
    }
    if (!clearSmsSender && smsSenderNumber.trim()) {
      const normalized = smsSenderNumber.replace(/[^0-9]/g, "");
      if (!/^0[0-9]{8,10}$/.test(normalized) || !/^[0-9()\-\s]+$/.test(smsSenderNumber)) {
        setValidationError("문자 발신번호를 지역번호 또는 휴대전화 번호 형식으로 입력해 주세요.");
        return;
      }
    }
    const aiAssist = draft && parseDraft(draft);
    if (aiAssist === null) {
      setValidationError("AI 한도는 0 이상의 정수로, 월 예산은 0 이상 소수점 여섯 자리까지 입력해 주세요.");
      return;
    }
    try {
      await onSave({
        temporaryPasswordPrefix: prefix,
        temporaryPasswordDigitCount: digits,
        name,
        timezone,
        defaultSemesterWeeks: parsedWeeks,
        smsSenderNumber: clearSmsSender
          ? null
          : smsSenderNumber.trim() || undefined,
        absenceNotification: settings.notifications.absence,
        makeupNotification: notifications.makeup.enabled
          ? notifications.makeup
          : { enabled: false, timing: "disabled" },
        feedbackNotification: notifications.feedback.enabled
          ? notifications.feedback
          : { enabled: false, timing: "disabled" },
        aiAssist,
        version: settings.version,
      });
    } catch {
      // The async command exposes the normalized error beside the form.
    }
  };

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <section aria-labelledby="campus-basic-heading" className={styles.section}>
        <div className={styles.heading}>
          <h2 id="campus-basic-heading">기본 설정</h2>
        </div>
        <div className={styles.fieldGrid}>
          <label>
            <span>캠퍼스명</span>
            <input maxLength={120} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label>
            <span>시간대</span>
            <input maxLength={50} onChange={(event) => setTimezone(event.target.value)} placeholder="Asia/Seoul" required value={timezone} />
          </label>
          <label>
            <span>기본 학기 주수</span>
            <input max={52} min={1} onChange={(event) => setDefaultWeeks(event.target.value)} placeholder={`제안 ${settings.semesterDefaults.suggestedDefaultWeeks}주`} type="number" value={defaultWeeks} />
            {!settings.semesterDefaults.configured && <small>아직 저장하지 않았습니다. {settings.semesterDefaults.suggestedDefaultWeeks}주는 추천 기간입니다.</small>}
          </label>
        </div>
      </section>

      <section aria-labelledby="temporary-password-heading" className={styles.section}>
        <div className={styles.heading}><h2 id="temporary-password-heading">임시 비밀번호 규칙</h2></div>
        <p>학생·강사·관리자 계정을 새로 발급하거나 재발급할 때 적용합니다. 기존 비밀번호는 바뀌지 않습니다.</p>
        <div className={`${styles.fieldGrid} ${styles.passwordFields}`}>
          <label><span id="temporary-password-prefix-label">접두어</span><input aria-labelledby="temporary-password-prefix-label" aria-describedby="temporary-password-prefix-hint" name="temporaryPasswordPrefix" spellCheck={false} autoComplete="off" maxLength={20} onChange={(event) => setPrefix(event.target.value)} value={prefix} /><small id="temporary-password-prefix-hint">공백 없는 영문, 숫자, 기호 20자 이하. 비워 두면 숫자만 사용합니다.</small></label>
          <label><span><span id="temporary-password-digits-label">숫자 자리수</span> <small id="temporary-password-length" aria-live="polite">총 {prefix.length + digits}자</small></span><select aria-labelledby="temporary-password-digits-label" aria-describedby="temporary-password-length" onChange={(event) => setDigits(Number(event.target.value))} value={digits}>{[4, 5, 6, 7, 8].map((value) => <option key={value} value={value}>{value}자리</option>)}</select></label>
        </div>
        <p>미리보기 <output aria-label="임시 비밀번호 미리보기">{prefix}{"01234567".slice(0, digits)}</output></p>
        <p>예시이며 실제 발급 시 임의의 숫자로 생성됩니다. 첫 로그인 후 본인이 비밀번호를 변경합니다.</p>
      </section>

      <section aria-labelledby="sms-heading" className={styles.section}>
        <div className={styles.heading}>
          <h2 id="sms-heading">캠퍼스 발신번호</h2>
          <span>{settings.sms.senderNumberMasked ?? "미설정"}</span>
        </div>
        <p>이 번호를 바꿔도 뿌리오에 등록한 실제 발신번호는 변경되지 않습니다.</p>
        <label>
          <span>{settings.sms.senderConfigured ? "발신번호 변경" : "문자 발신번호"}</span>
          <input
            autoComplete="off"
            disabled={clearSmsSender}
            inputMode="tel"
            maxLength={30}
            onChange={(event) => setSmsSenderNumber(event.target.value)}
            placeholder="02-123-4567"
            type="tel"
            value={smsSenderNumber}
          />
          {settings.sms.senderConfigured && <small>비워 두면 현재 {settings.sms.senderNumberMasked} 번호를 유지합니다. 새 번호를 입력한 경우에만 교체됩니다.</small>}
        </label>
        {settings.sms.senderConfigured && <label className={styles.clearChoice}>
          <input checked={clearSmsSender} onChange={(event) => { setClearSmsSender(event.target.checked); setSmsSenderNumber(""); }} type="checkbox" />
          <span>발신번호 설정 해제</span>
        </label>}
      </section>

      <section aria-labelledby="notifications-heading" className={styles.section}>
        <div className={styles.heading}><h2 id="notifications-heading">알림 정책</h2></div>
        <p>출석·결석 알림은 문자 발송의 자동 알림에서 설정합니다.</p>
        <div className={styles.policyList}>
          {(Object.keys(policyLabels) as PolicyKey[]).filter(key => key !== "absence").map((key) => (
            <div className={styles.policy} key={key}>
              <label className={styles.policyToggle}>
                <input
                  checked={notifications[key].enabled}
                  onChange={(event) => updatePolicy(key, { enabled: event.target.checked })}
                  type="checkbox"
                />
                <span>{policyLabels[key]}</span>
              </label>
              <label>
                <span>발송 시점</span>
                <select
                  disabled={!notifications[key].enabled}
                  onChange={(event) => updatePolicy(key, { timing: event.target.value as CampusNotificationTiming })}
                  value={notifications[key].timing}
                >
                  {timingOptions[key].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>
          ))}
        </div>
      </section>

      {ai && draft && <AiAssistSettings api={ai} value={draft} change={setDraft} version={settings.version} />}
      {(validationError || error) && <p className={styles.error} role="alert">{validationError ?? error}</p>}
      <div className={styles.actions}>
        <p>저장한 값은 현재 로그인한 캠퍼스에만 적용됩니다.</p>
        <button className="primary-button" disabled={isPending || isLocked} type="submit">
          {isPending ? "저장 중…" : isLocked ? "최신 설정 확인 필요" : "설정 저장"}
        </button>
      </div>
    </form>
  );
}
