const output = document.querySelector("pre");
const input = document.querySelector("form");
const status = document.querySelector("output");
function write(value) {
  if (output.textContent.length < 60000) output.append(document.createTextNode(value.slice(0, 60000)));
}
function ask(prompt) {
  write(prompt);
  input.hidden = false;
  input.answer.focus();
  return new Promise((resolve) => {
    const submit = (event) => {
      event.preventDefault();
      const value = input.answer.value;
      write(value + "\n");
      input.answer.value = "";
      input.hidden = true;
      resolve(value);
    };
    input.querySelector("button").onclick = submit;
    input.answer.onkeydown = (event) => {
      if (event.key === "Enter") submit(event);
    };
  });
}
window.addEventListener(
  "message",
  async (event) => {
    if (event.source !== parent || typeof event.data?.code !== "string") return;
    patchTurtleSource();
    const code = event.data.code;
    QT.reset(document.querySelector("#qt"), (err) => write(fmtErr(err).msg));
    status.textContent = "실행 중";
    const run = runPy(code, {
      stdin: Array.isArray(event.data.stdin) ? event.data.stdin : null,
      onOut: write,
      onInput: ask,
      turtle: usesTurtle(code) ? { id: "turtle", w: Math.min(innerWidth - 24, 650), h: 330 } : null,
      limitMs: 10000,
    });
    const result = await run.promise;
    if (event.data.check === true) parent.postMessage({type:"classroom-check", ok:result.ok || isExit(result.err), output:result.out}, "*");
    if (!result.ok && !isExit(result.err)) {
      const error = fmtErr(result.err);
      write("\n" + error.msg + "\n" + error.hint);
      status.textContent = "실행 오류";
    } else status.textContent = "실행 완료";
  },
  { once: true },
);
