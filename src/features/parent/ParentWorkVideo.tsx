import { useRef, type ReactNode } from "react";
import type { ParentWork } from "../../entities/parent/models";
import { videoEmbedSource, videoSourceKind } from "../../shared/lib/video-source";
import { RecoverableVideo, type VideoFailure } from "../../shared/ui/RecoverableVideo";
import styles from "./ParentWorkCard.module.css";

type Props = { work: ParentWork; media: string | undefined; hasSource: boolean; onRefresh: () => void };

/** Approved-work video for guardians. Signed URLs are renewed only through the parent projection. */
export function ParentWorkVideo({ work, media, hasSource, onRefresh }: Props) {
  const region = useRef<HTMLDivElement>(null);
  const label = work.mediaAltText || `${work.title} 실행 영상`;
  const fallback = <p className={styles.fallback}>{hasSource ? "아래 작품 설명과 작품 링크로 먼저 확인해 주세요." : "아래 작품 설명으로 먼저 확인해 주세요."}</p>;
  const openLink = (text: string) => media && <a className={styles.textLink} href={media} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{text}</a>;
  const notice = (state: string, title: string, actions: ReactNode, alert = false) => <div className={styles.videoNotice} data-video-state={state} role={alert ? "alert" : undefined}>
    <p className={styles.noticeTitle}>{title}</p>{state !== "external" && fallback}{actions && <div className={styles.noticeActions}>{actions}</div>}
  </div>;
  const kind = media ? videoSourceKind(media) : "invalid";
  // Unparseable or non-http(s) values may come from student input: no link, no media source.
  if (!media || kind === "invalid") return notice("missing", "영상을 지금 볼 수 없어요.", <button className="primary-button" type="button" onClick={onRefresh}>영상 다시 불러오기</button>);
  const embed = kind === "embed" ? videoEmbedSource(media) : null;
  // 허용 호스트의 플레이어만 sandbox iframe으로 연다. 출처 주소 전체 대신 origin만 보내 /parent 토큰 경로가 새지 않게 한다.
  if (embed) return <div className={styles.video} data-video-state="embed" role="group" aria-label={`${work.title} 영상`}>
    <iframe allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen className={styles.embed} loading="lazy" referrerPolicy="strict-origin" sandbox="allow-scripts allow-same-origin allow-presentation" src={embed} title={label} />
    <p className={styles.embedLink}>재생되지 않으면 {openLink("영상 열기 (새 창)")}</p>
  </div>;
  if (kind === "external" || kind === "embed") return notice("external", "이 영상은 외부 사이트에서 재생돼요.", openLink("영상 열기 (새 창)"));
  if (kind === "unsupported") return notice("unsupported", "이 기기에서는 영상을 바로 재생할 수 없어요.", openLink("새 창에서 영상 열기"));
  const failure = (state: VideoFailure, retry: () => void) => state === "unsupported"
    ? notice("unsupported", "이 기기에서는 영상을 바로 재생할 수 없어요.", openLink("새 창에서 영상 열기"), true)
    : notice("failed", "영상을 재생하지 못했어요. 연결을 확인하고 다시 시도해 주세요.", <><button className="primary-button" type="button" onClick={() => { retry(); requestAnimationFrame(() => region.current?.focus()); }}>다시 시도</button>{openLink("새 창에서 영상 열기")}</>, true);
  return <div ref={region} className={styles.video} tabIndex={-1} aria-label={`${work.title} 영상`} role="group">
    <RecoverableVideo url={media} label={label} className={styles.player} version={work} hideOnFailure onRefresh={onRefresh} renderFailure={failure} />
  </div>;
}
