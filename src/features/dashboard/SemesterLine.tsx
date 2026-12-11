import { useEffect, useRef, type CSSProperties } from "react";
import type { AcademicSemester } from "../../entities/schedule/api/schedule-repository";
import styles from "./SemesterLine.module.css";

type Station = { key: string; label: string; date: string; start: string; end: string };
const DAY = 86_400_000;
const shiftDate = (iso: string, days: number) => {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const shortDate = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

// 개강일 기준 달력 주차다. 개별 휴강일은 해당 요일의 수업에만 영향을 주므로 주 전체를 건너뛰지 않는다.
export function semesterStations(semester: AcademicSemester): Station[] {
  return Array.from({ length: semester.weekCount }, (_, index) => {
    const start = shiftDate(semester.startDate, index * 7);
    return { key: start, label: `${index + 1}주`, date: shortDate(start), start, end: shiftDate(start, 6) };
  });
}

export function SemesterLine({ semester, today }: { semester: AcademicSemester; today: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const stations = semesterStations(semester);
  const currentIndex = stations.findIndex((station) => today >= station.start && today <= station.end);
  const beforeStart = today < semester.startDate;
  const elapsedWeek = Math.floor((Date.parse(today) - Date.parse(semester.startDate)) / (7 * DAY));
  const weekStart = shiftDate(semester.startDate, elapsedWeek * 7);
  const holidays = semester.excludedDates.filter(date => date >= weekStart && date <= shiftDate(weekStart, 6)).sort();
  const caption = beforeStart ? "개강 전" : `개강 후 ${elapsedWeek + 1}주차`;
  const passedRatio = currentIndex >= 0 ? currentIndex / stations.length : beforeStart ? 0 : (stations.length - 1) / stations.length;

  // 폭 또는 글자가 바뀌어 현재 역이 가려지면 노선 안에서만 이동한다.
  useEffect(() => {
    const track = trackRef.current;
    const route = track?.querySelector("ol");
    if (!track || !route) return;
    const revealCurrent = () => {
      const current = track.querySelector('[aria-current="step"]');
      if (!current) return;
      const bounds = track.getBoundingClientRect();
      const station = current.getBoundingClientRect();
      if (station.left < bounds.left || station.right > bounds.right) {
        track.scrollLeft += station.left - bounds.left - (track.clientWidth - station.width) / 2;
      }
    };
    revealCurrent();
    const observer = new ResizeObserver(revealCurrent);
    observer.observe(track);
    observer.observe(route);
    return () => observer.disconnect();
  }, [currentIndex, semester.startDate]);

  return (
    <section aria-label={`${semester.name} 학기 노선`} className={styles.line}>
      <header><strong>{semester.name}</strong><span>{caption}</span></header>
      <div aria-label="개강일 기준 주차별 시작일" className={styles.track} ref={trackRef} role="region" tabIndex={0}>
        <ol style={{ "--stations": stations.length, "--progress": passedRatio } as CSSProperties}>
          {stations.map((station, index) => {
            const state = index === currentIndex ? "current" : (currentIndex >= 0 ? index < currentIndex : !beforeStart) ? "passed" : "upcoming";
            return (
              <li aria-current={state === "current" ? "step" : undefined} data-state={state} key={station.key}>
                <i aria-hidden="true" />
                <b>{station.label}</b>
                <time dateTime={station.start}>{station.date}</time>
              </li>
            );
          })}
        </ol>
      </div>
      {!beforeStart && holidays.length > 0 && <p className={styles.note}>이번 주 휴강일 {holidays.map(shortDate).join(" · ")}</p>}
      {!beforeStart && currentIndex < 0 && <p className={styles.note}>수업별 종강일은 시간표에서 확인하세요.</p>}
    </section>
  );
}
