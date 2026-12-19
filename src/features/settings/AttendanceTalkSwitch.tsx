import { useEffect, useState } from "react";
import { getMessageTemplates, type MessageRequester } from "../../entities/messages/api/message-repository";
import { getAttendanceNotifications, saveAttendanceNotifications } from "../../entities/messages/api/notification-repository";
import { attendanceKinds } from "../../entities/messages/notification-models";
import { isApiError } from "../../shared/api/api-error";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import styles from "./MessageIntegrationPanel.module.css";

async function load(requester: MessageRequester, signal: AbortSignal) {
  const [settings, templates] = await Promise.all([
    getAttendanceNotifications(requester, signal), getMessageTemplates(requester, signal),
  ]);
  // The PUT replaces every link. Never submit an incomplete configuration.
  if (settings.templates.length !== attendanceKinds.length ||
    !attendanceKinds.every(kind => settings.templates.some(link => link.kind === kind))) {
    throw new Error("출석 알림 설정을 확인할 수 없습니다.");
  }
  return { settings, templates, signal };
}

export function AttendanceTalkSwitch({ requester, live }: { requester: MessageRequester; live: boolean }) {
  const confirm = useConfirmation();
  const [data, setData] = useState<Awaited<ReturnType<typeof load>> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    setBusy(false);
    load(requester, controller.signal).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("등하원 알림 설정을 불러오지 못했습니다. 연동 상태를 새로고침해 주세요.");
    });
    return () => controller.abort();
  }, [requester]);

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">등하원 알림 확인 중…</p>;
  const { settings, templates, signal } = data;
  const links = settings.templates.filter(link => link.templateId !== null);
  const mixed = links.some(link => {
    const template = templates.find(item => item.id === link.templateId);
    return !["ARRIVAL", "DEPARTURE"].includes(link.kind) || template?.channel !== "ALIMTALK"
      || template.defaultChannelPolicy !== "ALIMTALK_ONLY";
  });
  const ready = links.length > 0 && links.every(link => link.supported && link.state === "READY");
  const label = "등하원 알림톡 자동 발송";
  const schedule = links.map(link => link.kind === "ARRIVAL" ? "등원" : "하원").join("·")
    + " " + settings.startsAt.slice(0, 5) + "–" + settings.endsAt.slice(0, 5);
  const blocked = mixed || (!settings.enabled && (!live || !ready));
  const toggle = async () => {
    if (blocked || busy || signal.aborted) return;
    setBusy(true);
    try {
      if (!settings.enabled && !await confirm({
        title: "등하원 알림톡을 켤까요?", confirmLabel: "자동 발송 켜기", destructive: false,
        description: schedule + "\n이후 출결을 기록하면 해당 학생의 보호자에게 알림톡을 보냅니다. 캠퍼스 전체에 적용되며 발송 비용이 발생합니다.",
      })) return;
      if (signal.aborted) return;
      const saved = await saveAttendanceNotifications(requester, { ...settings, enabled: !settings.enabled });
      if (!signal.aborted) setData({ ...data, settings: saved });
    } catch (cause) {
      if (!signal.aborted) setError(isApiError(cause) && cause.status === 409
        ? "다른 관리자가 출석 알림을 변경했습니다. 연동 상태를 새로고침해 주세요."
        : "저장 결과를 확인하지 못했습니다. 연동 상태를 새로고침해 주세요.");
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };

  return <div className={styles.talk}>
    <div className={styles.row}>
      <strong>{label}</strong>
      {!mixed && <button type="button" role="switch" aria-label={label} aria-checked={settings.enabled}
        className={styles.toggle} disabled={busy || blocked} onClick={toggle}>
        <span aria-hidden="true" />{settings.enabled ? "켜짐" : "꺼짐"}
      </button>}
    </div>
    {mixed ? <p>다른 알림도 연결되어 있어요. 문자 발송 › 자동 알림에서 함께 관리해 주세요.</p> : <>
      {links.length > 0 && <p>{schedule}</p>}
      {!live && <p>알림톡 운영 발송이 연결되지 않았습니다.</p>}
      {!ready && <p>문자 발송 › 자동 알림에서 등원 또는 하원에 ‘알림톡만’ 양식을 연결해 주세요.</p>}
    </>}
  </div>;
}
