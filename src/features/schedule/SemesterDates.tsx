import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import styles from "./SemesterDates.module.css";
import { IconButton } from "../../shared/ui/IconButton";

export function SemesterDates({ startDate, excludedDates, onChange }: { startDate: string; excludedDates: string[]; onChange: (dates: string[]) => void }) {
  const [date, setDate] = useState("");
  const days: { date: string; excluded: boolean }[] = [];
  if (startDate) {
    const cursor = new Date(`${startDate}T12:00:00Z`);
    let count = 0;
    while (count < 11 && days.length < 100 && !Number.isNaN(cursor.getTime())) {
      const value = cursor.toISOString().slice(0, 10);
      const excluded = excludedDates.includes(value);
      days.push({ date: value, excluded });
      if (!excluded) count += 1;
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    }
  }
  return <div className={styles.content}>
    <div className={styles.input}><label><span>휴강일</span><input type="date" min={startDate || undefined} value={date} onChange={(event) => setDate(event.target.value)} /></label><button className="ghost-button" type="button" disabled={!date || date < startDate || excludedDates.includes(date)} onClick={() => { onChange([...excludedDates, date].sort()); setDate(""); }}><Plus aria-hidden="true" size={16} /> 추가</button></div>
    {excludedDates.length > 0 && <ul className={styles.dates}>{excludedDates.map((value) => <li key={value}><time>{value}</time><IconButton label={`${value} 휴강일 삭제`} onClick={() => onChange(excludedDates.filter((item) => item !== value))}><Trash2 aria-hidden="true" size={16} /></IconButton></li>)}</ul>}
    {days.length > 0 && <div className={styles.preview}><strong>11회 수업 · 예상 마지막 수업 {days[days.length - 1]?.date}</strong><p>시작일과 같은 요일 기준입니다. 반별 종료일은 수업 요일에 따라 달라집니다.</p><ol aria-label="예상 수업일">{days.map((day) => <li key={day.date} data-excluded={day.excluded}><time>{day.date.slice(5).replace("-", "/")}</time>{day.excluded && <span>휴강</span>}</li>)}</ol></div>}
  </div>;
}
