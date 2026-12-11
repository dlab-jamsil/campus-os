const QT = (() => {
  let els = new Map(), kinds = new Map(), nextId = 1, timers = new Map(), nextTimer = 1;
  let target = null, execResolvers = [], windows = new Map(), onError = () => {};
  const DIALOG_ICON = { information: 'ℹ', warning: '⚠', critical: '✕', question: '?' };
  const KOR_BTN = { Ok: '확인', Yes: '예', No: '아니요', Cancel: '취소', Close: '닫기', Save: '저장', Open: '열기', Abort: '중단', Retry: '다시 시도', Ignore: '무시' };

  const py = v => window.Sk.ffi.remapToPy(v);
  function call(fn, args = []) {
    const Sk = window.Sk;
    return Sk.misceval.asyncToPromise(() => Sk.misceval.callsimOrSuspendArray(fn, args.map(py))).catch(err => onError(err));
  }
  function mk(tag, cls) { const e = document.createElement(tag); e.className = 'qw ' + cls; return e; }

  function create(kind) {
    let e;
    switch (kind) {
      case 'mainwindow': e = mk('div', 'qwidget qmain'); e.innerHTML = '<div class="qmain-central"></div><div class="qmain-status"></div>'; break;
      case 'label': e = mk('div', 'qlabel'); break;
      case 'button': e = mk('button', 'qbtn'); e.type = 'button'; break;
      case 'lineedit': e = mk('input', 'qline'); e.type = 'text'; e.spellcheck = false; break;
      case 'textedit': e = mk('textarea', 'qtext'); e.spellcheck = false; break;
      case 'checkbox': case 'radio': e = mk('label', 'qcheck'); e.innerHTML = `<input type="${kind === 'radio' ? 'radio' : 'checkbox'}"><span></span>`; break;
      case 'combo': e = mk('select', 'qcombo'); break;
      case 'spin': case 'dspin': e = mk('span', 'qspin'); e.innerHTML = `<input type="number" step="${kind === 'dspin' ? '0.01' : '1'}"><i></i>`; break;
      case 'slider': e = mk('input', 'qslider'); e.type = 'range'; break;
      case 'progress': e = mk('div', 'qprog'); e.innerHTML = '<div class="qprog-bar"></div><span>0%</span>'; break;
      case 'list': e = mk('div', 'qlist'); e.tabIndex = 0; break;
      case 'status': e = mk('div', 'qstatus'); break;
      case 'group': e = mk('fieldset', 'qwidget qgroup'); e.innerHTML = '<legend></legend>'; break;
      case 'vbox': e = mk('div', 'qlay qv'); break;
      case 'hbox': e = mk('div', 'qlay qh'); break;
      case 'grid': e = mk('div', 'qlay qgrid'); break;
      case 'form': e = mk('div', 'qlay qform'); break;
      case 'stretch': e = mk('div', 'qstretch'); break;
      case 'spacer': e = mk('div', 'qspacer'); break;
      default: e = mk('div', 'qwidget');
    }
    const id = nextId++;
    e.dataset.qid = id;
    els.set(id, e); kinds.set(id, kind);
    return id;
  }
  const el = id => els.get(id);
  const inner = (id) => { const e = el(id), k = kinds.get(id); if (k === 'checkbox' || k === 'radio' || k === 'spin' || k === 'dspin') return e.querySelector('input'); return e; };

  function applyAlign(e, flags, isText) {
    const h = flags & 2 ? 'right' : flags & 4 ? 'center' : flags & 1 ? 'left' : null;
    const v = flags & 32 ? 'flex-start' : flags & 64 ? 'flex-end' : flags & 128 ? 'center' : null;
    if (isText) {
      if (h) { e.style.textAlign = h; e.style.justifyContent = h === 'right' ? 'flex-end' : h === 'center' ? 'center' : 'flex-start'; }
      if (v) e.style.alignItems = v;
    } else {
      if (h) e.style.justifySelf = e.style.alignSelf = h === 'right' ? 'end' : h === 'center' ? 'center' : 'start';
    }
  }
  function applyStyle(e, css) {
    // Qt style sheets: plain declarations, or "Selector { ... }" blocks; use every declaration found
    const decls = [];
    const blocks = css.match(/\{([^}]*)\}/g);
    if (blocks) blocks.forEach(b => decls.push(b.slice(1, -1))); else decls.push(css);
    const tgt = e.classList.contains('qcheck') ? e : (e.classList.contains('qspin') ? e.querySelector('input') : e);
    decls.join(';').split(';').forEach(d => {
      const i = d.indexOf(':'); if (i < 0) return;
      const k = d.slice(0, i).trim().toLowerCase(), v = d.slice(i + 1).trim();
      if (!k || /expression|url\s*\(\s*['"]?javascript/i.test(v)) return;
      try { tgt.style.setProperty(k, v); } catch {}
    });
  }
  function radioGroup(input) {
    const host = input.closest('.qcheck');
    const scope = host && host.parentElement ? host.parentElement.closest('.qwidget') || host.parentElement : null;
    if (!scope) return [];
    return Array.from(scope.querySelectorAll('.qcheck input[type=radio]')).filter(r => r !== input && (r.closest('.qcheck').parentElement.closest('.qwidget') || r.closest('.qcheck').parentElement) === scope);
  }
  function uncheckOthers(input) {
    radioGroup(input).forEach(r => { if (r.checked) { r.checked = false; r.dispatchEvent(new CustomEvent('qtoggle')); } });
  }

  function set(id, key, val) {
    const e = el(id), k = kinds.get(id); if (!e) return;
    switch (key) {
      case 'text':
        if (k === 'checkbox' || k === 'radio') e.querySelector('span').textContent = val;
        else if (k === 'group') e.querySelector('legend').textContent = val;
        else if (k === 'status') { e.textContent = val; clearTimeout(e._clr); }
        else e.textContent = val;
        break;
      case 'value':
        if (k === 'lineedit' || k === 'textedit') { if (e.value !== val) e.value = val; }
        else inner(id).value = val;
        break;
      case 'placeholder': e.placeholder = val; break;
      case 'readonly': e.readOnly = !!val; break;
      case 'password': e.type = val ? 'password' : 'text'; break;
      case 'maxlength': e.maxLength = val; break;
      case 'select': e.select(); break;
      case 'focus': try { inner(id).focus(); } catch {} break;
      case 'checked': {
        if (k === 'button') { e.classList.toggle('on', !!val); break; }
        const inp = inner(id); inp.checked = !!val;
        if (k === 'radio' && val) uncheckOthers(inp);
        break;
      }
      case 'checkable': e.classList.toggle('checkable', !!val); break;
      case 'enabled':
        e.classList.toggle('qdisabled', !val);
        e.querySelectorAll('input,button,select,textarea').forEach(x => { x.disabled = !val; });
        if ('disabled' in e) e.disabled = !val;
        break;
      case 'visible': e.hidden = !val; break;
      case 'title': { const w = windows.get(id); if (w) w.querySelector('.qwin-title').textContent = val; break; }
      case 'size': { const w = windows.get(id); if (w) { w.style.width = val[0] + 'px'; const b = w.querySelector('.qwin-body'); b.style.height = val[1] + 'px'; b.style.flex = 'none'; } else { e.dataset.w = val[0]; e.dataset.h = val[1]; } break; }
      case 'fixed': e.style.width = val[0] + 'px'; e.style.height = val[1] + 'px'; e.style.flex = 'none'; { const w = windows.get(id); if (w) { w.style.width = 'auto'; } } break;
      case 'fixedWidth': e.style.width = val + 'px'; e.style.flexGrow = '0'; break;
      case 'fixedHeight': e.style.height = val + 'px'; break;
      case 'minSize': if (val[0]) e.style.minWidth = val[0] + 'px'; if (val[1]) e.style.minHeight = val[1] + 'px'; break;
      case 'maxWidth': e.style.maxWidth = val + 'px'; break;
      case 'style': applyStyle(e, String(val)); break;
      case 'font': Object.entries(val || {}).forEach(([p, v]) => { e.style[p] = v; const i = inner(id); if (i !== e) i.style[p] = v; }); break;
      case 'tooltip': e.title = val; break;
      case 'align': applyAlign(e, val, true); break;
      case 'wrap': e.style.whiteSpace = val ? 'pre-wrap' : 'pre'; break;
      case 'pixmap': {
        const img = document.createElement('img');
        img.src = String(val[0]); img.alt = '';
        if (val[1]) img.style.width = val[1] + 'px';
        if (val[2]) img.style.height = val[2] + 'px';
        img.style.objectFit = 'contain';
        e.textContent = ''; e.appendChild(img);
        break;
      }
      case 'central': e.querySelector('.qmain-central').replaceChildren(el(val)); break;
      case 'status': e.querySelector('.qmain-status').replaceChildren(el(val)); break;
      case 'clearAfter': clearTimeout(e._clr); e._clr = setTimeout(() => { e.textContent = ''; }, val); break;
      case 'progress': {
        const [lo, hi, v] = val; const pct = hi > lo ? Math.round((v - lo) / (hi - lo) * 100) : 0;
        e.querySelector('.qprog-bar').style.width = Math.max(0, Math.min(100, pct)) + '%';
        e.querySelector('span').textContent = pct + '%';
        break;
      }
      case 'items':
        if (k === 'combo') { e.replaceChildren(...val.map(t => { const o = document.createElement('option'); o.textContent = t; return o; })); }
        else if (k === 'list') { e.replaceChildren(...val.map((t, i) => { const d = document.createElement('div'); d.className = 'qitem'; d.dataset.i = i; d.textContent = t; return d; })); }
        break;
      case 'index':
        if (k === 'combo') e.selectedIndex = val;
        else if (k === 'list') e.querySelectorAll('.qitem').forEach(d => d.classList.toggle('sel', +d.dataset.i === val));
        break;
      case 'range': { const i = inner(id); i.min = val[0]; i.max = val[1]; i.step = val[2]; break; }
      case 'suffix': e.querySelector('i').textContent = val; break;
      case 'vertical': e.classList.toggle('vertical', !!val); break;
      case 'spacing': e.style.gap = val + 'px'; break;
      case 'margins': e.style.padding = `${val[1]}px ${val[2]}px ${val[3]}px ${val[0]}px`; break;
    }
  }
  function get(id, key) {
    const e = el(id); if (!e) return null;
    switch (key) {
      case 'visible': return !e.hidden && (windows.has(id) ? !windows.get(id).hidden : true);
      case 'enabled': return !e.classList.contains('qdisabled');
      case 'width': return Math.round(e.getBoundingClientRect().width);
      case 'height': return Math.round(e.getBoundingClientRect().height);
      case 'text': return e.textContent;
    }
    return null;
  }
  function append(parentId, childId, opts) {
    const p = el(parentId), c = el(childId), pk = kinds.get(parentId); if (!p || !c) return;
    opts = opts || {};
    if (pk === 'vbox' || pk === 'hbox') {
      if (opts.stretch) c.style.flex = opts.stretch + ' 1 0';
      if (opts.align) applyAlign(c, opts.align, false);
    } else if (pk === 'grid') {
      c.style.gridRow = (opts.row + 1) + ' / span ' + (opts.rs || 1);
      c.style.gridColumn = (opts.col + 1) + ' / span ' + (opts.cs || 1);
      if (opts.align) applyAlign(c, opts.align, false);
    } else if (pk === 'form' && opts.span) {
      c.style.gridColumn = '1 / -1';
    }
    if (pk === 'mainwindow') { p.querySelector('.qmain-central').appendChild(c); return; }
    p.appendChild(c);
  }
  function remove(id) { const e = el(id); if (e) e.remove(); }

  function on(id, ev, fn) {
    const e = el(id), k = kinds.get(id); if (!e) return;
    if (ev === 'click') e.addEventListener('click', () => call(fn));
    else if (ev === 'toggle') {
      const inp = e.querySelector('input');
      inp.addEventListener('change', () => { if (k === 'radio' && inp.checked) uncheckOthers(inp); call(fn, [inp.checked]); });
      inp.addEventListener('qtoggle', () => call(fn, [inp.checked]));
    }
    else if (ev === 'text') e.addEventListener('input', () => call(fn, [e.value]));
    else if (ev === 'return') e.addEventListener('keydown', x => { if (x.key === 'Enter' && !x.isComposing) call(fn); });
    else if (ev === 'finish') e.addEventListener('change', () => call(fn));
    else if (ev === 'index') e.addEventListener('change', () => call(fn, [e.selectedIndex]));
    else if (ev === 'value') inner(id).addEventListener('input', x => { const v = x.target.value; if (v !== '') call(fn, [Number(v)]); });
    else if (ev === 'row') e.addEventListener('click', x => { const it = x.target.closest('.qitem'); if (it) call(fn, [+it.dataset.i]); });
    else if (ev === 'dbl') e.addEventListener('dblclick', x => { const it = x.target.closest('.qitem'); if (it) call(fn, [+it.dataset.i]); });
  }

  function window_(id, title) {
    let w = windows.get(id);
    if (!w) {
      w = document.createElement('div');
      w.className = 'qwin';
      w.innerHTML = '<div class="qwin-bar"><span class="qwin-icon"></span><span class="qwin-title"></span><button class="qwin-x" type="button" aria-label="창 닫기">✕</button></div><div class="qwin-body"></div>';
      w.querySelector('.qwin-body').appendChild(el(id));
      w.querySelector('.qwin-x').addEventListener('click', () => close(id));
      windows.set(id, w);
      const body = el(id);
      if (body.dataset.w) { w.style.width = body.dataset.w + 'px'; const b = w.querySelector('.qwin-body'); b.style.height = body.dataset.h + 'px'; b.style.flex = 'none'; }
    }
    w.querySelector('.qwin-title').textContent = title;
    w.hidden = false;
    if (target && w.parentElement !== target) target.appendChild(w);
  }
  function close(id) {
    const w = windows.get(id); if (w) w.hidden = true; else { const e = el(id); if (e) e.hidden = true; }
    if (![...windows.values()].some(x => !x.hidden)) quit();
  }
  function execWait() {
    if (![...windows.values()].some(x => !x.hidden)) return Promise.resolve(0);
    return new Promise(res => execResolvers.push(res));
  }
  function quit() { const r = execResolvers; execResolvers = []; r.forEach(f => f(0)); }

  function timerNew() { return nextTimer++; }
  function timerStart(tid, ms, fn) {
    timerStop(tid);
    let busy = false;
    const h = setInterval(() => { if (busy) return; busy = true; call(fn).finally(() => { busy = false; }); }, Math.max(10, ms || 0));
    timers.set(tid, h);
  }
  function timerStop(tid) { const h = timers.get(tid); if (h) clearInterval(h); timers.delete(tid); }

  function dialog(kind, title, text, extra) {
    return new Promise(res => {
      const back = document.createElement('div'); back.className = 'qmodal-back';
      const box = document.createElement('div'); box.className = 'qmodal'; box.setAttribute('role', 'dialog');
      const isInput = ['text', 'int', 'double', 'item'].includes(kind);
      box.innerHTML = `<div class="qwin-bar"><span class="qwin-title"></span></div><div class="qmodal-body">${isInput ? '' : `<span class="qmodal-icon ${kind}">${DIALOG_ICON[kind] || 'ℹ'}</span>`}<div class="qmodal-text"></div></div><div class="qmodal-btns"></div>`;
      box.querySelector('.qwin-title').textContent = title || ' ';
      box.querySelector('.qmodal-text').textContent = text;
      const btns = box.querySelector('.qmodal-btns');
      let field = null;
      if (isInput) {
        if (kind === 'item') { field = document.createElement('select'); field.className = 'qcombo'; extra[0].forEach(t => { const o = document.createElement('option'); o.textContent = t; field.appendChild(o); }); field.selectedIndex = extra[1] || 0; }
        else { field = document.createElement('input'); field.className = 'qline'; if (kind === 'text') { field.type = extra[1] ? 'password' : 'text'; field.value = extra[0] || ''; } else { field.type = 'number'; field.value = extra[0]; field.min = extra[1]; field.max = extra[2]; field.step = extra[3]; } }
        box.querySelector('.qmodal-text').appendChild(field);
      }
      const done = v => { back.remove(); res(v); };
      const names = isInput ? ['Ok', 'Cancel'] : extra;
      names.forEach((n, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'qbtn' + (i === 0 ? ' default' : ''); b.textContent = KOR_BTN[n] || n;
        b.addEventListener('click', () => done(isInput ? [kind === 'item' ? field.value : field.value, n === 'Ok'] : n));
        btns.appendChild(b);
      });
      back.appendChild(box);
      (target || document.body).appendChild(back);
      setTimeout(() => { (field || btns.firstChild).focus(); }, 30);
      box.addEventListener('keydown', x => { if (x.key === 'Enter' && !x.isComposing) { x.preventDefault(); btns.firstChild.click(); } if (x.key === 'Escape') { btns.lastChild.click(); } });
    });
  }

  function arity(fn) {
    try {
      let f = fn, self = 0;
      if (f.im_func) { f = f.im_func; self = 1; }
      const c = f.func_code;
      if (!c || c.co_varargs) return 99;
      return Math.max(0, (c.co_varnames || []).length - self);
    } catch { return 99; }
  }

  function reset(t, errHandler) {
    timers.forEach(h => clearInterval(h)); timers.clear();
    quit();
    els = new Map(); kinds = new Map(); windows = new Map();
    target = t || null; onError = errHandler || (() => {});
    if (target) target.innerHTML = '';
  }
  function stopAll() { timers.forEach(h => clearInterval(h)); timers.clear(); quit(); }
  return { create, set, get, append, remove, on, window: window_, close, execWait, quit, timerNew, timerStart, timerStop, dialog, arity, reset, stopAll };
})();
window.__qt = QT;

/* Skulpt native module "_qtb": thin bridge from Python to the host above */
function qtBridgeModule(name) {
  const Sk = window.Sk, Q = window.__qt, mod = {};
  const js = v => Sk.ffi.remapToJs(v), py = v => Sk.ffi.remapToPy(v);
  const susp = p => Sk.misceval.promiseToSuspension(p.then(py));
  const fn = f => new Sk.builtin.func(f);
  mod.create = fn(k => py(Q.create(js(k))));
  mod.set = fn((id, k, v) => { Q.set(js(id), js(k), js(v)); return Sk.builtin.none.none$; });
  mod.get = fn((id, k) => py(Q.get(js(id), js(k))));
  mod.append = fn((p, c, o) => { Q.append(js(p), js(c), js(o)); return Sk.builtin.none.none$; });
  mod.remove = fn(id => { Q.remove(js(id)); return Sk.builtin.none.none$; });
  mod.on = fn((id, ev, f) => { Q.on(js(id), js(ev), f); return Sk.builtin.none.none$; });
  mod.window = fn((id, t) => { Q.window(js(id), js(t)); return Sk.builtin.none.none$; });
  mod.close = fn(id => { Q.close(js(id)); return Sk.builtin.none.none$; });
  mod.exec_wait = fn(() => susp(Q.execWait()));
  mod.quit = fn(() => { Q.quit(); return Sk.builtin.none.none$; });
  mod.timer_new = fn(() => py(Q.timerNew()));
  mod.timer_start = fn((t, ms, f) => { Q.timerStart(js(t), js(ms), f); return Sk.builtin.none.none$; });
  mod.timer_stop = fn(t => { Q.timerStop(js(t)); return Sk.builtin.none.none$; });
  mod.dialog = fn((k, t, x, e) => susp(Q.dialog(js(k), js(t), js(x), js(e))));
  mod.arity = fn(f => py(Q.arity(f)));
  return mod;
}
