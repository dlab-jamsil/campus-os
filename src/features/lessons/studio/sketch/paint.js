const armed = new Map();
function confirmTwice(btn, key) {
  if (armed.get(key)) { armed.delete(key); return true; }
  armed.set(key, true); btn.classList.add('armed');
  const old = btn.getAttribute('title'); btn.setAttribute('title', '한 번 더 누르면 실행됩니다');
  if (btn.dataset.armLabel) { btn.dataset.orig = btn.innerHTML; btn.textContent = btn.dataset.armLabel; }
  setTimeout(() => { armed.delete(key); btn.classList.remove('armed'); if (old) btn.setAttribute('title', old); if (btn.dataset.orig) btn.innerHTML = btn.dataset.orig; }, 3000);
  return false;
}

const fid = () => 'f' + Math.random().toString(36).slice(2, 8);
function featsWithIds(plan) {
  let changed = false;
  const f = (plan.features || []).map(x => { if (x.id) return x; changed = true; return Object.assign({}, x, { id: fid() }); });
  if (changed) plan.features = f;
  return f;
}
function boardOf(plan) { const b = (plan && plan.board) || {}; return { texts: Array.isArray(b.texts) ? b.texts : [], marks: Array.isArray(b.marks) ? b.marks : [] }; }
function layerHtml(plan, readonly) {
  const b = boardOf(plan); const feats = plan.features || [];
  const num = id => feats.findIndex(f => f.id === id) + 1;
  return b.texts.map(t => `<div class="sk-text ${readonly ? 'ro' : ''}" data-tid="${esc(t.id)}" style="left:${+t.x * 100}%;top:${+t.y * 100}%;--fs:${+t.size || 28};color:${/^#[0-9a-f]{3,8}$/i.test(t.color || '') ? t.color : '#1e1e24'}">${readonly ? '' : '<span class="sk-grip" title="끌어서 옮기기">⠿</span>'}<span class="sk-tx" ${readonly ? '' : 'contenteditable="true"'} spellcheck="false">${esc(t.text || '')}</span></div>`).join('')
    + b.marks.filter(m => num(m.fid) > 0).map(m => `<button class="sk-mark" data-mid="${esc(m.id)}" style="left:${+m.x * 100}%;top:${+m.y * 100}%" title="${esc((feats[num(m.fid) - 1] || {}).text || '')}">${num(m.fid)}</button>`).join('');
}
const PAINT_COLORS = ['#000000', '#7f7f7f', '#880015', '#ed1c24', '#ff7f27', '#fff200', '#22b14c', '#00a2e8', '#3f48cc', '#a349a4', '#ffffff', '#c3c3c3', '#b97a57', '#ffaec9', '#ffc90e', '#efe4b0', '#b5e61d', '#99d9ea', '#7092be', '#c8bfe7'];
const PAINT_SHAPES = [['line', '╱', '선'], ['arrow', '➜', '화살표 선'], ['ellipse', '◯', '타원'], ['rect', '▭', '사각형'], ['rrect', '▢', '둥근 사각형'], ['tri', '△', '삼각형'], ['rtri', '◺', '직각 삼각형'], ['diamond', '◇', '마름모'], ['pent', '⬠', '오각형'], ['hex', '⬡', '육각형'], ['arR', '⇨', '오른쪽 화살표'], ['arL', '⇦', '왼쪽 화살표'], ['arU', '⇧', '위쪽 화살표'], ['arD', '⇩', '아래쪽 화살표'], ['star4', '✦', '4각 별'], ['star5', '★', '5각 별'], ['star6', '✶', '6각 별'], ['bubR', '💬', '둥근 말풍선'], ['bubS', '🗨', '사각 말풍선'], ['bubC', '💭', '구름 말풍선'], ['heart', '♡', '하트']];
function paintRibbonHtml() {
  const grp = (label, inner, cls = '') => `<div class="pr-grp ${cls}"><div class="pr-body">${inner}</div><div class="pr-label">${label}</div></div>`;
  const tb = (tool, ico, title) => `<button class="pr-btn" data-sk-tool="${tool}" title="${title}">${ico}</button>`;
  return `<div class="paint-ribbon" role="toolbar" aria-label="그림판 도구">
    ${grp('선택', `${tb('select', '⬚', '선택 (드래그로 고르고, 안을 끌어서 옮기기 · Delete로 지우기)')}<div class="pr-col"><button class="pr-mini" data-sk="sel-all" title="전체 선택">전체</button><button class="pr-mini" data-sk="sel-del" title="선택 영역 지우기">지우기</button></div>`)}
    ${grp('이미지', `<div class="pr-col"><button class="pr-mini" data-sk="flip-h" title="좌우 뒤집기">↔ 좌우</button><button class="pr-mini" data-sk="flip-v" title="상하 뒤집기">↕ 상하</button><button class="pr-mini" data-sk="rot" title="선택 영역 90° 회전">⟳ 회전</button></div>`)}
    ${grp('도구', `<div class="pr-grid3">${tb('pencil', '✏️', '연필')}${tb('fill', '🪣', '채우기')}${tb('text', '<b>A</b>', '글상자')}${tb('eraser', '🧽', '지우개')}${tb('picker', '💧', '색 고르기(스포이트)')}${tb('zoom', '🔍', '확대/축소')}</div>`)}
    ${grp('브러시', `${tb('pen', '🖌️', '브러시')}${tb('marker', '🖍️', '형광펜')}${tb('spray', '💨', '스프레이')}<select class="pr-size" data-sk-size title="굵기">${[1, 3, 6, 10, 16, 24].map(n => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${n}px</option>`).join('')}</select>`)}
    ${grp('도형', `<div class="pr-shapes">${PAINT_SHAPES.map(([k, ico, t]) => `<button class="pr-shape" data-sk-tool="${k}" title="${t}">${ico}</button>`).join('')}</div><div class="pr-col"><label class="pr-chk">글자 <select data-sk-fs>${[16, 20, 28, 36, 48, 64].map(n => `<option value="${n}" ${n === 28 ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>`)}
    ${grp('색', `<div class="pr-cur"><button class="pr-c1" data-sk-slot="1" title="지금 색"><i style="background:#000000"></i><span>지금 색</span></button></div><div class="pr-pal">${PAINT_COLORS.map(c => `<button class="pr-sw" data-sk-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div><label class="pr-custom" title="색 편집"><input type="color" data-sk-custom value="#1e9bff"><span>🎨</span></label>`)}
    ${grp('편집', `<div class="pr-col"><button class="pr-mini" data-sk="undo">↶ 되돌리기</button><button class="pr-mini" data-sk="redo">↷ 다시</button><button class="pr-mini danger" data-sk="clear" data-arm-label="정말 지웁니까?">🗑 모두</button></div>`)}
  </div>`;
}
function shapePath(kind, x0, y0, x1, y1) {
  const p = new Path2D(); const x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0) || 1, h = Math.abs(y1 - y0) || 1, cx = x + w / 2, cy = y + h / 2;
  const poly = pts => { pts.forEach(([a, b], i) => i ? p.lineTo(a, b) : p.moveTo(a, b)); p.closePath(); };
  const reg = (n, rot = -Math.PI / 2) => poly(Array.from({ length: n }, (_, i) => [cx + w / 2 * Math.cos(rot + i * 2 * Math.PI / n), cy + h / 2 * Math.sin(rot + i * 2 * Math.PI / n)]));
  const star = (n, inner) => poly(Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? inner : 1, a = -Math.PI / 2 + i * Math.PI / n; return [cx + w / 2 * r * Math.cos(a), cy + h / 2 * r * Math.sin(a)]; }));
  switch (kind) {
    case 'ellipse': p.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); break;
    case 'rect': p.rect(x, y, w, h); break;
    case 'rrect': { const r = Math.min(w, h) * .2; p.roundRect ? p.roundRect(x, y, w, h, r) : p.rect(x, y, w, h); break; }
    case 'tri': poly([[cx, y], [x + w, y + h], [x, y + h]]); break;
    case 'rtri': poly([[x, y], [x + w, y + h], [x, y + h]]); break;
    case 'diamond': poly([[cx, y], [x + w, cy], [cx, y + h], [x, cy]]); break;
    case 'pent': reg(5); break;
    case 'hex': reg(6, 0); break;
    case 'arR': poly([[x, y + h * .3], [x + w * .6, y + h * .3], [x + w * .6, y], [x + w, cy], [x + w * .6, y + h], [x + w * .6, y + h * .7], [x, y + h * .7]]); break;
    case 'arL': poly([[x + w, y + h * .3], [x + w * .4, y + h * .3], [x + w * .4, y], [x, cy], [x + w * .4, y + h], [x + w * .4, y + h * .7], [x + w, y + h * .7]]); break;
    case 'arU': poly([[x + w * .3, y + h], [x + w * .3, y + h * .4], [x, y + h * .4], [cx, y], [x + w, y + h * .4], [x + w * .7, y + h * .4], [x + w * .7, y + h]]); break;
    case 'arD': poly([[x + w * .3, y], [x + w * .3, y + h * .6], [x, y + h * .6], [cx, y + h], [x + w, y + h * .6], [x + w * .7, y + h * .6], [x + w * .7, y]]); break;
    case 'star4': star(4, .38); break;
    case 'star5': star(5, .42); break;
    case 'star6': star(6, .55); break;
    case 'bubR': { p.ellipse(cx, y + h * .4, w / 2, h * .4, 0, Math.PI * .62, Math.PI * .38 + Math.PI * 2); p.lineTo(x + w * .2, y + h); p.closePath(); break; }
    case 'bubS': poly([[x, y], [x + w, y], [x + w, y + h * .75], [x + w * .45, y + h * .75], [x + w * .2, y + h], [x + w * .25, y + h * .75], [x, y + h * .75]]); break;
    case 'bubC': { const r = Math.min(w, h * .75); const bumps = [[.25, .32, .2], [.5, .22, .24], [.75, .32, .2], [.7, .55, .2], [.45, .6, .22], [.22, .55, .2]]; bumps.forEach(([a, b, s]) => { p.moveTo(x + w * a + r * s, y + h * b); p.arc(x + w * a, y + h * b, r * s, 0, Math.PI * 2); }); p.moveTo(x + w * .2 + r * .06, y + h * .85); p.arc(x + w * .2, y + h * .85, r * .06, 0, Math.PI * 2); p.moveTo(x + w * .1 + r * .035, y + h * .96); p.arc(x + w * .1, y + h * .96, r * .035, 0, Math.PI * 2); break; }
    case 'heart': p.moveTo(cx, y + h * .3); p.bezierCurveTo(cx, y, x, y, x, y + h * .32); p.bezierCurveTo(x, y + h * .62, cx, y + h * .78, cx, y + h); p.bezierCurveTo(cx, y + h * .78, x + w, y + h * .62, x + w, y + h * .32); p.bezierCurveTo(x + w, y, cx, y, cx, y + h * .3); p.closePath(); break;
  }
  return p;
}
function floodFill(ctx, W, H, sx, sy, hex) {
  sx = Math.floor(sx); sy = Math.floor(sy); if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  const n = parseInt(hex.slice(1), 16), R = (n >> 16) & 255, G = (n >> 8) & 255, B = n & 255;
  const i0 = (sy * W + sx) * 4, r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], a0 = d[i0 + 3];
  if (Math.abs(r0 - R) + Math.abs(g0 - G) + Math.abs(b0 - B) < 6 && a0 === 255) return;
  const tol = 60, same = i => Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) + Math.abs(d[i + 3] - a0) <= tol;
  const seen = new Uint8Array(W * H); const st = [[sx, sy]];
  while (st.length) {
    let [x, y] = st.pop(); let i = y * W + x;
    while (x >= 0 && !seen[i] && same(i * 4)) { x--; i--; } x++; i++;
    let up = false, dn = false;
    while (x < W && !seen[i] && same(i * 4)) {
      seen[i] = 1; const k = i * 4; d[k] = R; d[k + 1] = G; d[k + 2] = B; d[k + 3] = 255;
      if (y > 0) { const u = i - W; if (!seen[u] && same(u * 4)) { if (!up) { st.push([x, y - 1]); up = true; } } else up = false; }
      if (y < H - 1) { const v = i + W; if (!seen[v] && same(v * 4)) { if (!dn) { st.push([x, y + 1]); dn = true; } } else dn = false; }
      x++; i++;
    }
  }
  ctx.putImageData(img, 0, 0);
}
/* ---------------- sketch pad + board (글상자, 기능 번호) ---------------- */
let sketchPad = null;
function flashFeature(fidv) {
  const row = document.querySelector(`.feat[data-fid="${CSS.escape(fidv)}"]`); if (!row) return;
  row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash');
  setTimeout(() => row.classList.remove('flash'), 1800);
}
function skMenu(x, y, label, onDel) {
  $$('.sk-menu').forEach(m => m.remove());
  const m = document.createElement('div'); m.className = 'sk-menu'; m.style.left = x + 'px'; m.style.top = y + 'px';
  m.innerHTML = `<div class="sk-menu-t">${esc(label)}</div><button type="button">🗑 삭제</button>`;
  m.querySelector('button').onclick = () => { m.remove(); onDel(); };
  document.body.appendChild(m);
  const off = e => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); } };
  setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
}
function saveBoard(b) { if (!P.plan) return; queuePlanSave({ board: { texts: b.texts, marks: b.marks } }); }
function renderLayer() { const ly = $('#skLayer'); if (ly && P.plan) ly.innerHTML = layerHtml(P.plan, !$('#sketch')); }
function setupSketch() {
  const layer = $('#skLayer'), stage = $('#skStage');
  if (layer && !layer.dataset.ready) {
    layer.dataset.ready = '1';
    layer.addEventListener('click', e => { const mk = e.target.closest('.sk-mark'); if (mk && !mk.dataset.moved) { const m = boardOf(P.plan).marks.find(x => x.id === mk.dataset.mid); if (m) flashFeature(m.fid); } if (mk) delete mk.dataset.moved; });
  }
  const cv = $('#sketch'); if (!cv) { sketchPad = null; return; }
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const W = cv.width, H = cv.height;
  const prev = sketchPad || {};
  const pad = { c1: prev.c1 || '#000000', c2: prev.c2 || '#ffffff', size: prev.size || 3, tool: prev.tool || 'pen', fs: prev.fs || 28, fillShape: !!prev.fillShape, zoom: prev.zoom || 1, undo: [], redo: [], drawnLocally: false, sel: null };
  const blank = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); };
  blank();
  pad.load = src => { if (!src) return; const img = new Image(); img.onload = () => { blank(); ctx.drawImage(img, 0, 0, W, H); }; img.src = src; };
  if (P.sketch) pad.load(P.sketch);
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const frac = e => { const r = stage.getBoundingClientRect(); return [Math.min(.98, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(.98, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const grab = () => ctx.getImageData(0, 0, W, H);
  const snap = () => { try { pad.undo.push(grab()); if (pad.undo.length > 30) pad.undo.shift(); pad.redo = []; } catch {} };
  const changed = () => { pad.drawnLocally = true; saveSketchSoon(); };

  // ---- selection (dashed box is a DOM element, pixels live on the canvas)
  let selBox = stage.querySelector('.sk-selbox'); if (!selBox) { selBox = document.createElement('div'); selBox.className = 'sk-selbox'; selBox.hidden = true; stage.appendChild(selBox); }
  const showSel = () => { const s = pad.sel; if (!s || s.w < 2 || s.h < 2) { selBox.hidden = true; return; } selBox.hidden = false; selBox.style.left = s.x / W * 100 + '%'; selBox.style.top = s.y / H * 100 + '%'; selBox.style.width = s.w / W * 100 + '%'; selBox.style.height = s.h / H * 100 + '%'; };
  const dropSel = () => { commitPend(); pad.sel = null; showSel(); };
  // a freshly drawn shape stays movable until you click elsewhere or change tools
  const pendBox = q => { const m = q.size / 2 + 3 + (q.k === 'arrow' ? 14 + q.size * 2.5 : 0); const x = Math.min(q.a[0], q.b[0]) - m, y = Math.min(q.a[1], q.b[1]) - m; return { x, y, w: Math.abs(q.b[0] - q.a[0]) + m * 2, h: Math.abs(q.b[1] - q.a[1]) + m * 2 }; };
  const showPend = () => { const q = pad.pend; if (!q) { if (!pad.sel) selBox.hidden = true; selBox.classList.remove('pend'); return; } const s = pendBox(q); selBox.hidden = false; selBox.classList.add('pend'); selBox.style.left = s.x / W * 100 + '%'; selBox.style.top = s.y / H * 100 + '%'; selBox.style.width = s.w / W * 100 + '%'; selBox.style.height = s.h / H * 100 + '%'; };
  const drawPend = () => { const q = pad.pend; if (!q) return; ctx.putImageData(q.base, 0, 0); const keep = [pad.c1, pad.size]; pad.c1 = q.c1; pad.size = q.size; drawShape(q.k, q.a, q.b); [pad.c1, pad.size] = keep; };
  function commitPend() { if (!pad.pend) return; pad.pend = null; showPend(); }
  const inPend = p => { const q = pad.pend; if (!q) return false; const s = pendBox(q); return p[0] >= s.x && p[0] <= s.x + s.w && p[1] >= s.y && p[1] <= s.y + s.h; };
  const lift = () => { // cut the selected pixels into a floating piece
    const s = pad.sel; if (!s || s.piece) return;
    const pc = document.createElement('canvas'); pc.width = Math.round(s.w); pc.height = Math.round(s.h);
    pc.getContext('2d').drawImage(cv, s.x, s.y, s.w, s.h, 0, 0, pc.width, pc.height);
    snap(); ctx.fillStyle = '#fff'; ctx.fillRect(s.x, s.y, s.w, s.h);
    s.piece = pc; s.base = grab();
  };
  const drawFloat = () => { const s = pad.sel; if (!s || !s.piece) return; ctx.putImageData(s.base, 0, 0); ctx.drawImage(s.piece, s.x, s.y, s.w, s.h); };
  const xformSel = fn => { // flip / rotate the selection, or the whole picture
    if (!pad.sel) { snap(); const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').drawImage(cv, 0, 0); blank(); ctx.save(); fn(ctx, W, H); ctx.drawImage(t, 0, 0); ctx.restore(); changed(); return; }
    lift(); const s = pad.sel, src = s.piece; const out = document.createElement('canvas');
    const rot = fn === 'rot'; out.width = rot ? src.height : src.width; out.height = rot ? src.width : src.height;
    const o = out.getContext('2d');
    if (rot) { o.translate(out.width, 0); o.rotate(Math.PI / 2); } else fn(o, out.width, out.height);
    o.drawImage(src, 0, 0); s.piece = out;
    if (rot) { const cx = s.x + s.w / 2, cy = s.y + s.h / 2; [s.w, s.h] = [out.width, out.height]; s.x = cx - s.w / 2; s.y = cy - s.h / 2; }
    drawFloat(); showSel(); changed();
  };

  // ---- drawing
  let drawing = false, last = null, start = null, base = null, moving = null, pendMove = null;
  const stroke = () => { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };
  const dab = (a, b) => {
    if (pad.tool === 'spray') { ctx.fillStyle = pad.c1; const r = pad.size * 3 + 6; for (let i = 0; i < 18; i++) { const t = Math.random() * Math.PI * 2, d = Math.random() * r; ctx.fillRect(b[0] + Math.cos(t) * d, b[1] + Math.sin(t) * d, 1.6, 1.6); } return; }
    stroke(); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    if (pad.tool === 'eraser') { ctx.strokeStyle = '#fff'; ctx.lineWidth = pad.size * 3 + 6; }
    else if (pad.tool === 'pencil') { ctx.strokeStyle = pad.c1; ctx.lineWidth = Math.max(1, pad.size / 2); ctx.lineCap = 'square'; }
    else if (pad.tool === 'marker') { ctx.strokeStyle = pad.c1; ctx.globalAlpha = .35; ctx.lineWidth = pad.size * 3 + 8; ctx.lineCap = 'square'; }
    else { ctx.strokeStyle = pad.c1; ctx.lineWidth = pad.size; }
    ctx.stroke(); ctx.globalAlpha = 1;
  };
  const isShape = t => PAINT_SHAPES.some(s => s[0] === t);
  const drawShape = (k, a, b) => {
    stroke(); ctx.lineWidth = pad.size; ctx.strokeStyle = pad.c1;
    if (k === 'line' || k === 'arrow') {
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      if (k === 'arrow') { const g = Math.atan2(b[1] - a[1], b[0] - a[0]), h = 14 + pad.size * 2.5; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - h * Math.cos(g - .45), b[1] - h * Math.sin(g - .45)); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - h * Math.cos(g + .45), b[1] - h * Math.sin(g + .45)); ctx.stroke(); }
      return;
    }
    const path = shapePath(k, a[0], a[1], b[0], b[1]);
    ctx.stroke(path);
  };
  const setC = (slot, c) => { pad['c' + slot] = c; $$(`[data-sk-slot="${slot}"] i`).forEach(i => i.style.background = c); };

  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    const p = pos(e); const t = pad.tool;
    if (pad.pend) {
      if (e.button !== 2 && inPend(p)) { cv.setPointerCapture(e.pointerId); drawing = true; P.drawing = true; pendMove = p; return; }
      commitPend();
    }
    if (t === 'picker') { const d = ctx.getImageData(Math.floor(p[0]), Math.floor(p[1]), 1, 1).data; setC(1, '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('')); return; }
    if (t === 'zoom') { pad.zoom = pad.zoom === 1 ? 2 : 1; stage.parentElement.classList.toggle('zoom2', pad.zoom === 2); return; }
    if (t === 'fill') { snap(); floodFill(ctx, W, H, p[0], p[1], pad.c1); changed(); return; }
    if (t === 'text') {
      const [x, y] = frac(e); const b = boardOf(P.plan);
      const tx = { id: 't' + Math.random().toString(36).slice(2, 8), x, y, text: '', size: pad.fs, color: pad.c1 };
      b.texts.push(tx); P.plan.board = b; renderLayer();
      const box = layer.querySelector(`[data-tid="${tx.id}"] .sk-tx`); if (box) box.focus();
      return;
    }
    cv.setPointerCapture(e.pointerId); drawing = true; P.drawing = true; last = start = p;
    if (t === 'select') {
      const s = pad.sel;
      if (s && p[0] >= s.x && p[0] <= s.x + s.w && p[1] >= s.y && p[1] <= s.y + s.h) { lift(); moving = [p[0] - s.x, p[1] - s.y]; return; }
      dropSel(); pad.sel = { x: p[0], y: p[1], w: 0, h: 0 }; moving = null; return;
    }
    snap();
    if (isShape(t)) { base = grab(); return; }
    dab(p, p);
  });
  cv.addEventListener('pointermove', e => {
    if (!drawing) { cv.style.cursor = pad.pend && inPend(pos(e)) ? 'move' : ''; return; }
    const p = pos(e); const t = pad.tool;
    if (pendMove) { const q = pad.pend, dx = p[0] - pendMove[0], dy = p[1] - pendMove[1]; q.a = [q.a[0] + dx, q.a[1] + dy]; q.b = [q.b[0] + dx, q.b[1] + dy]; pendMove = p; drawPend(); showPend(); return; }
    if (t === 'select') {
      const s = pad.sel; if (!s) return;
      if (moving) { s.x = p[0] - moving[0]; s.y = p[1] - moving[1]; drawFloat(); }
      else { s.x = Math.min(start[0], p[0]); s.y = Math.min(start[1], p[1]); s.w = Math.abs(p[0] - start[0]); s.h = Math.abs(p[1] - start[1]); }
      showSel(); return;
    }
    if (isShape(t)) { if (base) ctx.putImageData(base, 0, 0); drawShape(t, start, p); last = p; return; }
    dab(last, p); last = p;
  });
  const end = () => {
    if (!drawing) return; drawing = false; P.drawing = false;
    if (pendMove) { pendMove = null; changed(); return; }
    if (isShape(pad.tool) && base && last && Math.hypot(last[0] - start[0], last[1] - start[1]) > 3) { pad.pend = { k: pad.tool, a: start, b: last, base, c1: pad.c1, size: pad.size }; showPend(); }
    base = null;
    if (pad.tool === 'select') { if (moving) changed(); else if (pad.sel && (pad.sel.w < 3 || pad.sel.h < 3)) dropSel(); moving = null; return; }
    changed();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  const onKey = e => {
    if (!document.body.contains(cv)) { document.removeEventListener('keydown', onKey); return; }
    if (e.target.closest && e.target.closest('input,textarea,[contenteditable="true"]')) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && pad.pend) { e.preventDefault(); ctx.putImageData(pad.pend.base, 0, 0); pad.pend = null; showPend(); changed(); return; }
    if (e.key === 'Escape' && pad.pend) { commitPend(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && pad.sel) { e.preventDefault(); delSel(); }
    if (e.key === 'Escape' && pad.sel) dropSel();
  };
  document.addEventListener('keydown', onKey);
  const delSel = () => { const s = pad.sel; if (!s) return; if (s.piece) ctx.putImageData(s.base, 0, 0); else { snap(); ctx.fillStyle = '#fff'; ctx.fillRect(s.x, s.y, s.w, s.h); } dropSel(); changed(); };

  // ---- text boxes & number marks
  let tT = null;
  layer.addEventListener('input', e => {
    const box = e.target.closest('.sk-text'); if (!box) return;
    const b = boardOf(P.plan); const t = b.texts.find(x => x.id === box.dataset.tid); if (!t) return;
    t.text = e.target.innerText.replace(/\n$/, ''); P.plan.board = b;
    saveBoard(boardOf(P.plan));
  });
  layer.addEventListener('focusin', e => { const box = e.target.closest('.sk-text'); if (!box) return; pad.selText = box.dataset.tid; $$('.sk-text', layer).forEach(x => x.classList.toggle('sel', x === box)); const t = boardOf(P.plan).texts.find(x => x.id === pad.selText); if (t) { const s = $('[data-sk-fs]'); if (s) s.value = String(t.size || 28); } });
  layer.addEventListener('focusout', e => {
    const box = e.target.closest('.sk-text'); if (!box) return;
    setTimeout(() => {
      if (box.contains(document.activeElement)) return;
      box.classList.remove('sel');
      const b = boardOf(P.plan); const t = b.texts.find(x => x.id === box.dataset.tid);
      if (t && !t.text.trim()) { b.texts = b.texts.filter(x => x !== t); P.plan.board = b; box.remove(); }
      saveBoard(b);
    }, 150);
  });
  layer.addEventListener('contextmenu', e => {
    const box = e.target.closest('.sk-text'), mk = e.target.closest('.sk-mark'); if (!box && !mk) return;
    e.preventDefault();
    skMenu(e.clientX, e.clientY, box ? '글상자' : `기능 ${mk.textContent} 번호`, () => {
      const b = boardOf(P.plan);
      if (box) b.texts = b.texts.filter(x => x.id !== box.dataset.tid); else b.marks = b.marks.filter(x => x.id !== mk.dataset.mid);
      P.plan.board = b; renderLayer(); saveBoard(b);
    });
  });
  layer.addEventListener('pointerdown', e => {
    if (e.button === 2) return;
    const grip = e.target.closest('.sk-grip'), mk = e.target.closest('.sk-mark');
    const el = grip ? grip.parentElement : mk; if (!el) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY; let mv = false;
    const move = ev => { if (!mv && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return; mv = true; P.drawing = true; const [x, y] = frac(ev); el.style.left = x * 100 + '%'; el.style.top = y * 100 + '%'; };
    const up = ev => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); P.drawing = false;
      if (!mv) return; if (mk) mk.dataset.moved = '1';
      const [x, y] = frac(ev); const b = boardOf(P.plan);
      const it = grip ? b.texts.find(t => t.id === el.dataset.tid) : b.marks.find(m => m.id === el.dataset.mid);
      if (it) { it.x = x; it.y = y; P.plan.board = b; saveBoard(b); }
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });

  // ---- ribbon
  const selText = () => pad.selText && boardOf(P.plan).texts.find(x => x.id === pad.selText);
  const rib = $('.paint-ribbon');
  rib.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  const markTool = () => { $$('[data-sk-tool]', rib).forEach(x => x.classList.toggle('on', x.dataset.skTool === pad.tool)); stage.classList.toggle('texting', pad.tool === 'text'); stage.dataset.tool = pad.tool; };
  $$('[data-sk-tool]', rib).forEach(b => b.onclick = () => { commitPend(); if (b.dataset.skTool !== 'select') dropSel(); pad.tool = b.dataset.skTool; markTool(); });
  markTool();
  setC(1, pad.c1);
  $$('[data-sk-color]', rib).forEach(b => {
    b.onclick = () => { setC(1, b.dataset.skColor); const t = selText(); if (t && layer.querySelector('.sk-text.sel')) { t.color = pad.c1; renderLayer(); saveBoard(boardOf(P.plan)); } };
  });
  const cu = $('[data-sk-custom]', rib); if (cu) cu.oninput = () => setC(1, cu.value);
  const sz = $('[data-sk-size]', rib); if (sz) { sz.value = String(pad.size); sz.onchange = () => { pad.size = +sz.value; }; }
  const fsSel = $('[data-sk-fs]', rib);
  if (fsSel) { fsSel.value = String(pad.fs); fsSel.onchange = () => { pad.fs = +fsSel.value; const t = selText(); if (t) { t.size = pad.fs; const el = layer.querySelector(`[data-tid="${t.id}"]`); if (el) el.style.setProperty('--fs', pad.fs); saveBoard(boardOf(P.plan)); } }; }
  const on = (k, f) => { const b = $(`[data-sk="${k}"]`, rib); if (b) b.onclick = f; };
  on('undo', () => { pad.pend = null; showPend(); dropSel(); const d = pad.undo.pop(); if (d) { pad.redo.push(grab()); ctx.putImageData(d, 0, 0); changed(); } });
  on('redo', () => { dropSel(); const d = pad.redo.pop(); if (d) { pad.undo.push(grab()); ctx.putImageData(d, 0, 0); changed(); } });
  on('clear', e => { if (!confirmTwice(e.currentTarget, 'skclear')) return; dropSel(); snap(); blank(); changed(); const b = { texts: [], marks: [] }; P.plan.board = b; renderLayer(); saveBoard(b); });
  on('sel-all', () => { pad.tool = 'select'; markTool(); pad.sel = { x: 0, y: 0, w: W, h: H }; showSel(); });
  on('sel-del', delSel);
  on('flip-h', () => xformSel((c, w) => { c.translate(w, 0); c.scale(-1, 1); }));
  on('flip-v', () => xformSel((c, w, h) => { c.translate(0, h); c.scale(1, -1); }));
  on('rot', () => { if (!pad.sel) { toast('회전할 부분을 먼저 선택 도구로 고릅니다'); return; } xformSel('rot'); });
  if (pad.zoom === 2) stage.parentElement.classList.add('zoom2');
  sketchPad = pad;
}
/* drag a feature number from the list onto the picture */
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('[data-fdrag]'); if (!h || !P.plan || !$('#sketch')) return;
  e.preventDefault();
  const n = h.textContent; const ghost = document.createElement('div'); ghost.className = 'sk-mark ghost'; ghost.textContent = n; document.body.appendChild(ghost);
  const place = ev => { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; };
  place(e); P.drawing = true;
  const move = ev => place(ev);
  const up = ev => {
    document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); ghost.remove(); P.drawing = false;
    const st = $('#skStage'); if (!st) return; const r = st.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
    const feats = featsWithIds(P.plan); const fidv = h.dataset.fdrag;
    if (!feats.some(f => f.id === fidv)) return;
    queuePlanSave({ features: feats.map(f => Object.assign({}, f)) });
    const b = boardOf(P.plan);
    b.marks.push({ id: 'm' + Math.random().toString(36).slice(2, 8), fid: fidv, x: Math.min(.98, Math.max(.02, (ev.clientX - r.left) / r.width)), y: Math.min(.97, Math.max(.03, (ev.clientY - r.top) / r.height)) });
    P.plan.board = b; renderLayer(); saveBoard(b); flashFeature(fidv);
  };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
});
function flattened() {
  const W = 1188, H = 840, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const src = $('#sketch') ? $('#sketch') : null;
  if (src) ctx.drawImage(src, 0, 0, W, H);
  else if (P.sketch) throw new Error('Missing canvas'); // new Promise(r => { const im = new Image(); im.onload = () => { ctx.drawImage(im, 0, 0, W, H); r(); }; im.onerror = r; im.src = P.sketch; });
  const b = boardOf(P.plan); const feats = P.plan.features || [];
  b.texts.forEach(t => { ctx.fillStyle = t.color || '#1e1e24'; ctx.font = `600 ${+t.size || 28}px 'Noto Sans KR', sans-serif`; ctx.textBaseline = 'top'; String(t.text || '').split('\n').forEach((ln, i) => ctx.fillText(ln, t.x * W + 4, t.y * H + 4 + i * (+t.size || 28) * 1.25)); });
  b.marks.forEach(m => { const n = feats.findIndex(f => f.id === m.fid) + 1; if (!n) return; const x = m.x * W, y = m.y * H; ctx.beginPath(); ctx.arc(x, y, 28, 0, Math.PI * 2); ctx.fillStyle = '#1e9bff'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = "bold 30px 'Noto Sans KR', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), x, y + 1); ctx.textAlign = 'start'; });
  return cv.toDataURL('image/png');
}
