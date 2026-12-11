import type { PortfolioStatus, PortfolioTool, PortfolioWork } from "./model";

/**
 * run-spec의 도구별 보는 방법. BE #384 기준 제품 안에서 직접 실행을 지원하는 도구는 아직 없다.
 * link: 공식 공유 페이지를 새 창으로, deploy: 학생이 배포한 주소를 새 창으로, video: 실행 영상·이미지로 확인한다.
 * 지원 계약이 생기기 전에는 어떤 도구도 LMS 안에서 실행하지 않는다.
 */
export type PortfolioRunMode = "link" | "deploy" | "video";
export type PortfolioRunGuide = { mode: PortfolioRunMode; shown: string; submit: string; linkLabel: string };

export const portfolioRunGuides: Record<PortfolioTool, PortfolioRunGuide> = {
  SCRATCH: { mode: "link", shown: "포트폴리오에서는 스크래치 공유 페이지를 새 창으로 열어 확인해요.", submit: "스크래치에서 프로젝트를 공유한 뒤 주소를 붙여 넣어요.", linkLabel: "스크래치에서 열기 (새 창)" },
  ENTRY: { mode: "link", shown: "포트폴리오에서는 엔트리 작품 페이지를 새 창으로 열어 확인해요.", submit: "엔트리에서 작품을 공개한 뒤 주소를 붙여 넣어요.", linkLabel: "엔트리에서 열기 (새 창)" },
  TURTLE: { mode: "video", shown: "turtle 작품은 아직 여기서 실행하지 않아요. 실행 영상이나 이미지로 확인해요.", submit: "코드 저장소 주소를 넣고, 실행 화면을 녹화한 영상이나 이미지를 함께 올려요.", linkLabel: "코드 열기 (새 창)" },
  PYGAME: { mode: "deploy", shown: "pygame 작품은 웹으로 빌드해 배포한 주소를 새 창으로 열어요. 배포 주소가 없으면 실행 영상으로 확인해요.", submit: "선생님과 웹으로 빌드해 배포한 주소를 넣어요. 웹 빌드가 어려우면 실행 화면 영상을 올려요.", linkLabel: "배포된 게임 열기 (새 창)" },
  STREAMLIT: { mode: "deploy", shown: "Streamlit 앱은 배포한 주소를 새 창으로 열어 확인해요.", submit: "배포한 앱 주소를 붙여 넣어요. API 키 같은 비밀값은 코드와 설명에 적지 않아요.", linkLabel: "배포된 앱 열기 (새 창)" },
  TKINTER: { mode: "video", shown: "tkinter 프로그램은 브라우저에서 실행할 수 없어 실행 영상으로 확인해요.", submit: "실행 화면을 녹화한 영상을 올려요. 코드 저장소 주소도 함께 넣으면 좋아요.", linkLabel: "코드 열기 (새 창)" },
  PYQT: { mode: "video", shown: "PyQt 프로그램은 브라우저에서 실행할 수 없어 실행 영상으로 확인해요.", submit: "실행 화면을 녹화한 영상을 올려요. 코드 저장소 주소도 함께 넣으면 좋아요.", linkLabel: "코드 열기 (새 창)" },
  OTHER: { mode: "link", shown: "작품 링크를 새 창으로 열거나 실행 영상으로 확인해요.", submit: "작품 주소를 붙여 넣거나 실행 영상·이미지를 올려요.", linkLabel: "작품 링크 열기 (새 창)" },
};

/** 작품을 확인할 근거가 빠졌을 때의 안내. 근거가 있으면 null. */
export function missingRunEvidence(work: Pick<PortfolioWork, "tool" | "sourceUrl" | "mediaType">, hasSafeLink: boolean): string | null {
  const guide = portfolioRunGuides[work.tool];
  if (work.mediaType !== "NONE") return null;
  if (guide.mode === "video") return hasSafeLink ? "실행 영상이 아직 없어요. 코드는 링크로 볼 수 있지만 실행 화면은 영상으로 올려 주세요." : "실행 영상이 아직 없어요. 실행 화면을 녹화해 올려 주세요.";
  return hasSafeLink ? null : "열 수 있는 작품 링크나 실행 영상이 없어요. 작품을 수정해 주소나 영상을 추가해 주세요.";
}

export type PortfolioMediaFilter = "VIDEO" | "IMAGE" | "LINK";
export const mediaFilterLabels: Record<PortfolioMediaFilter, string> = { VIDEO: "영상", IMAGE: "이미지", LINK: "링크만" };
export const portfolioMediaKind = (work: Pick<PortfolioWork, "mediaType">): PortfolioMediaFilter => work.mediaType === "NONE" ? "LINK" : work.mediaType;
export type PortfolioFilter = { status: PortfolioStatus | null; media: PortfolioMediaFilter | null };

export function filterPortfolioWorks<T extends Pick<PortfolioWork, "status" | "mediaType">>(works: T[], filter: PortfolioFilter) {
  return works.filter(work => (!filter.status || work.status === filter.status) && (!filter.media || portfolioMediaKind(work) === filter.media));
}

/** 상태 건수는 첨부 필터를, 첨부 건수는 상태 필터를 반영해 지금 고를 수 있는 결과 수를 보여 준다. */
export function portfolioFilterCounts<T extends Pick<PortfolioWork, "status" | "mediaType">>(works: T[], filter: PortfolioFilter) {
  const byStatus = new Map<PortfolioStatus, number>(); const byMedia = new Map<PortfolioMediaFilter, number>();
  for (const work of filterPortfolioWorks(works, { ...filter, status: null })) byStatus.set(work.status, (byStatus.get(work.status) ?? 0) + 1);
  for (const work of filterPortfolioWorks(works, { ...filter, media: null })) byMedia.set(portfolioMediaKind(work), (byMedia.get(portfolioMediaKind(work)) ?? 0) + 1);
  return { statusTotal: filterPortfolioWorks(works, { ...filter, status: null }).length, mediaTotal: filterPortfolioWorks(works, { ...filter, media: null }).length, byStatus, byMedia };
}
