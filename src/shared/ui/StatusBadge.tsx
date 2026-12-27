import styles from "./StatusBadge.module.css";

export type StatusTone = "action" | "warn" | "progress" | "done" | "neutral";

// 알려진 상태 전체를 매칭한다. '미게시'·'발급 전'을 완료 단어의 포함 여부로
// 판단하지 않으며, 정상 운영·비공개·알 수 없는 상태는 중립으로 둔다.
// 새 소비자 문구는 여기에 명시하거나 호출부에서 의미에 맞는 tone을 전달한다.
const toneRules: [StatusTone, RegExp][] = [
  ["action", /^(?:실패|오류|거절|확인 필요|검토 필요|확인 대기|전송 확인 필요|전송 실패|발송 실패|일부 실패|결석|미납|잠김|만료)$/],
  ["warn", /^(?:부분 확인|보류|낮음|수업 적합도 낮음|작성 필요|지각|미도착|휴강|후속 연락|대기|안내 대기|임시|임시 원생|준비 중|미확인|발급 전)$/],
  ["progress", /^(?:휴원|보강|보강 예정|결석 예정|진행 중|작성 중|응시 중|전송 중|수집 중|편집 중|발송 예정|응시 예정|체험 예정|예정|신규|신규 문의|예약|발송 중|처리 중)$/],
  ["done", /^(?:재원|등록 전환|높음|수업 적합도 높음|완료|확인 완료|수집 완료|안내 완료|전송 완료|발송 완료|연락 완료|출석|전송됨|발송됨|성공|연결됨|공개|학생 공개|공유|배정|발급|확인됨|게시|게시됨|게시 v[1-9]\d*|취득)$/],
];

export function statusTone(status: string): StatusTone {
  return toneRules.find(([, pattern]) => pattern.test(status))?.[0] ?? "neutral";
}

export function StatusBadge({ status, tone }: { status: string; tone?: StatusTone }) {
  const resolved = tone ?? statusTone(status);
  return <span className={`status-badge ${styles.badge}`} data-status={status} data-tone={resolved}>{status}</span>;
}
