const book = JSON.parse(document.getElementById("book").textContent);
const main = document.getElementById("main");
document.title = book.title;
document.getElementById("title").textContent = book.title;
const storage = "campus-offline:" + book.id + ":" + book.title;
let state;
try {
  state = JSON.parse(localStorage.getItem(storage)) || {};
} catch {
  state = {};
}
state.answers ||= {};
state.code ||= {};
state.works ||= {};
state.done ||= {};
state.visits ||= {};
state.scores ||= {};
const isGraded = unit => !unit.settings || unit.settings.graded && ["code","quiz"].includes(unit.settings.lessonType);
function remember() {
  try {
    localStorage.setItem(storage, JSON.stringify(state));
  } catch {
    document.getElementById("announcement").textContent = "브라우저에 기록을 저장할 수 없습니다.";
  }
}
if (book.font) {
  const font = new FontFace("offline-book", "url(" + book.font + ")");
  font
    .load()
    .then((f) => {
      document.fonts.add(f);
      document.body.style.fontFamily = '"offline-book",system-ui,sans-serif';
    })
    .catch(() => {});
}
const pages = book.chapters.flatMap((ch) => ch.units.map((unit) => ({ ch, unit })));
const methods = {
  terminal: "터미널",
  turtle: "터틀",
  pyqt: "PyQt",
  ai: "인공지능",
  streamlit: "Streamlit",
  etc: "기타",
};
function element(tag, text, parent = main) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  parent.append(el);
  return el;
}
function button(label, action, parent = main) {
  const b = element("button", label, parent);
  b.type = "button";
  b.onclick = action;
  return b;
}
function route(type, id) {
  const next = "#" + type + (id ? "/" + encodeURIComponent(id) : "");
  if (location.hash === next) render();
  else location.hash = next;
}
function box(parent = main) {
  const el = element("section", undefined, parent);
  el.className = "box";
  return el;
}
function input(label, value, update, parent, multi = false) {
  const wrap = element("label", label, parent);
  const field = element(multi ? "textarea" : "input", undefined, wrap);
  field.value = value || "";
  field.oninput = () => {
    update(field.value);
    remember();
  };
  return field;
}
function formatted(value, parent) {
  const nodes = book.inline?.[value];
  if (!Array.isArray(nodes)) { parent.append(document.createTextNode(value ?? "")); return; }
  const append = (list, target) => list.forEach(node => {
    if (node.type === "text") { target.append(document.createTextNode(node.text)); return; }
    if (node.type === "code") { element("code", node.text, target); return; }
    const tags = { bold:"strong",italic:"em",strike:"s",u:"u",sup:"sup",sub:"sub",key:"kbd",badge:"small",link:"a",highlight:"mark" };
    const type = node.type === "decoration" ? node.tag : node.type;
    const el = element(Object.hasOwn(tags, type) ? tags[type] : "span", undefined, target);
    if (type === "size") el.style.fontSize = node.size + "px";
    if (type === "color") el.style.color = {red:"#b42318",orange:"#a54413",green:"#167047",blue:"#2459ad",purple:"#7646a8"}[node.color];
    if (type === "link" && /^https?:\/\//i.test(node.value)) { el.href = node.value; el.target = "_blank"; el.rel = "noopener noreferrer"; }
    if (type === "font") el.style.fontFamily = {sans:"inherit",serif:"serif",mono:"monospace"}[node.value];
    if (type === "ink" || type === "highlight") el.style[type === "ink" ? "color" : "backgroundColor"] = node.value;
    append(node.children || [],el);
  });
  append(nodes,parent);
}
function text(value, parent) {
  const p = element("p", undefined, parent);
  formatted(value,p); return p;
}
function runner(code, parent) {
  button(
    "코드 실행",
    () => {
      parent.querySelector("iframe")?.remove();
      const f = element("iframe", undefined, parent);
      f.title = "오프라인 프로젝트 실행창";
      f.setAttribute("sandbox", "allow-scripts");
      f.onload = () => f.contentWindow.postMessage({ code: code() }, "*");
      f.srcdoc = book.frame;
    },
    parent,
  );
}
function image(id, alt, parent) {
  const src = book.assets[id];
  if (!src) return;
  if (src.startsWith("data:video/")) {
    const v = element("video", undefined, parent);
    v.controls = true;
    v.src = src;
  } else if (src.startsWith("data:image/")) {
    const i = element("img", undefined, parent);
    i.src = src;
    i.alt = alt || "";
  } else {
    const a = element("a", alt || "첨부 내려받기", parent);
    a.href = src;
    a.download = alt || "첨부";
  }
}
function content(block, unit, parent) {
  const key = unit.id + "/" + block.id;
  switch (block.type) {
    case "heading":
      formatted(block.text, element(block.level === 2 ? "h2" : "h3", undefined, parent));
      break;
    case "paragraph":
      text(block.text, parent);
      break;
    case "list": {
      const l = element(block.style === "ordered" ? "ol" : "ul", undefined, parent);
      block.items.forEach((v) => text(v, element("li", undefined, l)));
      break;
    }
    case "divider":
      element("hr", undefined, parent);
      break;
    case "table": {
      const t = element("table", undefined, parent);
      block.rows.forEach((r, i) => {
        const tr = element("tr", undefined, t);
        r.forEach((c) => text(c, element(block.header && !i ? "th" : "td", undefined, tr)));
      });
      break;
    }
    case "media":
      image(block.uploadId, block.alt, parent);
      break;
    case "output":
      element("pre", block.text, parent);
      break;
    case "practice":
    case "callout": {
      const b = box(parent);
      if (block.speakerSide) b.className = "dialogue " + block.speakerSide;
      element("strong", block.title || "참고", b);
      text(block.body, b);
      if (block.projectKey) button("프로젝트 열기", () => route("project", block.projectKey), b);
      break;
    }
    case "code": {
      const b = box(parent);
      if (block.purpose === "example") {
        const sample = element("pre", block.code, b);
        if (block.presentation === "idle") sample.className = "idle";
        if (block.language === "python") runner(() => block.code, b);
      } else {
        const editor = input(
          block.tabTitle || "코드 실습",
          state.code[key] ?? block.code,
          (v) => (state.code[key] = v),
          b,
          true,
        );
        if (block.language === "python") {
          runner(() => editor.value, b);
          gradeButton(unit, block, editor, b);
        }
      }
      break;
    }
    case "question": {
      const b = box(parent);
      text(block.prompt, b);
      if (block.promptImage) image(block.promptImage.uploadId, block.promptImage.alt, b);
      let answer = state.answers[key] ?? block.padStarter ?? "";
      if (block.kind === "choice") {
        block.choices.forEach((choice, i) => {
          const l = element("label", undefined, b);
          l.className = "choice";
          const o = element("input", undefined, l);
          o.type = "radio";
          o.name = key;
          o.checked = answer === choice;
          o.onchange = () => {
            answer = choice;
            state.answers[key] = choice;
            remember();
          };
          l.append(document.createTextNode(choice));
          if (block.choiceImages?.[i]) image(block.choiceImages[i].uploadId, "보기 " + (i + 1), l);
        });
      } else input("답안", answer, (v) => (state.answers[key] = answer = v), b, true);
      if (block.padStarter) button("처음 글로 되돌리기",()=>{state.answers[key]=block.padStarter;remember();render();},b);
      const result = element("output", "", b);
      button(
        "답안 확인",
        () => {
          if (block.padStarter !== undefined && !state.visits[key] && answer===block.padStarter){result.textContent="처음 글을 바꾸어 제출해 주세요.";return;}
          if (!answer.trim()) {
            result.textContent = "답안을 입력해 주세요.";
            return;
          }
          const rule = unit.answers.find((a) => a.blockId === block.id);
          const norm = (s) => {
            let n = s.trim().normalize("NFC");
            if(rule?.compactText)n=n.replace(/\s+/g,"").replace(/[‘’]/g,"'").replace(/[“”]/g,'"');
            return block.kind === "choice" || rule?.caseSensitive ? n : n.toLowerCase();
          };
          const correct = !!rule?.acceptedAnswers.some(a => norm(a) === norm(answer));
          if(rule) state.scores[key] = correct ? 100 : 0;
          result.textContent = rule
            ? correct
              ? "정답입니다."
              : "다시 풀어 보세요."
            : "이 파일에 답안을 기록했습니다.";
          if(block.padStarter !== undefined) result.textContent="제출 완료";
          state.visits[key] = true;
          remember();
          document.querySelector("[data-guide]")?.removeAttribute("hidden");
        },
        b,
      );
      break;
    }
  }
}
function home() {
  element("h1", book.title);
  element("p", book.chapters.length + "개 챕터 · " + pages.length + "페이지");
  if (state.last && pages.some((p) => p.unit.id === state.last))
    button("이어서 학습", () => route("page", state.last));
  const scores = pages.filter(({unit}) => isGraded(unit)).flatMap(({unit}) => {
    const attempts = unit.blocks.map(block => state.scores[unit.id+"/"+block.id]).filter(score => typeof score === "number");
    return attempts.length ? [Math.round(attempts.reduce((sum, score) => sum + score, 0) / attempts.length)] : [];
  });
  if(scores.length) element("p","평균 "+Math.round(scores.reduce((sum,score)=>sum+score,0)/scores.length)+"점 · 성적 반영 "+scores.length+"페이지");
  book.chapters.forEach((ch, i) => {
    const d = element("details");
    d.className = "chapter";
    element("summary", i + 1 + ". " + ch.title, d);
    ch.units.forEach((u, j) =>
      button((state.done[u.id] ? "✓ " : "") + (j + 1) + ". " + u.title, () => route("page", u.id), d),
    );
    if (ch.href && /^https?:\/\//.test(ch.href)) {
      const a = element("a", "외부 자료 열기", d);
      a.href = ch.href;
      a.rel = "noreferrer";
    }
  });
}
function paper(id) {
  const n = pages.findIndex((p) => p.unit.id === id);
  if (n < 0) return home();
  const { unit, ch } = pages[n];
  state.last = id;
  remember();
  element("small", ch.title);
  element("h1", unit.title);
  if (unit.settings?.subtitle) element("p",unit.settings.subtitle);
  const hasActivity = unit.blocks.some(b => b.type === "question" || b.type === "practice" || (b.type === "code" && b.purpose !== "example"));
  for (let i = 0; i < unit.blocks.length; i++) {
    const b = unit.blocks[i];
    const end = b.foldEnd ? unit.blocks.findIndex((x, j) => j > i && x.id === b.foldEnd) : -1;
    if (end > i) {
      const d = element("details");
      formatted(b.text, element("summary", undefined, d));
      unit.blocks.slice(i + 1, end + 1).forEach((x) => content(x, unit, d));
      i = end;
    } else content(b, unit, main);
  }
  for (const resource of unit.resources) {
    const src = book.assets[resource.id];
    if (!src && !/^https?:\/\//i.test(resource.href ?? "")) continue;
    const a = element("a", resource.title);
    a.href = src || resource.href;
    if (src) a.download = resource.fileName || resource.title;
    a.rel = "noreferrer";
  }
  if (unit.explanation || unit.sample) {
    const d = element("details");
    d.dataset.guide = "";
    d.hidden = unit.afterAttempt && !unit.blocks.some((b) => state.visits[unit.id + "/" + b.id]);
    element("summary", "해설 보기", d);
    if (unit.explanation) text(unit.explanation, d);
    if (unit.sample) element("pre", unit.sample, d);
  }
  const bar = element("nav");
  if (n) button("이전", () => route("page", pages[n - 1].unit.id), bar);
  button(
    state.done[id] ? "완료 취소" : hasActivity ? "활동 완료" : "읽기 완료",
    () => {
      state.done[id] = !state.done[id];
      remember();
      render();
    },
    bar,
  );
  if (pages[n + 1]) button("다음", () => route("page", pages[n + 1].unit.id), bar);
}
function projects() {
  element("h1", "프로젝트");
  const list = element("div");
  list.className = "cards";
  book.templates.forEach((t) => button(t.definition.title, () => route("project", t.key), list));
}
function project(id) {
  const t = book.templates.find((t) => t.key === id);
  if (!t) return projects();
  element("h1", t.definition.title);
  text(t.definition.summary, main);
  Object.entries(t.definition.cats).forEach(([method, v]) => {
    const d = element("details");
    element("summary", methods[method] || method, d);
    text(v.desc, d);
    if (v.demo) {
      element("pre", v.demo, d);
      if (!["ai", "streamlit"].includes(method)) runner(() => v.demo, d);
    }
    for (const ref of [...(v.required ?? []), ...(v.optional ?? [])]) {
      const page = pages.find((p) => p.ch.id === ref || p.unit.id === ref);
      if (page) button(page.unit.title, () => route("page", page.unit.id), d);
    }
    button(
      "새 작품 시작",
      () => {
        const id = crypto.randomUUID();
        state.works[id] = { title: t.definition.title, desc: "", code: v.starter || "", method };
        remember();
        route("work", id);
      },
      d,
    );
  });
}
function mine() {
  element("h1", "내 작업");
  const items = Object.entries(state.works);
  if (!items.length) text("아직 시작한 작품이 없습니다.", main);
  items.forEach(([k, w]) => button(w.title, () => route("work", k)));
}
function work(id) {
  const w = state.works[id];
  if (!w) return mine();
  element("h1", "작품 기획·제작");
  input("작품 이름", w.title, (v) => (w.title = v), main);
  input("기획서", w.desc, (v) => (w.desc = v), main, true);
  const code = input("Python 코드", w.code, (v) => (w.code = v), main, true);
  if (!["ai", "streamlit"].includes(w.method)) runner(() => code.value, main);
  button("코드 파일 다운로드", () => {
    const url = URL.createObjectURL(new Blob([code.value], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = (w.title || "project") + ".py";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  button("작품 삭제", () => {
    if (confirm("이 파일에서 작품을 삭제할까요?")) {
      delete state.works[id];
      remember();
      route("mine");
    }
  });
}
function render() {
  main.replaceChildren();
  const [type, raw] = location.hash.slice(1).split("/");
  let id = "";
  try {
    id = decodeURIComponent(raw || "");
  } catch {
    /* Invalid bookmark opens the book home. */
  }
  const views = { page: paper, projects, project, mine, work };
  (Object.hasOwn(views, type) ? views[type] : home)(id);
  scrollTo(0, 0);
}
document.getElementById("home").onclick = () => route("home");
document.getElementById("projects").onclick = () => route("projects");
document.getElementById("mine").onclick = () => route("mine");
window.addEventListener("hashchange", render);
render();
