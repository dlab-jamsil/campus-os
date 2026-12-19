import { useState } from "react";
import { Check, Palette } from "lucide-react";
import { courseAccentTones, type CourseAccentTone, type CourseAccent } from "../../entities/schedule/schedule-course-accent";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CourseColors.module.css";

const names = { green: "초록", blue: "파랑", violet: "보라", amber: "주황", rose: "분홍" };
type Colors = Record<string, CourseAccentTone>;

function read(key: string): Colors {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}") as Colors;
    return Object.fromEntries(Object.entries(saved).filter(([, tone]) => courseAccentTones.includes(tone)));
  } catch { return {}; }
}

export function useCourseColors(key: string, defaults: Record<string, CourseAccent>) {
  const [state, setState] = useState(() => ({ key, colors: read(key), temporary: false }));
  const colors = state.key === key ? state.colors : read(key);
  const accents = { ...defaults };
  for (const [id, tone] of Object.entries(colors)) accents[id] = { tone, trackLabel: "" };
  const choose = (id: string, tone?: CourseAccentTone) => {
    const next = { ...colors };
    if (tone) next[id] = tone;
    else delete next[id];
    let temporary = false;
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { temporary = true; }
    setState({ key, colors: next, temporary });
  };
  return { accents, colors, choose, temporary: state.key === key && state.temporary };
}

export function CourseColors({ sessions, settings }: { sessions: ScheduleSession[]; settings: ReturnType<typeof useCourseColors> }) {
  const [open, setOpen] = useState(false);
  const courses = new Map(sessions.map(item => [item.courseId, item.courseName]));
  if (!courses.size) return null;
  return <>
    <button type="button" className="ghost-button" onClick={() => setOpen(true)}><Palette size={16} aria-hidden="true"/>과정 색상</button>
    {open && <Modal title="과정 색상" onClose={() => setOpen(false)}>
      <p role="status">{settings.temporary ? "브라우저에 저장할 수 없어 이번 화면에만 적용됩니다." : "이 브라우저의 내 요일 시간표에만 적용됩니다. ‘자동’을 선택하면 과정 보드와 과정 분류에 따라 색상이 정해집니다."}</p>
      {Array.from(courses, ([id, name]) => <div className={styles.row} key={id} role="group" aria-label={name}>
        <strong>{name}</strong>
        <div><button type="button" aria-pressed={!settings.colors[id]} onClick={() => settings.choose(id)}>자동</button>
          {courseAccentTones.map(tone => <button type="button" key={tone} title={names[tone]} aria-label={names[tone]} aria-pressed={settings.colors[id] === tone} onClick={() => settings.choose(id, tone)}>
            <span style={{ backgroundColor: `var(--${tone}-ink)` }}>{settings.colors[id] === tone && <Check size={16} aria-hidden="true"/>}</span>
          </button>)}
        </div>
      </div>)}
    </Modal>}
  </>;
}
