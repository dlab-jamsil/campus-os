import type { Page } from "@playwright/test";
export async function installCourseLinksMock(page: Page, options: { conflict?: boolean; failLoad?: boolean; studentOrder?: boolean; contradiction?: boolean } = {}) {
  const first = { collectionId: 601, title: "파이썬 기초 학습 순서", published: true, sequence: 1, studentDefault: true, classOpened: false, openedClassIds: [], openedClasses: [], chapterCount: 1 };
  // contradiction: 2번 연결이 게시 전인데 과정 수강생 공개가 켜진 상태입니다.
  let links = options.contradiction ? [first, { ...first, collectionId: 603, title: "게시 전 프로젝트", published: false, sequence: 2, studentDefault: true }] : [first];
  const published = new Set([601, 602]);
  const publications: { collectionId: number; body: any }[] = [];
  let version = 3;
  let conflict = options.conflict;
  let failLoad = options.failLoad;
  const writes: { path: string; body: any }[] = [];
  await page.route(/\/api\/v1\/academic\/(courses\/\d+\/lesson-collections|classes\/\d+\/lesson-collections\/\d+\/opening)$/, async route => {
    const request = route.request(); const path = new URL(request.url()).pathname;
    if (request.method() === "PUT") {
      const body = request.postDataJSON(); writes.push({ path, body });
      if (conflict) { conflict = false; version++; links = links.map(link => ({ ...link, studentDefault: false })); return route.fulfill({ status: 409, json: { code: "COURSE_VERSION_CONFLICT", message: "version conflict" } }); }
      if (body.version !== version) return route.fulfill({ status: 409, json: { code: "COURSE_VERSION_CONFLICT" } });
      version++;
      if (path.endsWith("/opening")) { const ids = path.match(/classes\/(\d+)\/lesson-collections\/(\d+)/)!; links = links.map(link => link.collectionId === Number(ids[2]) ? { ...link, openedClassIds: body.opened ? [Number(ids[1])] : [], openedClasses: body.opened ? [{ classId: Number(ids[1]), className: "토요 파이썬" }] : [], classOpened: body.opened } : link); }
      else links = body.links.map((item, index) => ({ ...(links.find(link => link.collectionId === item.collectionId) ?? { ...first, collectionId: item.collectionId, title: item.collectionId === 602 ? "반복문 연습" : "게시 전 프로젝트", published: item.collectionId !== 603, openedClassIds: [], openedClasses: [] }), ...item, sequence: index + 1 }));
    } else if (failLoad) { return route.fulfill({ status: 500, json: {} }); }
    return route.fulfill({ json: { courseId: 71, classId: null, version, links } });
  });
  await page.route(/\/api\/v1\/academic\/lesson-link-overview$/, route => route.fulfill({ json: { items: [{ courseId: 71, courseName: "Python C1", track: null, linkCount: links.length, contradictionCount: links.filter(link => link.studentDefault && !link.published).length }] } }));
  await page.route(/\/api\/v1\/lesson-collections\?/, async route => {
    const data = { page: 0, size: 100, totalPages: 1 };
    const original = { published: true, id: 601, courseId: 71, title: "파이썬 기초 학습 순서", summary: "기초 수업", displayOrder: 0, version: 2, items: [{ id: 701, sequence: 1, lessonId: 201, title: "객체지향: class와 object", audience: "STUDENT" }] };
    await route.fulfill({ json: { ...data, content: options.studentOrder ? [{ ...original, id: 602, title: "반복문 연습" }, original] : [original, { ...original, id: 602, title: "반복문 연습", items: [] }, { ...original, id: 603, title: "게시 전 프로젝트", published: published.has(603), items: [] }], totalElements: options.studentOrder ? 2 : 3 } });
  });
  await page.route(/\/api\/v1\/lesson-collections\/(\d+)\/publication$/, async route => {
    const collectionId = Number(new URL(route.request().url()).pathname.split("/").at(-2)); const body = route.request().postDataJSON();
    publications.push({ collectionId, body });
    if (body.published) published.add(collectionId); else published.delete(collectionId);
    links = links.map(link => link.collectionId === collectionId ? { ...link, published: body.published } : link);
    return route.fulfill({ json: { published: body.published, id: collectionId, courseId: 71, title: "게시 전 프로젝트", summary: "", displayOrder: 0, version: body.version + 1, items: [] } });
  });
  return { writes, publications, links: () => links, allowLoad: () => { failLoad = false; } };
}
