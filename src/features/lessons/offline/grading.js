// This script runs inside the exported file. Every Python check gets its own sandbox.
function checkPython(code, stdin) {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.setAttribute("sandbox", "allow-scripts");
    const finish = (data) => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      frame.remove();
      resolve(data);
    };
    const receive = (event) => {
      if (event.source === frame.contentWindow && event.data?.type === "classroom-check")
        finish(event.data);
    };
    const timer = setTimeout(() => finish({ ok: false, output: "" }), 15000);
    window.addEventListener("message", receive);
    frame.onload = () => frame.contentWindow.postMessage({ code, stdin, check: true }, "*");
    frame.srcdoc = book.frame;
    document.body.append(frame);
  });
}
// Keep literal contents when comparing Python; only unquoted # starts a comment.
function pythonCodeLines(source) {
  let delimiter = "";
  const word = /[\p{L}\p{N}\p{M}_]/u;
  const result = [];
  for (const line of source.split(/\r\n?|\n/)) {
    let code = "", spaced = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (delimiter) {
        if (line.startsWith(delimiter, i)) {
          code += delimiter;
          i += delimiter.length - 1;
          delimiter = "";
        } else {
          code += c;
          if (c === "\\" && i + 1 < line.length) code += line[++i];
        }
        continue;
      }
      if (c === "#") break;
      if (/\s/u.test(c)) { spaced = true; continue; }
      if (spaced && code && word.test(code.at(-1)) && word.test(c)) code += " ";
      spaced = false;
      if (c === "'" || c === '"') {
        delimiter = line.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
        code += delimiter;
        i += delimiter.length - 1;
      } else code += c;
    }
    if (code) result.push(code);
  }
  return result;
}
function matchesOutput(actual, expected, mode) {
  if (mode === "CODE_LINES") {
    const lines = pythonCodeLines(actual);
    let index = 0;
    return pythonCodeLines(expected)
      .every((line) => {
        const next = lines.indexOf(line, index);
        index = next + 1;
        return next >= 0;
      });
  }
  if (mode === "OUTPUT_CONTAINS") {
    const loose = (value) => value.toLowerCase().replace(/[\s.。]/g, "");
    const out = loose(actual);
    let index = 0;
    return expected
      .split(/\r?\n/)
      .map(loose)
      .filter(Boolean)
      .every((line) => {
        const next = out.indexOf(line, index);
        index = next + line.length;
        return next >= 0;
      });
  }
  const normalize = (value) => value.replace(/\r\n/g, "\n").trimEnd();
  return normalize(actual) === normalize(expected);
}
function gradeButton(unit, block, editor, parent) {
  const rule = unit.tests.find((rule) => rule.blockId === block.id);
  if (!rule?.tests.length) return;
  const key = unit.id + "/" + block.id;
  const result = element("output", "", parent);
  result.setAttribute("aria-live", "polite");
  const check = button(
    "풀이 확인",
    async () => {
      if (rule.comparison === "CODE_LINES") {
        const preceding = unit.tests.slice(0, unit.tests.indexOf(rule));
        if (preceding.some((r) => !state.passed?.[unit.id + "/" + r.blockId])) {
          result.textContent = "앞 단계를 먼저 완료해 주세요.";
          return;
        }
      }
      check.disabled = true;
      const code = editor.value;
      let passed = 0;
      try {
        for (const [index, test] of rule.tests.entries()) {
          result.textContent = index + 1 + "/" + rule.tests.length + " 확인 중";
          const run =
            rule.comparison === "CODE_LINES"
              ? { ok: true, output: code }
              : await checkPython(code, test.input ? test.input.replace(/\r/g, "").split("\n") : []);
          if (run.ok && matchesOutput(run.output, test.expectedOutput, rule.comparison)) passed++;
        }
        const success = passed === rule.tests.length;
        const percent = Math.round(100 * passed / rule.tests.length);
        state.passed ||= {};
        if (success) state.passed[key] = true;
        state.scores[key] = percent;
        state.visits[key] = true;
        remember();
        result.textContent =
          passed +
          "/" +
          rule.tests.length +
          " 통과 · " + (isGraded(unit) ? percent + "점" : "성적 제외") + " · " +
          (success ? "정답입니다." : "다시 풀어 보세요.");
      } finally {
        check.disabled = false;
      }
    },
    parent,
  );
}
