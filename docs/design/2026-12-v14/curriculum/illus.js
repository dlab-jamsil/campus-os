// =====================================================================
// 상세 창 그림 모음 — 과정과 단계를 한눈에 보여 주는 간단한 그림
// ILLUS.stage[이름]() / ILLUS.course[과정 id]() 는 그림 카드 HTML을 돌려줍니다.
// =====================================================================
(function () {
  // ---------- 공통 도우미 ----------
  var DEFS = '<defs>' +
    '<marker id="ia" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="s-mk"/></marker>' +
    '<marker id="iaa" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="s-mka"/></marker>' +
    '<marker id="iah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="s-mkh"/></marker>' +
    '</defs>';
  function svg(vb, inner) { return '<svg viewBox="' + vb + '" aria-hidden="true">' + DEFS + inner + '</svg>'; }
  function T(x, y, s, cls, txt, anchor, w) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + s + '" class="' + cls + '"' +
      (anchor ? ' text-anchor="' + anchor + '"' : '') + (w ? ' font-weight="' + w + '"' : '') + '>' + txt + '</text>';
  }
  function L(x1, y1, x2, y2, cls, mk) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' + cls + '"' + (mk ? ' marker-end="url(#' + mk + ')"' : '') + '/>';
  }
  function fig(cap, art, wide) {
    return '<figure class="fig' + (wide ? ' wide' : '') + '"><div class="art">' + art + '</div><figcaption>' + cap + '</figcaption></figure>';
  }
  function col() { return '<div class="col">' + Array.prototype.join.call(arguments, '') + '</div>'; }

  var ICONS = {
    file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
    git: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 3.5-11 5.5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.8 0 4.6 2 5 5"/>',
    code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>',
    pitch: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8M7 12l3-3 3 2 4-4"/>',
    question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>',
    db: '<ellipse cx="12" cy="5.5" rx="7" ry="2.5"/><path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>',
    cpu: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
    text: '<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>',
    server: '<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18"/>'
  };
  function I(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[n] + '</svg>'; }
  var ARROW = '<span class="fa" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>';
  function node(icon, title, sub) { return '<div class="fn"><span class="fn-i">' + I(icon) + '</span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function flow(nodes) { return '<div class="flow">' + nodes.join(ARROW) + '</div>'; }

  // 블록코딩: {값} 흰 입력칸, «변수» 주황 둥근칸, [조건] 육각칸
  function inl(t) {
    return t.replace(/\[([^\]]*)\]/g, '<span class="bb">$1</span>')
      .replace(/\{([^}]*)\}/g, '<span class="bi">$1</span>')
      .replace(/«([^»]*)»/g, '<span class="br">$1</span>');
  }
  function blk(b) {
    var st = ' style="--c:var(--b-' + b.c + ')"';
    if (b.body) {
      return '<div class="cb"' + st + '><div class="hd">' + inl(b.t) + '</div><div class="mouth">' + b.body.map(blk).join('') + '</div>' +
        (b.els ? '<div class="hd">아니면</div><div class="mouth">' + b.els.map(blk).join('') + '</div>' : '') + '<div class="ft"></div></div>';
    }
    return '<div class="bk' + (b.hat ? ' hat' : '') + '"' + st + '>' + inl(b.t) + '</div>';
  }
  function stack(list) { return '<div class="stack">' + list.map(blk).join('') + '</div>'; }

  function code(file, lines) {
    return '<div class="code"><div class="win-h"><i></i><i></i><i></i><span>' + file + '</span></div><pre>' + lines.join('\n') + '</pre></div>';
  }
  function K(s) { return '<b class="k">' + s + '</b>'; }
  function S(s) { return '<span class="st">' + s + '</span>'; }
  function N(s) { return '<span class="nu">' + s + '</span>'; }
  function browser(url, inner) {
    return '<div class="brw"><div class="win-h"><i></i><i></i><i></i><span>' + url + '</span></div><div class="brw-b">' + inner + '</div></div>';
  }
  function bars(vals, labels, w, h, cls) {
    var max = Math.max.apply(null, vals), bw = (w - 10) / vals.length, out = '';
    vals.forEach(function (v, i) {
      var bh = Math.round(v / max * (h - 22));
      out += '<rect x="' + (6 + i * bw + 3) + '" y="' + (h - 14 - bh) + '" width="' + (bw - 6) + '" height="' + bh + '" rx="2" class="' + (cls || 's-acc') + '"/>';
      if (labels) out += T(6 + i * bw + bw / 2, h - 3, 9, 's-mut', labels[i], 'middle');
    });
    return svg('0 0 ' + w + ' ' + h, out);
  }

  // ---------- 공통 입문: 기본과정 ----------
  function basic() {
    var blocks = stack([
      { c: 'event', hat: 1, t: '깃발 클릭했을 때' },
      { c: 'motion', t: 'x: {0} y: {0} 로 이동하기' },
      { c: 'looks', t: '{안녕!} 을(를) {2} 초 동안 말하기' },
      { c: 'control', t: '{10} 번 반복하기', body: [
        { c: 'motion', t: '{10} 만큼 움직이기' },
        { c: 'motion', t: '{15} 도 돌기' }
      ] },
      { c: 'sound', t: '{팝} 소리 재생하기' }
    ]);

    var s = 0.5, cx = 150, cy = 110, g = '';
    function X(v) { return cx + v * s; } function Y(v) { return cy - v * s; }
    for (var v = -200; v <= 200; v += 40) if (v) g += L(X(v), Y(180), X(v), Y(-180), 's-grid');
    for (v = -160; v <= 160; v += 40) if (v) g += L(X(-240), Y(v), X(240), Y(v), 's-grid');
    var coord = svg('0 0 300 220', g +
      L(X(-240), cy, X(240), cy, 's-ax', 'ia') + L(cx, Y(-180), cx, Y(180), 's-ax', 'ia') +
      L(X(120), Y(80), X(120), cy, 's-ax s-dash') + L(X(120), Y(80), cx, Y(80), 's-ax s-dash') +
      L(cx, cy, X(120) - 9, Y(80) + 6, 's-accs', 'iaa') +
      '<circle cx="' + X(120) + '" cy="' + Y(80) + '" r="11" class="s-acc"/>' +
      '<circle cx="' + (X(120) - 4) + '" cy="' + (Y(80) - 2) + '" r="2" class="s-bg"/><circle cx="' + (X(120) + 4) + '" cy="' + (Y(80) - 2) + '" r="2" class="s-bg"/>' +
      T(X(120), Y(80) - 18, 11, 's-ink', '(x: 120, y: 80)', 'middle', 700) +
      T(X(120), cy + 14, 10, 's-mut', '120', 'middle') + T(cx - 6, Y(80) + 4, 10, 's-mut', '80', 'end') +
      T(X(240) - 2, cy - 6, 10, 's-mut', 'x', 'end') + T(cx + 6, Y(180) + 8, 10, 's-mut', 'y') +
      T(cx - 4, cy + 13, 9, 's-mut', '0', 'end'));

    function panel(x, inner, label, sub) {
      return '<rect x="' + x + '" y="10" width="88" height="78" rx="6" class="s-surf"/>' + inner +
        T(x + 44, 106, 11, 's-ink', label, 'middle', 700) + T(x + 44, 121, 9.5, 's-mut', sub, 'middle');
    }
    var story = svg('0 0 300 130',
      panel(6, '<circle cx="76" cy="26" r="7" class="s-sun"/>' + L(12, 74, 88, 74, 's-ax') + '<circle cx="32" cy="63" r="10" class="s-acc"/>', '① 시작', '길을 떠나요') +
      L(96, 49, 104, 49, 's-ax', 'ia') +
      panel(106, L(112, 74, 188, 74, 's-ax') + '<circle cx="134" cy="63" r="10" class="s-acc"/>' + '<rect x="160" y="52" width="16" height="22" rx="2" class="s-hot"/>' +
        '<rect x="122" y="22" width="26" height="18" rx="6" class="s-bgs"/>' + T(135, 35, 11, 's-ink', '?', 'middle', 800), '② 사건', '장애물 등장') +
      L(196, 49, 204, 49, 's-ax', 'ia') +
      panel(206, L(212, 74, 288, 74, 's-ax') + '<circle cx="236" cy="52" r="10" class="s-acc"/>' + L(268, 34, 268, 74, 's-ax') + '<path d="M268 34 L284 40 L268 46 z" class="s-hot"/>', '③ 결말', '도착!'));

    return fig('블록코딩 — 위에서 아래로 순서대로 실행', blocks) +
      fig('좌표 — 위치를 숫자로 정하고 움직이기', coord) +
      fig('스토리보드 — 장면을 나눠 이야기 설계', story);
  }

  // ---------- 공통 입문: 중급과정 ----------
  function mid() {
    var blocks = stack([
      { c: 'event', hat: 1, t: '깃발 클릭했을 때' },
      { c: 'var', t: '«점수» 을(를) {0} 로 정하기' },
      { c: 'var', t: '«속도y» 을(를) {12} 로 정하기' },
      { c: 'control', t: '무한 반복하기', body: [
        { c: 'var', t: '«속도y» 을(를) {-1} 만큼 바꾸기' },
        { c: 'motion', t: 'y 좌표를 «속도y» 만큼 바꾸기' },
        { c: 'control', t: '만약 [바닥 에 닿았는가?] 라면', body: [
          { c: 'var', t: '«속도y» 을(를) {0} 로 정하기' }
        ], els: [
          { c: 'motion', t: 'x 좌표를 «속도x» 만큼 바꾸기' }
        ] }
      ] }
    ]);

    var pts = [], dots = '';
    for (var i = 0; i <= 40; i++) { var t = i / 40; pts.push((24 + 252 * t).toFixed(1) + ',' + (172 - 136 * 4 * t * (1 - t)).toFixed(1)); }
    for (i = 0; i <= 10; i++) {
      var tt = i / 10, x = 24 + 252 * tt, y = 172 - 136 * 4 * tt * (1 - tt);
      dots += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (i === 10 ? 7 : 5) + '" class="s-acc" opacity="' + (0.25 + 0.075 * i).toFixed(2) + '"/>';
    }
    var para = svg('0 0 300 200',
      L(10, 180, 290, 180, 's-ax') + '<polyline points="' + pts.join(' ') + '" class="s-faint s-dash"/>' + dots +
      L(24, 160, 66, 160, 's-accs', 'iaa') + T(70, 163, 10, 's-acc', '속도x', '', 700) +
      L(24, 160, 24, 116, 's-accs', 'iaa') + T(30, 114, 10, 's-acc', '속도y', '', 700) +
      T(150, 26, 10.5, 's-ink', '꼭대기: 속도y = 0', 'middle', 700) +
      L(262, 52, 262, 92, 's-hots', 'iah') + T(256, 66, 10, 's-hot', '중력', 'end', 700));

    var ghosts = [[45, 159, .25], [98, 94.5, .45], [151, 73, .7], [204, 94.5, .45], [257, 159, 1]], sq = '';
    ghosts.forEach(function (p) { sq += '<rect x="' + (p[0] - 11) + '" y="' + (p[1] - 11) + '" width="22" height="22" rx="5" class="s-acc" opacity="' + p[2] + '"/>'; });
    var jump = svg('0 0 300 200',
      L(8, 170, 292, 170, 's-ax') + '<rect x="139" y="132" width="24" height="38" rx="3" class="s-hot" opacity=".85"/>' +
      '<path d="M45 159 Q151 -13 257 159" class="s-faint s-dash"/>' + sq +
      L(16, 166, 16, 116, 's-accs', 'iaa') + T(16, 108, 10, 's-acc', '+12', 'middle', 700) +
      T(151, 52, 10.5, 's-ink', '속도y = 0', 'middle', 700) +
      L(286, 116, 286, 166, 's-hots', 'iah') + T(286, 108, 10, 's-hot', '−12', 'middle', 700) +
      T(292, 20, 10, 's-mut', '중력: 매 순간 속도y −1', 'end'));

    return fig('변수 여러 개로 움직임 계산', blocks) +
      fig('포물선 — x는 일정, y는 중력만큼 줄어듦', para) +
      fig('중력 점프 — 장애물을 뛰어넘는 캐릭터', jump);
  }

  // ---------- 공통 입문: 심화과정 ----------
  function adv() {
    var vals = [850, 1250, 430, 2480, 990];
    var list = col('<div class="lmon"><div class="lm-h">점수목록</div><ol>' +
      vals.map(function (v, i) { return '<li><span>' + (i + 1) + '</span><b>' + v + '</b></li>'; }).join('') +
      '</ol><div class="lm-f">길이 5</div></div>',
      stack([{ c: 'list', t: '«점수» 을(를) 점수목록 에 추가하기' }]));

    var nested = stack([
      { c: 'control', t: '«길이» 번 반복하기', body: [
        { c: 'var', t: '«i» 을(를) {1} 로 정하기' },
        { c: 'control', t: '«길이» - {1} 번 반복하기', body: [
          { c: 'control', t: '만약 [«i번째» > «i+1번째»] 라면', body: [
            { c: 'list', t: '«i번째» 와 «i+1번째» 바꾸기' }
          ] },
          { c: 'var', t: '«i» 을(를) {1} 만큼 바꾸기' }
        ] }
      ] }
    ]);

    var sorted = vals.slice().sort(function (a, b) { return a - b; }), b = '';
    function group(arr, x0, hot) {
      var o = '';
      arr.forEach(function (v, i) {
        var h = Math.round(v / 2480 * 100), x = x0 + i * 24;
        o += '<rect x="' + x + '" y="' + (140 - h) + '" width="18" height="' + h + '" rx="2" class="' + (hot && (i === 1 || i === 2) ? 's-hot' : 's-acc') + '"/>' +
          T(x + 9, 136 - h, 8, 's-mut', v, 'middle');
      });
      return o;
    }
    b = L(8, 140, 134, 140, 's-ax') + L(166, 140, 292, 140, 's-ax') + group(vals, 12, true) + group(sorted, 170) +
      L(138, 80, 160, 80, 's-ax', 'ia') +
      T(71, 158, 11, 's-ink', '정렬 전', 'middle', 700) + T(229, 158, 11, 's-ink', '정렬 후', 'middle', 700);
    var sortFig = svg('0 0 300 166', b);

    var game = col('<div class="game"><div class="g-top"><span>SCORE <b>1,250</b></span><span class="best">BEST <b>2,480</b></span></div>' +
      '<div class="g-mid">GAME OVER</div><ol class="g-rank"><li><span>1</span>민준<b>2,480</b></li><li><span>2</span>서연<b>1,250</b></li><li><span>3</span>하준<b>990</b></li></ol></div>',
      stack([{ c: 'control', t: '만약 [«점수» > «bestScore»] 라면', body: [{ c: 'var', t: '«bestScore» 을(를) «점수» 로 정하기' }] }]));

    return fig('리스트 — 점수를 차례로 모으기', list) +
      fig('중첩 반복문 — 두 칸씩 비교해 자리 바꾸기', nested) +
      fig('정렬 — 작은 값부터 순서대로', sortFig) +
      fig('bestScore와 랭킹 화면', game);
  }

  // ---------- 과정별 그림 ----------
  var course = {
    ais1: function () {
      var chat = '<div class="chat">' +
        '<div class="msg me">우리 동네 쓰레기 문제를 알리는 캠페인을 만들고 싶어</div>' +
        '<div class="msg ai">좋아요! 누구에게 알리고 싶은지 먼저 정해 볼까요? 포스터, 짧은 영상, 노래 중에서 골라 보세요.</div>' +
        '<div class="msg me">초등학생 대상으로 포스터랑 30초 영상!</div></div>';
      var tiles = '<div class="tiles">' + [['image', '이미지'], ['music', '음악'], ['video', '영상'], ['text', '글']].map(function (t) {
        return '<div class="tile"><span>' + I(t[0]) + '</span>' + t[1] + '</div>';
      }).join('') + '</div>';
      return fig('AI와 질문·대화로 프로젝트 기획', chat) + fig('생성형 AI로 다양한 미디어 만들기', tiles);
    },
    ais2: function () {
      var page = browser('내아이디.github.io/campaign', '<div class="mini-h">쓰레기 줄이기 캠페인</div><div class="mini-l"></div><div class="mini-l s"></div><div class="mini-btn">참여하기</div>');
      var f = flow([node('file', 'index.html', 'AI가 만든 웹 코드'), node('git', 'GitHub 저장소', '코드 올리고 버전 관리'), '<div class="fn wide-n">' + page + '</div>']);
      var store = '<ul class="kv">' +
        '<li><span>' + I('laptop') + '</span><b>내 기기</b><small>작업 중인 파일</small></li>' +
        '<li><span>' + I('server') + '</span><b>서버</b><small>웹사이트 파일</small></li>' +
        '<li><span>' + I('cloud') + '</span><b>클라우드</b><small>사진·데이터 백업</small></li></ul>';
      return fig('깃허브에 올려 누구나 들어올 수 있는 웹 주소로 공개', f, true) + fig('데이터는 어디에 저장될까?', store);
    },
    pas1: function () {
      // 터틀: 100만큼 가고 170도 돌기를 36번
      var x = 0, y = 0, a = 0, pts = [[0, 0]], i;
      for (i = 0; i < 36; i++) { x += 100 * Math.cos(a * Math.PI / 180); y += 100 * Math.sin(a * Math.PI / 180); a += 170; pts.push([x, y]); }
      var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
      var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
      var sc = 140 / Math.max(maxX - minX, maxY - minY);
      var poly = pts.map(function (p) { return (10 + (p[0] - minX) * sc).toFixed(1) + ',' + (10 + (p[1] - minY) * sc).toFixed(1); }).join(' ');
      var turtle = col('<svg viewBox="0 0 160 160" width="150" height="150" aria-hidden="true"><polyline points="' + poly + '" class="s-accs" stroke-width="1.4" stroke-linejoin="round"/></svg>',
        code('turtle.py', [K('import') + ' turtle ' + K('as') + ' t', K('for') + ' i ' + K('in') + ' range(' + N('36') + '):', '    t.forward(' + N('100') + ')', '    t.left(' + N('170') + ')']));

      var dex = code('item_dex.py', [
        'items = [',
        '    {' + S('"이름"') + ': ' + S('"불꽃검"') + ', ' + S('"공격력"') + ': ' + N('30') + '},',
        '    {' + S('"이름"') + ': ' + S('"얼음방패"') + ', ' + S('"방어력"') + ': ' + N('25') + '},',
        ']',
        'name = input(' + S('"찾을 아이템: "') + ')',
        K('for') + ' item ' + K('in') + ' items:',
        '    ' + K('if') + ' item[' + S('"이름"') + '] == name:',
        '        print(item)'
      ]);

      function mm(x, y, w, txt, hot) {
        return '<rect x="' + (x - w / 2) + '" y="' + (y - 13) + '" width="' + w + '" height="26" rx="13" class="' + (hot ? 's-acc' : 's-surf') + '"/>' +
          T(x, y + 4, 10.5, hot ? 's-bgt' : 's-ink', txt, 'middle', 700);
      }
      var mind = svg('0 0 300 190',
        L(150, 95, 62, 34, 's-ax') + L(150, 95, 238, 34, 's-ax') + L(150, 95, 62, 156, 's-ax') + L(150, 95, 238, 156, 's-ax') +
        '<ellipse cx="150" cy="95" rx="60" ry="22" class="s-lane s-lanes"/>' + T(150, 99, 11.5, 's-ink', '나만의 터틀 그림', 'middle', 800) +
        mm(62, 34, 96, '모양 바꾸기') + mm(238, 34, 96, '색 바꾸기') + mm(62, 156, 96, '새 규칙 넣기') + mm(238, 156, 104, 'AI에게 물어보기', true));

      return fig('터틀 — 반복문으로 패턴 그리기', turtle) +
        fig('아이템 도감 — 리스트·딕셔너리가 필요한 순간', dex) +
        fig('마인드맵 + AI — 작은 아이디어 넓히기', mind);
    },
    pas2: function () {
      var app = browser('localhost:8501', '<div class="mini-h">우리 반 독서 기록</div>' +
        '<div class="slider"><small>월 선택</small><div class="track"><i style="width:18%"></i><b style="left:18%"></b></div><small class="v">3월</small></div>' +
        bars([6, 9, 4, 7, 11], ['민준', '서연', '하준', '지우', '도윤'], 220, 90) + '<div class="mini-btn">기록 추가</div>');
      var desk = '<div class="dsk"><div class="dsk-h"><span>단어장</span><i>–</i><i>□</i><i>×</i></div><div class="dsk-b">' +
        '<div class="dsk-row"><span class="inp">apple</span><span class="inp">사과</span><span class="qbtn">추가</span></div>' +
        '<ul><li>apple · 사과</li><li>river · 강</li><li>brave · 용감한</li></ul>' +
        '<div class="dsk-f"><span class="qbtn ghost">불러오기</span><span class="qbtn">저장</span></div></div></div>';
      var c = code('word_app.py', [
        K('class') + ' Word:',
        '    ' + K('def') + ' __init__(self, en, ko):',
        '        self.en = en',
        '        self.ko = ko',
        '',
        K('with') + ' open(' + S('"words.txt"') + ', ' + S('"a"') + ') ' + K('as') + ' f:',
        '    f.write(w.en + ' + S('","') + ' + w.ko + ' + S('"\\n"') + ')'
      ]);
      return fig('Streamlit — 버튼과 화면이 있는 웹', app) +
        fig('PyQt — 내 컴퓨터에서 실행되는 앱', desk) +
        fig('클래스 + 파일 저장 — 데이터를 관리하는 구조', c);
    },
    pas3: function () {
      var f = flow([node('laptop', '내 컴퓨터', '웹·앱 코드 완성'), node('git', 'GitHub', '코드 기록하고 배포'),
        node('server', '서버', '요청을 받아 응답'), node('globe', '누구나 접속', '링크로 보는 포트폴리오')]);
      // 버스 도착 알림판: 공공 버스 도착정보 API에서 받아 와 보여 주는 학생 작품 예시
      var buses = [
        ['g', '7016', '곧 도착', '1정거장 전', true],
        ['b', '273', '4분', '3정거장 전'],
        ['g', '마포09', '7분', '5정거장 전'],
        ['b', '601', '12분', '8정거장 전']
      ];
      var board = '<div class="bus">' +
        '<div class="bus-h"><b>학원 앞 정류장</b><small>14-123 · 방금 업데이트</small></div>' +
        buses.map(function (r) {
          return '<div class="bus-r"><span class="bus-no ' + r[0] + '">' + r[1] + '</span>' +
            '<span class="bus-t' + (r[4] ? ' soon' : '') + '">' + r[2] + '</span><small>' + r[3] + '</small></div>';
        }).join('') +
        '<div class="bus-api"><span>요청</span> 정류장 14-123 도착 정보? <span class="r">응답</span> 7016 · 1정거장 전 …</div>' +
        '</div>';
      var pf = browser('내아이디.github.io', '<div class="mini-h">민준의 프로젝트</div>' +
        ['버스 도착 알림판', '터틀 아트 갤러리', '단어장 앱'].map(function (t) { return '<div class="pf-row"><span>' + t + '</span><small>보기</small></div>'; }).join(''));
      return fig('내 컴퓨터에서 세상으로 — 퍼블리싱 흐름', f, true) +
        fig('API 활용 — 직접 만든 버스 도착 알림판', board) +
        fig('누구나 링크로 보는 내 포트폴리오', pf);
    },
    m4: function () {
      var robot = svg('0 0 300 200',
        L(10, 172, 290, 172, 's-ax') +
        L(150, 55, 150, 40, 's-ax') + '<circle cx="150" cy="37" r="4" class="s-hot"/>' +
        '<rect x="140" y="55" width="20" height="15" rx="3" class="s-ink"/>' +
        '<rect x="95" y="70" width="110" height="80" rx="12" class="s-lane s-lanes"/>' +
        '<circle cx="127" cy="96" r="12" class="s-bgs"/><circle cx="127" cy="96" r="5" class="s-lanei"/>' +
        '<circle cx="173" cy="96" r="12" class="s-bgs"/><circle cx="173" cy="96" r="5" class="s-lanei"/>' +
        '<circle cx="198" cy="128" r="3" class="s-ink"/>' +
        '<circle cx="118" cy="157" r="14" class="s-ink"/><circle cx="118" cy="157" r="5" class="s-bg"/>' +
        '<circle cx="182" cy="157" r="14" class="s-ink"/><circle cx="182" cy="157" r="5" class="s-bg"/>' +
        L(88, 96, 114, 96, 's-ax') + T(84, 92, 10, 's-ink', '초음파 센서', 'end', 700) + T(84, 105, 9, 's-mut', '거리 재기', 'end') +
        L(161, 60, 206, 46, 's-ax') + T(210, 44, 10, 's-ink', '카메라', '', 700) + T(210, 57, 9, 's-mut', '이미지 인식', '') +
        L(202, 128, 216, 118, 's-ax') + T(220, 114, 10, 's-ink', '마이크', '', 700) + T(220, 127, 9, 's-mut', '음성 명령', '') +
        L(197, 160, 216, 160, 's-ax') + T(220, 158, 10, 's-ink', '모터·바퀴', '', 700) + T(220, 171, 9, 's-mut', '움직이기', ''));
      var f = flow([node('eye', '센서 입력', '손바닥이 보임'), node('cpu', 'AI 판단', '"멈춰" 신호로 인식'), node('gear', '모터 동작', '바퀴 정지')]);
      return fig('센서·카메라·모터가 달린 AI 로봇', robot) + fig('보고 → 판단하고 → 움직이기', f);
    },
    m5: function () {
      return fig('팀 프로젝트로 대회에 나가기까지',
        flow([node('users', '팀 구성', '기획·개발·디자인 역할 나누기'), node('code', '작품 만들기', '실사용자 피드백으로 개선'),
          node('trophy', '대회 출전', '코드페어·청소년 창업경진대회'), node('pitch', '피치 발표', '문제 → 해결 → 성과를 3분 안에')]), true);
    },
    koai1: function () {
      var rows = [['민준', 162, 51, 2], ['서연', 155, 46, 1], ['하준', 170, 60, 2], ['지우', 149, 42, 3], ['도윤', 158, 49, 1]];
      var table = col('<div class="code-line">df = pd.read_csv(' + S('"students.csv"') + ')</div>',
        '<table class="df"><thead><tr><th></th><th>이름</th><th>키</th><th>몸무게</th><th>반</th></tr></thead><tbody>' +
        rows.map(function (r, i) { return '<tr><th>' + i + '</th><td>' + r.join('</td><td>') + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th>평균</th><td></td><td>158.8</td><td>49.6</td><td></td></tr></tfoot></table>');
      var cnt = [2, 5, 9, 12, 8, 4, 1], h = '';
      cnt.forEach(function (c, i) { var bh = c / 12 * 100; h += '<rect x="' + (24 + i * 36) + '" y="' + (150 - bh) + '" width="32" height="' + bh + '" rx="2" class="s-acc" opacity=".85"/>'; });
      var hist = svg('0 0 300 180', L(14, 150, 290, 150, 's-ax') + h +
        L(150, 40, 150, 150, 's-hots s-dash') + T(156, 50, 10, 's-hot', '평균', '', 700) +
        '<line x1="80" y1="24" x2="220" y2="24" class="s-faint" marker-start="url(#ia)" marker-end="url(#ia)"/>' + T(150, 16, 10, 's-mut', '분산 = 퍼진 정도', 'middle') +
        T(42, 166, 9, 's-mut', '145cm', 'middle') + T(150, 166, 9, 's-mut', '158cm', 'middle') + T(258, 166, 9, 's-mut', '172cm', 'middle'));
      var A = [[30, 110], [42, 96], [55, 118], [36, 82], [60, 100], [48, 124]], B = [[100, 40], [112, 56], [92, 30], [118, 34], [104, 68], [126, 50]];
      var G = [[180, 40], [190, 52], [172, 54], [252, 44], [262, 56], [244, 60], [214, 110], [226, 118], [206, 124], [220, 100]], sc = '';
      A.forEach(function (p) { sc += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" class="s-acc"/>'; });
      B.forEach(function (p) { sc += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" class="s-hot"/>'; });
      G.forEach(function (p) { sc += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" class="s-gray"/>'; });
      var sup = svg('0 0 300 170', '<rect x="6" y="8" width="138" height="128" rx="8" class="s-surf"/><rect x="156" y="8" width="138" height="128" rx="8" class="s-surf"/>' +
        L(20, 40, 132, 128, 's-faint s-dash') + sc +
        '<ellipse cx="181" cy="49" rx="20" ry="16" class="s-faint s-dash"/><ellipse cx="253" cy="53" rx="20" ry="16" class="s-faint s-dash"/><ellipse cx="216" cy="113" rx="22" ry="18" class="s-faint s-dash"/>' +
        T(75, 152, 10.5, 's-ink', '지도학습', 'middle', 700) + T(75, 165, 9, 's-mut', '정답(색)이 있는 데이터', 'middle') +
        T(225, 152, 10.5, 's-ink', '비지도학습', 'middle', 700) + T(225, 165, 9, 's-mut', '비슷한 것끼리 묶기', 'middle'));
      var cm = col('<table class="cm"><thead><tr><th></th><th>예측: 합격</th><th>예측: 불합격</th></tr></thead><tbody>' +
        '<tr><th>실제: 합격</th><td class="ok">45</td><td>5</td></tr><tr><th>실제: 불합격</th><td>6</td><td class="ok">44</td></tr></tbody></table>',
        '<div class="metrics"><span>정확도 <b>0.89</b></span><span>정밀도 <b>0.88</b></span><span>재현율 <b>0.90</b></span></div>');
      return fig('pandas로 표 데이터 불러오고 집계하기', table) + fig('평가 지표 — 혼동행렬로 모델 채점하기', cm) + fig('분류와 군집화 — 정답이 있을 때와 없을 때', sup);
    },
    koai2: function () {
      var layers = [[40, 3], [120, 4], [200, 4], [270, 2]], pos = [], e = '', n = '';
      layers.forEach(function (ly) { var a = []; for (var i = 0; i < ly[1]; i++) a.push([ly[0], 90 + (i - (ly[1] - 1) / 2) * 36]); pos.push(a); });
      for (var l = 0; l < pos.length - 1; l++) pos[l].forEach(function (p) { pos[l + 1].forEach(function (q) { e += L(p[0], p[1], q[0], q[1], 's-grid'); }); });
      pos.forEach(function (a, li) { a.forEach(function (p) { n += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="10" class="' + (li === 0 ? 's-lane s-lanes' : li === 3 ? 's-hot' : 's-acc') + '"/>'; }); });
      var nn = svg('0 0 300 190', e + n + T(40, 180, 10, 's-mut', '입력', 'middle') + T(160, 180, 10, 's-mut', '은닉층', 'middle') + T(270, 180, 10, 's-mut', '출력', 'middle'));
      var tr = [], va = [];
      for (var i = 0; i <= 30; i++) { var x = 30 + i * 8.5, t = i / 30; tr.push(x.toFixed(1) + ',' + (30 + 112 * (1 - Math.exp(-4 * t))).toFixed(1)); va.push(x.toFixed(1) + ',' + (30 + 92 * (1 - Math.exp(-5 * t)) - 160 * Math.max(0, t - .45) * Math.max(0, t - .45)).toFixed(1)); }
      var loss = svg('0 0 300 180', L(30, 150, 290, 150, 's-ax', 'ia') + L(30, 150, 30, 14, 's-ax', 'ia') +
        '<polyline points="' + tr.join(' ') + '" class="s-accs"/><polyline points="' + va.join(' ') + '" class="s-hots"/>' +
        L(145, 24, 145, 150, 's-faint s-dash') + T(149, 30, 10, 's-ink', '과적합 시작', '', 700) +
        T(286, 166, 9.5, 's-mut', '학습 횟수', 'end') + T(36, 18, 9.5, 's-mut', '오차', '') +
        '<rect x="222" y="46" width="10" height="3" class="s-acc"/>' + T(236, 50, 9.5, 's-mut', '학습 데이터', '') +
        '<rect x="222" y="62" width="10" height="3" class="s-hot"/>' + T(236, 66, 9.5, 's-mut', '검증 데이터', ''));
      // 어텐션: 각 단어가 다른 단어를 얼마나 참고하는지 (진할수록 많이)
      var tk = ['고양이가', '의자', '위에', '앉았다'];
      var w = [[.9, .2, .1, .5], [.2, .8, .6, .2], [.1, .7, .7, .3], [.8, .3, .4, .6]], at = '';
      tk.forEach(function (t, i) {
        at += T(92, 64 + i * 30, 10, 's-ink', t, 'end', 650) + T(127 + i * 44, 40, 10, 's-ink', t, 'middle', 650);
        w[i].forEach(function (v, j) { at += '<rect x="' + (106 + j * 44) + '" y="' + (48 + i * 30) + '" width="42" height="28" rx="4" class="s-acc" opacity="' + (0.12 + v * 0.83).toFixed(2) + '"/>'; });
      });
      var att = svg('0 0 300 180', at + T(150, 14, 10, 's-mut', '진할수록 그 단어를 많이 참고해요', 'middle') +
        T(150, 176, 9.5, 's-mut', '"앉았다"는 누가? → "고양이가"를 가장 많이 봄', 'middle'));
      return fig('신경망 — 층을 거치며 특징을 학습', nn) + fig('과적합 — 검증 오차가 다시 커지는 지점', loss) + fig('Transformer 어텐션 — 단어끼리 주고받는 관심', att);
    },
    dataproj: function () {
      var f = flow([node('question', '탐구 질문', '급식 잔반은 요일마다 다를까?'), node('db', '데이터 수집', '4주간 잔반량 기록'),
        node('chart', '분석', '요일별 평균 비교'), node('doc', '탐구 보고서', '생기부 세특 연계')]);
      var rep = '<div class="report"><b>탐구 보고서</b><small>급식 잔반은 요일마다 다를까?</small>' +
        bars([32, 28, 41, 25, 37], ['월', '화', '수', '목', '금'], 200, 86) +
        '<div class="mini-l"></div><div class="mini-l"></div><div class="mini-l s"></div></div>';
      return fig('질문에서 보고서까지 — 데이터 탐구 과정', f, true) + fig('탐구 보고서 예시', rep);
    }
  };

  window.ILLUS = { stage: { basic: basic, mid: mid, adv: adv }, course: course };
})();
