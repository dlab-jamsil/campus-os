function patchTurtleSource() {
  try {
    const files = window.Sk.builtinFiles.files, key = 'src/lib/turtle.js';
    if (files[key] && files[key].indexOf('e.$register_shape.minArgs=1,') >= 0)
      files[key] = files[key].replace('e.$register_shape.minArgs=1,', 'e.$register_shape.minArgs=1,e.$register_shape.co_varnames=["name","shape"],');
    files['src/lib/_qtb.js'] = 'var $builtinmodule = ' + qtBridgeModule.toString() + ';';
    Object.assign(files, QT_FILES);
  } catch {}
}
function runPy(code, { stdin = null, onOut, onInput, turtle = null, limitMs = 6000 } = {}) {
  const Sk = window.Sk;
  let out = '', stopped = false;
  Sk.configure({
    output: t => { out += t; onOut && onOut(t); },
    read: f => { if (Sk.builtinFiles === undefined || Sk.builtinFiles.files[f] === undefined) throw "File not found: '" + f + "'"; return Sk.builtinFiles.files[f]; },
    __future__: Sk.python3,
    inputfunTakesPrompt: true,
    inputfun: prompt => {
      prompt = prompt == null ? '' : String(prompt);
      if (stdin) {
        out += prompt; onOut && onOut(prompt);
        if (!stdin.length) throw new (Sk.builtin.EOFError || Sk.builtin.Exception)('EOF when reading a line (입력값이 부족합니다)');
        return stdin.shift();
      }
      return onInput(prompt);
    },
    execLimit: limitMs,
    yieldLimit: 100, killableWhile: true, killableFor: true,
  });
  Sk.TurtleGraphics = Sk.TurtleGraphics || {};
  // point turtle at this run's target BEFORE reset: reset clears the old target, which may now hold another program's console
  if (turtle) { Sk.TurtleGraphics.target = turtle.id; Sk.TurtleGraphics.width = turtle.w; Sk.TurtleGraphics.height = turtle.h; }
  else { let hd = document.getElementById('turtleHidden'); if (!hd) { hd = document.createElement('div'); hd.id = 'turtleHidden'; hd.hidden = true; document.body.appendChild(hd); } hd.innerHTML = ''; Sk.TurtleGraphics.target = 'turtleHidden'; }
  try { Sk.TurtleGraphics.reset && Sk.TurtleGraphics.reset(); } catch {}
  const src = toRunnable(code);
  const body = () => usesTurtle(code) ? Sk.misceval.chain(Sk.importMainWithBody('<turtle>', false, TURTLE_COMPAT, true), () => Sk.importMainWithBody('<stdin>', false, src, true)) : Sk.importMainWithBody('<stdin>', false, src, true);
  const promise = Sk.misceval.asyncToPromise(body, { '*': () => { if (stopped) throw new Error('STOP'); } })
    .then(() => ({ ok: true, out }), err => ({ ok: false, out, err, stopped }));
  return { promise, stop() { stopped = true; try { QT.stopAll(); } catch {} } };
}
function fmtErr(err) {
  let msg = '';
  try { msg = err && err.toString ? err.toString() : String(err); } catch { msg = String(err); }
  msg = unmangle(msg);
  if (err && err.message === 'STOP') return { msg: '실행을 멈췄습니다.', hint: '' };
  if (/TimeLimitError/.test(msg)) return { msg, hint: '실행 시간이 너무 깁니다. 무한 반복이 있는지 확인해 보세요.' };
  const hints = {
    NameError: '정의되지 않은 이름을 썼습니다. 변수 이름의 철자와 따옴표를 확인해 보세요.',
    SyntaxError: '문법이 맞지 않습니다. 괄호, 따옴표, 콜론(:)이 빠지지 않았는지 확인해 보세요.',
    IndentationError: '들여쓰기가 맞지 않습니다. 같은 블록은 같은 칸만큼 들여 써야 합니다.',
    TypeError: '자료형이 맞지 않습니다. 예를 들어 문자열과 숫자는 +로 바로 더할 수 없습니다.',
    ValueError: '값의 형태가 맞지 않습니다. 예: int("abc")처럼 숫자가 아닌 글자를 바꾸려 했습니다.',
    ZeroDivisionError: '0으로 나눌 수 없습니다.',
    IndexError: '없는 위치(인덱스)를 찾으려 했습니다. 길이를 확인해 보세요.',
    KeyError: '딕셔너리에 없는 키를 찾으려 했습니다.',
    EOFError: '입력값이 부족합니다. input()을 몇 번 부르는지 확인해 보세요.',
    AttributeError: '그 자료형에는 없는 함수(메서드)를 썼습니다.',
  };
  if (/bad token/.test(msg)) return { msg, hint: '파이썬이 모르는 기호가 있습니다. 웹·카톡·한글 문서에서 복사한 코드라면 전각 문자나 보이지 않는 공백이 섞였을 수 있습니다. 그 줄을 직접 다시 쳐 보세요.' };
  const k = Object.keys(hints).find(k => msg.startsWith(k));
  return { msg, hint: k ? hints[k] : '' };
}
const LOOKALIKE = { ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '　': ' ', '​': '', '﻿': '',
  '‘': "'", '’': "'", '“': '"', '”': '"', '−': '-', '–': '-', '—': '-', '×': '*', '÷': '/' };
const LOOKALIKE_NAME = { ' ': '보이지 않는 공백', '　': '전각 공백', '​': '보이지 않는 문자', '﻿': '보이지 않는 문자', '‘': '둥근 따옴표 ‘', '’': '둥근 따옴표 ’', '“': '둥근 따옴표 “', '”': '둥근 따옴표 ”', '−': '수학 빼기 기호 −', '–': '긴 대시 –', '—': '긴 대시 —', '×': '곱하기 기호 ×', '÷': '나누기 기호 ÷' };
/* One string-aware pass over the source.
   fix:    replace look-alike characters outside strings/comments (shown back in the editor)
   mangle: rename non-ASCII identifiers (변수 이름 한글) to ASCII-safe names, because the
           in-browser runtime only accepts ASCII names. Strings and comments stay untouched;
           names inside f-string braces are renamed too. Used only for execution. */
const STR_PREFIX = new Set(['r', 'u', 'b', 'f', 'br', 'rb', 'fr', 'rf']);
const isAsciiIdStart = c => /[A-Za-z_]/.test(c);
const isIdStart = c => isAsciiIdStart(c) || (c > '\x7f' && /\p{L}/u.test(c));
const isIdChar = c => /[A-Za-z0-9_]/.test(c) || (c > '\x7f' && /[\p{L}\p{N}\p{Mn}\p{Mc}]/u.test(c));
function mangleId(name) {
  if (/^[\x00-\x7f]*$/.test(name)) return name;
  return '_k_' + Array.from(name).map(ch => ch < '\x80' ? ch : 'u' + ch.codePointAt(0).toString(16) + '_').join('');
}
function unmangle(text) { return String(text).replace(/_k_\w+/g, m => m.slice(3).replace(/u([0-9a-f]{2,6})_/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))); }
function lookalike(c) {
  if (c in LOOKALIKE) return LOOKALIKE[c];
  const k = c.charCodeAt(0);
  if (k >= 0xff01 && k <= 0xff5e) return String.fromCharCode(k - 0xfee0);
  return null;
}
function scanCode(src, { fix = false, mangle = false } = {}) {
  let out = '', i = 0, line = 1;
  const changes = [];
  const fx = c => { if (!fix) return null; const f = lookalike(c); return f !== null && f !== c ? f : null; };
  const readIdent = () => { let j = i; while (j < src.length && isIdChar(src[j]) && lookalike(src[j]) === null) j++; return src.slice(i, j); };
  // copy a string literal starting at i (opening quote char q, possibly triple); handles f-string braces
  const copyString = (q, isF) => {
    const triple = src.startsWith(q.repeat(3), i);
    const close = triple ? q.repeat(3) : q;
    out += close; i += close.length;
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { line++; if (!triple) { out += c; i++; return; } }
      if (c === '\\') { out += c + (src[i + 1] || ''); i += 2; continue; }
      if (src.startsWith(close, i)) { out += close; i += close.length; return; }
      if (isF && c === '{') {
        if (src[i + 1] === '{') { out += '{{'; i += 2; continue; }
        out += c; i++;
        let depth = 0;
        while (i < src.length && src[i] !== '\n') {
          const d = src[i];
          if (d === '}' && depth === 0) break;
          if (d === '{') depth++;
          if (d === '}') depth--;
          if ((d === '"' || d === "'") && d !== q) { const e = src.indexOf(d, i + 1); const stop = e < 0 ? src.length : e + 1; out += src.slice(i, stop); i = stop; continue; }
          if (isIdStart(d)) { const id = readIdent(); out += mangle ? mangleId(id) : id; i += id.length; continue; }
          out += d; i++;
        }
        continue;
      }
      out += c; i++;
    }
  };
  while (i < src.length) {
    let c = src[i];
    if (c === '\n') { line++; out += c; i++; continue; }
    if (c === '#') { const e = src.indexOf('\n', i); const stop = e < 0 ? src.length : e; out += src.slice(i, stop); i = stop; continue; }
    const f = fx(c);
    if (f !== null) {
      changes.push({ line, name: LOOKALIKE_NAME[c] || ('전각 문자 ' + c) });
      if (f === '"' || f === "'") {
        // curly quotes: find the matching curly closer on this line and straighten both
        const closers = { '“': ['”', '“', '"'], '”': ['”', '"'], '‘': ['’', '‘', "'"], '’': ['’', "'"] }[c] || [f];
        let j = i + 1; while (j < src.length && src[j] !== '\n' && !closers.includes(src[j])) { if (src[j] === '\\') j++; j++; }
        if (j < src.length && closers.includes(src[j])) { if (src[j] !== f) changes.push({ line, name: LOOKALIKE_NAME[src[j]] || src[j] }); out += f + src.slice(i + 1, j) + f; i = j + 1; continue; }
      }
      out += f; i++; continue;
    }
    if (c === '"' || c === "'") { copyString(c, false); continue; }
    if (isIdStart(c)) {
      const id = readIdent();
      const nx = src[i + id.length];
      if ((nx === '"' || nx === "'") && STR_PREFIX.has(id.toLowerCase())) { out += id; i += id.length; copyString(nx, id.toLowerCase().includes('f')); continue; }
      out += mangle ? mangleId(id) : id; i += id.length; continue;
    }
    if (/[0-9]/.test(c)) { // numbers like 1e5 / 0x1F: copy as a unit so letters inside are not read as names
      let j = i; while (j < src.length && /[0-9A-Za-z_.]/.test(src[j])) j++;
      out += src.slice(i, j); i = j; continue;
    }
    out += c; i++;
  }
  return { code: out, changes };
}
const fixCode = src => scanCode(src, { fix: true });
/* The runtime has no zero-argument super(); rewrite super() to super(Class, self) using indentation. */
function fixSuper(src) {
  if (!/\bsuper\(\s*\)/.test(src)) return src;
  const stack = []; // {indent, kind: 'class'|'def', name}
  return src.split('\n').map(line => {
    if (!line.trim() || /^\s*#/.test(line)) return line;
    const ind = line.match(/^\s*/)[0].replace(/\t/g, '    ').length;
    while (stack.length && stack[stack.length - 1].indent >= ind) stack.pop();
    const c = line.match(/^\s*class\s+([A-Za-z_]\w*)/);
    const d = line.match(/^\s*(?:async\s+)?def\s+\w+\s*\(\s*([A-Za-z_]\w*)?/);
    if (/\bsuper\(\s*\)/.test(line)) {
      let cls = null, self = null;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].kind === 'def' && self === null) self = stack[i].name;
        if (stack[i].kind === 'class') { cls = stack[i].name; break; }
      }
      if (cls && self) line = line.replace(/\bsuper\(\s*\)/g, `super(${cls}, ${self})`);
    }
    if (c) stack.push({ indent: ind, kind: 'class', name: c[1] });
    else if (d) stack.push({ indent: ind, kind: 'def', name: d[1] || null });
    return line;
  }).join('\n');
}
const toRunnable = src => fixSuper(scanCode(src, { mangle: true }).code);
const TURTLE_COMPAT = "import turtle as _t\ndef _noop(self, *a, **k):\n    return None\nfor _n in ('shapesize', 'turtlesize'):\n    if not hasattr(_t.Turtle, _n):\n        setattr(_t.Turtle, _n, _noop)\n_S = type(_t.Screen())\nif not hasattr(_S, 'onkeypress'):\n    _S.onkeypress = _S.onkey\n_t._kr = {}\ndef _onkeyrelease(self, fun, key=None):\n    if key is None:\n        return None\n    if fun is None:\n        _t._kr.pop(str(key).lower(), None)\n    else:\n        _t._kr[str(key).lower()] = fun\n_S.onkeyrelease = _onkeyrelease\ndef _mk(n):\n    def f(*a, **k):\n        return getattr(_t.Screen(), n)(*a, **k)\n    return f\nfor _n in ('bgcolor', 'onkey', 'onkeypress', 'onkeyrelease', 'listen', 'onscreenclick', 'done', 'mainloop', 'setup', 'title', 'tracer', 'exitonclick', 'ontimer'):\n    if not hasattr(_t, _n) and hasattr(_S, _n):\n        setattr(_t, _n, _mk(_n))\ntry:\n    _t.Screen().tracer(1)\nexcept Exception:\n    pass\nif not getattr(_t.Turtle, '_fast0', False):\n    _orig_speed = _t.Turtle.speed\n    def _speed(self, *a, **k):\n        r = _orig_speed(self, *a, **k)\n        if a and a[0] == 0:\n            try:\n                _t.Screen().tracer(8)\n            except Exception:\n                pass\n        return r\n    _t.Turtle.speed = _speed\n    _t.Turtle._fast0 = True\nif not getattr(_t.Turtle, '_mlwrite', False):\n    _orig_write = _t.Turtle.write\n    def _write(self, arg, move=False, align='left', font=('Arial', 8, 'normal')):\n        s = str(arg)\n        if '\\n' not in s:\n            return _orig_write(self, s, move, align, font)\n        lines = s.split('\\n')\n        try:\n            size = font[1]\n        except Exception:\n            size = 8\n        x = self.xcor()\n        y = self.ycor()\n        down = self.isdown()\n        self.penup()\n        n = len(lines)\n        for k in range(n):\n            self.goto(x, y + (n - 1 - k) * size * 1.5)\n            _orig_write(self, lines[k], False, align, font)\n        self.goto(x, y)\n        if down:\n            self.pendown()\n    _t.Turtle.write = _write\n    _t.Turtle._mlwrite = True\n_t._ts = {}\n_SHAPES = {\n    'arrow': ((-10, 0), (10, 0), (0, 10)),\n    'square': ((10, -10), (10, 10), (-10, 10), (-10, -10)),\n    'triangle': ((10, -5.77), (0, 11.55), (-10, -5.77)),\n    'classic': ((0, 0), (-5, -9), (0, -7), (5, -9)),\n    'turtle': ((0, 16), (-2, 14), (-1, 10), (-4, 7), (-7, 9), (-9, 8), (-6, 5), (-7, 1), (-5, -3), (-8, -6), (-6, -8), (-4, -5), (0, -7), (4, -5), (6, -8), (8, -6), (5, -3), (7, 1), (6, 5), (9, 8), (7, 9), (4, 7), (1, 10), (2, 14)),\n    'circle': ((10, 0), (9.51, 3.09), (8.09, 5.88), (5.88, 8.09), (3.09, 9.51), (0, 10), (-3.09, 9.51), (-5.88, 8.09), (-8.09, 5.88), (-9.51, 3.09), (-10, 0), (-9.51, -3.09), (-8.09, -5.88), (-5.88, -8.09), (-3.09, -9.51), (0, -10), (3.09, -9.51), (5.88, -8.09), (8.09, -5.88), (9.51, -3.09)),\n}\nif not getattr(_t.Turtle, '_sized', False):\n    _orig_shape = _t.Turtle.shape\n    def _st(self):\n        k = id(self)\n        if k not in _t._ts:\n            _t._ts[k] = {'base': 'classic', 'w': 1, 'l': 1}\n        return _t._ts[k]\n    def _apply(self):\n        st = _st(self)\n        base = st['base']\n        w = st['w']\n        l = st['l']\n        if (w == 1 and l == 1) or base not in _SHAPES:\n            return _orig_shape(self, base)\n        name = '_sz_' + base + '_' + str(w) + '_' + str(l)\n        pts = tuple([(x * w, y * l) for (x, y) in _SHAPES[base]])\n        _t.Screen().register_shape(name, pts)\n        return _orig_shape(self, name)\n    def _shape(self, name=None):\n        if name is None:\n            return _st(self)['base']\n        _st(self)['base'] = name\n        return _apply(self)\n    def _shapesize(self, stretch_wid=None, stretch_len=None, outline=None):\n        st = _st(self)\n        if stretch_wid is None and stretch_len is None:\n            return (st['w'], st['l'], 1)\n        if stretch_len is None:\n            stretch_len = stretch_wid\n        if stretch_wid is None:\n            stretch_wid = stretch_len\n        st['w'] = stretch_wid\n        st['l'] = stretch_len\n        _apply(self)\n    _t.Turtle.shape = _shape\n    _t.Turtle.shapesize = _shapesize\n    _t.Turtle.turtlesize = _shapesize\n    _t.Turtle._sized = True\nif not getattr(_t.Turtle, '_arrow0', False):\n    _orig_init = _t.Turtle.__init__\n    def _init(self, *a, **k):\n        _orig_init(self, *a, **k)\n        try:\n            self.shape('arrow')\n        except Exception:\n            pass\n    _t.Turtle.__init__ = _init\n    _t.Turtle._arrow0 = True\n";
const usesQt = code => /\bPyQt6\b/.test(code);
const isExit = err => /^SystemExit/.test(String(err && err.toString ? err.toString() : err));
const usesTurtle = code => /\b(import\s+turtle|from\s+turtle\s+import)\b/.test(code);
