const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const esc = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
  );
const toast = (message) => {
  $("output").textContent = message;
};
const P = { plan: null, sketch: null };
function queuePlanSave(patch) {
  Object.assign(P.plan, patch);
  parent.postMessage(
    {
      kind: "sketch",
      board: boardOf(P.plan),
      drawing: $("#sketch").toDataURL("image/png"),
      sketch: flattened(),
    },
    "*",
  );
}
const saveSketchSoon = () => queuePlanSave({});
function renderNumbers() {
  const container = $("#numbers");
  container.replaceChildren();
  P.plan.features.forEach((feature, index) => {
    const handle = document.createElement("button");
    handle.type = "button";
    handle.dataset.fdrag = feature.id;
    handle.textContent = String(index + 1);
    handle.title = feature.text;
    handle.setAttribute("aria-label", index + 1 + "번 기능 표시 " + feature.text);
    handle.onkeydown = (event) => {
      if (!["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      const board = boardOf(P.plan);
      board.marks.push({ id: crypto.randomUUID(), fid: feature.id, x: 0.5, y: 0.5 });
      saveBoard(board);
      renderLayer();
    };
    container.appendChild(handle);
  });
}
window.addEventListener("message", (event) => {
  if (event.source !== parent || !Array.isArray(event.data?.features)) return;
  if (P.plan) {
    P.plan.features = event.data.features;
    renderNumbers();
    renderLayer();
    return;
  }
  P.plan = { features: event.data.features, board: event.data.board };
  P.sketch = event.data.drawing;
  $("#tools").innerHTML = paintRibbonHtml();
  renderNumbers();
  renderLayer();
  setupSketch();
});
