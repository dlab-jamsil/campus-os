import skulpt from "skulpt/dist/skulpt.min.js?raw";
import stdlib from "skulpt/dist/skulpt-stdlib.js?raw";
import qt from "./qt-bridge.js?raw";
import compat from "./python-compat.js?raw";
import launch from "./launch.js?raw";
import styles from "./frame.css?raw";

const python = import.meta.glob<string>("./PyQt6/*.py", {
  eager: true,
  query: "?raw",
  import: "default",
});
const qtFiles = Object.fromEntries(
  Object.entries(python).map(([path, text]) => ["src/lib/" + path.slice(2), text]),
);
const scripts = [skulpt, stdlib, qt, "const QT_FILES = " + JSON.stringify(qtFiles), compat, launch];
export const frame = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; form-action 'none'; base-uri 'none'"><style>${styles}</style><body><output aria-live="polite">준비 중</output><div id="qt"></div><div id="turtle"></div><pre></pre><form hidden><label>프로그램 입력 <input name="answer" autocomplete="off"></label><button type="button">입력</button></form>${scripts.map((script) => "<script>" + script.replace(/<\/script/gi, "<\\/script") + "</script>").join("")}</body></html>`;
