import { useState } from "react";
import type { KioskDisplay } from "../../entities/dashboard/api/dashboard-repository";
import { KioskNoticeCard } from "../../entities/dashboard/ui/KioskNoticeCard";
import { FormField, SelectControl, TextInput } from "../../shared/ui/FormControls";
import styles from "./AnnouncementPanel.module.css";

export const koreanDate = (date: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(date);
export const midnight = (date: string) => date ? new Date(date + "T00:00:00+09:00").toISOString() : "";

async function thumbnail(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error("5MB 이하의 JPG, PNG, WebP 파일을 선택해 주세요.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (const size of [960, 720, 480, 320]) {
      const ratio = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.82);
      if (data.startsWith("data:image/jpeg;base64,") && data.length <= 160_000) return data;
    }
    throw new Error("더 작은 이미지를 선택해 주세요.");
  } finally {
    bitmap.close();
  }
}

type Props = {
  value: KioskDisplay;
  change: (value: KioskDisplay) => void;
  title: string;
  content: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
};

export function KioskNoticeEditor({ value, change, title, content, busy, setBusy }: Props) {
  const [error, setError] = useState("");
  const upload = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      change({ ...value, image: await thumbnail(file) });
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof DOMException) ? cause.message : "이미지를 읽지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };
  return <fieldset className={styles.editor} disabled={busy}>
    <legend>태블릿 공지</legend>
    <small>고정 공지를 먼저 보여주고, 최신순으로 최대 10건까지 표시해요.</small>
    <small>로비를 지나는 누구나 볼 수 있어요. 개인정보가 없는 문구와 이미지를 사용해 주세요.</small>
    <div className={styles.formRow}>
      <FormField label="구분"><SelectControl value={value.tag} onChange={event => change({ ...value, tag: event.target.value })}>
        {["안내", "휴강", "행사", "모집"].map(tag => <option key={tag}>{tag}</option>)}
      </SelectControl></FormField>
      <FormField label="태블릿 시작일"><TextInput type="date" value={value.startsAt ? koreanDate(new Date(value.startsAt)) : ""}
        onChange={event => change({ ...value, startsAt: midnight(event.target.value) })} /></FormField>
    </div>
    <FormField label="등하원 완료 안내 (선택, 최대 40자)"><TextInput maxLength={40} value={value.completion ?? ""}
      onChange={event => change({ ...value, completion: event.target.value || null })} /></FormField>
    <label>이미지 한 장 (선택, 최대 5MB)
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void upload(file);
      }} />
    </label>
    {busy && <small role="status">이미지 준비 중…</small>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {value.image && <button className="ghost-button" type="button" onClick={() => change({ ...value, image: null })}>이미지 제거</button>}
    <strong>태블릿 미리보기</strong>
    <KioskNoticeCard notices={[{ ...value, title: title || "제목", content: content || "내용" }]} />
    {value.completion && <small>완료 화면 · {value.completion}</small>}
  </fieldset>;
}
