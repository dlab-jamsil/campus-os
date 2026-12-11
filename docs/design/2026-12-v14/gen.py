#!/usr/bin/env python3
"""Generate the campus redesign screen catalogue as one static HTML file."""
import sys, html

OUT = sys.argv[1]
E = html.escape

CSS = r"""
<title>캠퍼스 화면 시안</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
/* Layout: a catalogue of real-size screens (1440 desktop, 390 phone), grouped by role; fit-to-width zoom on small viewers. */
:root{
  --g-bg:#eceef1; --g-fg:#14181f; --g-muted:#5f666f; --g-line:#d5d9df; --g-card:#ffffff;
  --rail:#14181f; --rail-raised:#232a34; --rail-ink:#d0d5dc; --rail-muted:#8a929c;
  --brand:#e84420; --brand-strong:#a93419; --brand-soft:#fff4ef;
  --canvas:#f4f5f7; --panel:#ffffff; --soft:#f4f5f7; --ink:#14181f; --muted:#5a6169; --passed:#9aa0a8; --passed-ink:#646b73; --brand-btn:#d03a18;
  --line:#e3e6ea; --line-strong:#c9ced5; --control:#868d97;
  --act-bg:#fdecea; --act:#b42318; --warn-bg:#fff3d1; --warn:#7a5200; --prog-bg:#e7f0fb; --prog:#1b5ca8;
  --done-bg:#e6f5ec; --done:#156b40; --neu-bg:#f0f1f3; --neu:#5f666f;
  --l-common:#0f8b8d; --l-aistudio:#7a5ac8; --l-python:#3f51c8; --l-maker:#2e8b3e; --l-data:#1f78b4;
  --ui: system-ui,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;
}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--g-bg:#0f1216;--g-fg:#e8ebef;--g-muted:#9aa3ad;--g-line:#2a3038;--g-card:#181c22;color-scheme:dark}}
:root[data-theme="dark"]{--g-bg:#0f1216;--g-fg:#e8ebef;--g-muted:#9aa3ad;--g-line:#2a3038;--g-card:#181c22;color-scheme:dark}
body{background:var(--g-bg);color:var(--g-fg);font-family:var(--ui);margin:0}
.cat{padding-block:32px 64px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:flex;flex-direction:column;gap:28px}
.cat-head{max-width:880px;display:flex;flex-direction:column;gap:8px}
.cat-head h1{margin:0;font-size:1.75rem;text-wrap:balance}
.cat-head p{margin:0;color:var(--g-muted);line-height:1.6}
.toc{display:flex;flex-wrap:wrap;gap:8px}
.toc a{color:var(--g-fg);border:1px solid var(--g-line);background:var(--g-card);border-radius:999px;padding:6px 12px;font-size:.8125rem;text-decoration:none}
.toc a:focus-visible{outline:2px solid #2878d8;outline-offset:2px}
.group-title{margin:16px 0 0;font-size:1.25rem}
.shot{display:flex;flex-direction:column;gap:10px;min-width:0}
.shot-cap{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline}
.shot-cap h3{margin:0;font-size:1rem}
.shot-cap p{margin:0;color:var(--g-muted);font-size:.875rem;line-height:1.5;max-width:72ch}
.viewport{overflow-x:auto;min-width:0;border-radius:10px;border:1px solid var(--g-line)}
.fit .viewport>*{zoom:var(--z,1)}
.overlay{width:1440px}
.kcard.sel{outline:2px solid var(--brand);outline-offset:1px}

/* ---------- product UI (always the light product palette) ---------- */
.screen{font-family:var(--ui);color:var(--ink);background:var(--canvas);font-size:14px;line-height:1.5;text-align:left}
.screen *{box-sizing:border-box}
.screen h1,.screen h2,.screen h3,.screen p{margin:0}
.desk{width:1440px;min-height:900px;display:grid;grid-template-columns:232px 1fr}
.phone{width:390px;min-height:844px;display:flex;flex-direction:column}
.rail{background:var(--rail);color:var(--rail-ink);padding:24px 16px 20px;display:flex;flex-direction:column;gap:4px}
.logo{display:flex;gap:10px;align-items:center;padding:0 8px 12px}
.mark{width:36px;height:36px;border-radius:6px;background:var(--brand-btn);color:#fff;display:grid;place-items:center;font-size:12px;letter-spacing:-.3px;font-weight:700}
.logo b{display:block;color:#fff;font-size:14px}.logo small{color:var(--rail-muted);font-size:12px}
.ng{padding-top:10px;display:flex;flex-direction:column;gap:2px}
.ng>span{color:var(--rail-muted);font-size:12px;padding:0 12px 2px}
.ni{display:flex;align-items:center;gap:12px;height:38px;padding:0 12px;border-radius:6px;font-size:14px}

.ni.on{background:var(--rail-raised);color:#fff;font-weight:700}
.rail .grow{flex:1}
.me{border-top:1px solid var(--rail-raised);padding:12px 8px 0;display:flex;gap:10px;align-items:center;font-size:13px}
.me i{width:28px;height:28px;border-radius:50%;background:var(--rail-raised)}
.main{padding:28px 32px 40px;display:flex;flex-direction:column;gap:18px;min-width:0}
.ph{display:flex;align-items:center;gap:12px}
.ph .t{flex:1;display:flex;flex-direction:column;gap:2px}
.ph h1{font-size:24px;line-height:1.35}
.sub{color:var(--muted);font-size:14px}
.cap{font-size:12px;color:var(--muted)}
.row{display:flex;align-items:center;gap:8px}
.row.w{flex-wrap:wrap}
.sp{flex:1}
.col{display:flex;flex-direction:column;gap:12px;min-width:0}
.grid2{display:grid;grid-template-columns:1fr 400px;gap:24px;align-items:start}
.grid2s{display:grid;grid-template-columns:1fr 380px;gap:20px;align-items:start}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:20px;display:flex;flex-direction:column;gap:12px;min-width:0}
.panel.flush{padding:0;gap:0;overflow:hidden}
.ph2{display:flex;align-items:baseline;gap:8px}
.ph2 h2{font-size:20px;line-height:1.35}.ph2 .n{font-size:20px;color:var(--muted);font-weight:700}
.h3{font-size:16px;font-weight:700}
.btn{height:40px;padding:0 16px;border-radius:6px;font:600 14px var(--ui);display:inline-flex;align-items:center;gap:6px;white-space:nowrap;border:1px solid transparent;background:none;color:var(--ink)}
.btn.sm{height:32px;padding:0 10px;font-size:13px}
.btn.primary{background:var(--brand-btn);color:#fff}
.btn.secondary{background:#fff;border-color:var(--control)}
.btn.ink{background:var(--rail);color:#fff}
.btn.danger{background:#fff;border-color:var(--act);color:var(--act)}
.btn.ghost{color:var(--ink)}
.btn.icon{width:32px;padding:0;justify-content:center;height:32px;font-size:16px;color:var(--muted)}
.b{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:2px 8px;font-size:12px;font-weight:600;white-space:nowrap}

.b.act{background:var(--act-bg);color:var(--act)}.b.warn{background:var(--warn-bg);color:var(--warn)}
.b.prog{background:var(--prog-bg);color:var(--prog)}.b.done{background:var(--done-bg);color:var(--done)}.b.neu{background:var(--neu-bg);color:var(--neu)}
.chip{display:inline-flex;align-items:baseline;gap:6px;white-space:nowrap}
.chip b{font-weight:600;font-size:14px}.chip small{color:var(--muted);font-size:12px}
.lane{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--muted);white-space:nowrap}

.bar{display:none}
.c-common{--lc:var(--l-common)}.c-aistudio{--lc:var(--l-aistudio)}.c-python{--lc:var(--l-python)}.c-maker{--lc:var(--l-maker)}.c-data{--lc:var(--l-data)}.c-past{--lc:var(--passed)}
.room{font-size:13px;color:var(--muted);white-space:nowrap;flex:none}
.search{height:40px;border:1px solid var(--control);border-radius:6px;background:#fff;display:flex;align-items:center;padding:0 12px;color:var(--muted);width:280px}
.pill{border-radius:999px;padding:6px 12px;font-size:12px;font-weight:600;border:1px solid var(--line-strong);background:#fff;white-space:nowrap}
.pill.on{background:var(--rail);border-color:var(--rail);color:#fff}
.tabs{display:flex;border-bottom:1px solid var(--line)}
.tab{padding:10px 14px;color:var(--muted);font-size:14px;border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap}
.tab.on{color:var(--ink);font-weight:600;border-color:var(--ink)}
.tbl{width:100%;border-collapse:collapse}
.tbl th{background:var(--soft);font-size:12px;color:var(--muted);font-weight:600;text-align:left;padding:10px 16px}
.tbl td{border-top:1px solid var(--line);padding:10px 16px;vertical-align:middle}
.tbl tr.sel td{background:var(--brand-soft)}
.num{font-variant-numeric:tabular-nums}
.field{display:flex;flex-direction:column;gap:8px;min-width:0}
.field label{font-size:14px;font-weight:600}
.input{min-height:40px;border:1px solid var(--control);border-radius:6px;background:#fff;padding:9px 12px;color:var(--ink)}
.input.ph{color:var(--muted)}
.input.ta{min-height:88px;line-height:1.6}
.hint{font-size:12px;color:var(--muted)}
.err{font-size:12px;color:var(--act)}
.fgrid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.drawer-foot{display:flex;gap:8px;border-top:1px solid var(--line);padding-top:16px;margin-top:4px}
.mode{font-size:12px;font-weight:700;color:var(--prog);background:var(--prog-bg);border-radius:4px;padding:2px 6px}
.rec{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line)}
.rec.pin{border-top:none;background:var(--soft);border-radius:8px;padding:12px 14px}
.rec .body{flex:1;display:flex;flex-direction:column;gap:4px;min-width:0}
.rec p{font-size:16px;line-height:1.6}
.ink-band{background:var(--rail);color:#fff;border-radius:8px;padding:14px 20px;display:flex;gap:16px;align-items:center}
.ink-band small{color:var(--rail-ink);font-size:14px}
.dot{width:12px;height:12px;border-radius:50%;background:var(--brand);flex:none}
.stations{position:relative;display:flex;justify-content:space-between;flex:1;padding:0 8px}
.stations::before{content:"";position:absolute;left:36px;right:36px;top:6px;height:4px;border-radius:2px;background:linear-gradient(90deg,var(--passed) 0 var(--p,20%),var(--ink) var(--p,20%) 100%)}
.st{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;width:56px;font-size:12px;text-align:center}
.st i{width:16px;height:16px;border-radius:50%;background:#fff;border:3px solid var(--ink)}
.st.p i{background:var(--passed);border-color:var(--passed-ink)}.st.p{color:var(--passed-ink)}
.st.c i{width:22px;height:22px;margin-top:-3px;border:5px solid var(--brand)}.st.c{color:var(--brand-strong);font-weight:700}
.fig{display:flex;flex-direction:column}.fig b{font-size:24px;line-height:1.2}.fig small{font-size:12px;color:var(--muted)}
.slot{border-top:1px solid var(--line);padding-top:8px;display:flex;flex-direction:column;gap:6px}
.cls{display:flex;gap:10px;align-items:center;padding:4px 0}
.cls .t{flex:1;display:flex;flex-direction:column}.cls .t b{font-size:14px;font-weight:600}
.overlay{position:relative}
.scrim{position:absolute;inset:0;background:rgba(20,24,31,.42)}
.drawer{position:absolute;top:0;right:0;bottom:0;width:480px;background:#fff;padding:24px;display:flex;flex-direction:column;gap:16px;box-shadow:-8px 0 24px rgba(20,24,31,.12)}
.dialog{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:440px;background:#fff;border-radius:8px;padding:24px;display:flex;flex-direction:column;gap:14px;box-shadow:0 12px 32px rgba(20,24,31,.2)}
.toast{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);background:var(--rail);color:#fff;border-radius:8px;padding:12px 16px;display:flex;gap:16px;align-items:center;font-size:14px}
.toast a{color:#ffb39f;font-weight:700}
.kanban{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;align-items:start}
.kcol{background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:10px}
.kcard{background:#fff;border:1px solid var(--line);border-radius:6px;padding:12px;display:flex;flex-direction:column;gap:6px}
.board{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}
.ccard{background:#fff;border:1px solid var(--line);border-radius:8px;padding:14px;display:flex;flex-direction:column;gap:6px;min-height:132px}
.ccard.sel{outline:2px solid var(--brand);outline-offset:1px}
.ccard.add{border:1px dashed var(--line-strong);align-items:center;justify-content:center;color:var(--muted);min-height:132px}
.lanehead{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px}
.lanehead i{display:none}
.ctbl{border:1px solid var(--line);border-radius:8px;border-collapse:separate;border-spacing:0;overflow:hidden}.ctbl td{padding:10px 14px;font-size:14px}.ctbl td:first-child{width:34%}.ctbl td:nth-child(2){width:26%}
.tag{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 6px 0 10px;border:1px solid var(--line-strong);border-radius:6px;font-size:14px;font-weight:600}.tag small{color:var(--muted);font-weight:400;font-size:12px}.tag i{font-style:normal;color:var(--muted);width:20px;text-align:center}
.stagerow{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:6px;padding:8px 10px;background:#fff}
.stagerow .grip{color:var(--passed-ink);letter-spacing:-2px}
.tog{width:40px;height:24px;border-radius:999px;background:var(--line-strong);position:relative;flex:none}
.tog::after{content:"";position:absolute;width:16px;height:16px;border-radius:50%;background:#fff;top:2px;left:2px}
.tog.on{background:var(--rail)}.tog.on::after{left:18px}
.seg{display:inline-flex;border:1px solid var(--line-strong);border-radius:6px;overflow:hidden}
.seg span{width:56px;height:32px;display:grid;place-items:center;font-size:12px;color:var(--muted);border-left:1px solid var(--line-strong)}
.seg span:first-child{border-left:none}
.seg .s-done{background:var(--done-bg);color:var(--done);font-weight:700}.seg .s-warn{background:var(--warn-bg);color:var(--warn);font-weight:700}.seg .s-neu{background:var(--neu-bg);color:var(--ink);font-weight:700}
.cb{width:20px;height:20px;outline:4px solid transparent;border-radius:4px;border:1.5px solid var(--control);display:inline-grid;place-items:center;font-size:12px;flex:none}
.cb.on{background:var(--rail);border-color:var(--rail);color:#fff}
.bulk{background:var(--rail);color:#fff;border-radius:8px;padding:12px 20px;display:flex;align-items:center;gap:12px}
.pbar{height:8px;border-radius:4px;background:var(--line);overflow:hidden}.pbar i{display:block;height:100%;background:var(--lc,var(--ink))}
.ai{border:1px solid var(--line);border-radius:8px;padding:14px;display:flex;flex-direction:column;gap:8px;background:#fff}
.ai .src{font-size:12px;color:var(--muted)}
.work{border-radius:8px;overflow:hidden;border:1px solid var(--line);background:#fff;display:flex;flex-direction:column}
.thumb{aspect-ratio:4/3;background:repeating-linear-gradient(135deg,#eef0f3 0 10px,#e6e9ed 10px 20px);display:grid;place-items:center;color:var(--muted);font-size:12px;max-width:100%}
.work .meta{padding:10px 12px;display:flex;flex-direction:column;gap:2px}
.ptop{background:var(--rail);color:#fff;padding:16px 20px;display:flex;align-items:center;gap:10px}
.ptop b{font-size:15px}.ptop small{color:var(--rail-ink);font-size:12px;display:block}
.pbody{padding:20px;display:flex;flex-direction:column;gap:16px;flex:1}
.pcard{background:#fff;border:1px solid var(--line);border-radius:8px;padding:16px;display:flex;flex-direction:column;gap:10px}
.pnav{display:grid;grid-template-columns:repeat(5,1fr);border-top:1px solid var(--line);background:#fff}
.pnav span{padding:10px 0 12px;text-align:center;font-size:12px;color:var(--muted)}
.cfr{display:block;width:100%;border:0;background:var(--canvas)}
.pbody.flush{padding:0;gap:0}
.phone{position:relative}
.psheet{z-index:6;position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:12px 12px 0 0;padding:20px 20px 28px;display:flex;flex-direction:column;gap:12px;box-shadow:0 -8px 24px rgba(20,24,31,.16)}
.pscrim{position:absolute;inset:0;background:rgba(20,24,31,.42);z-index:5}
.slots{display:flex;flex-wrap:wrap;gap:6px}
.slot2{height:40px;min-width:68px;padding:0 10px;border:1px solid var(--line-strong);border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;background:#fff}
.slot2.on{background:var(--rail);border-color:var(--rail);color:#fff}
.slot2.off{color:var(--faint,#9aa0a8);background:var(--canvas);border-style:dashed;font-weight:400}
.day{display:grid;grid-template-columns:64px 1fr;gap:10px;align-items:start;padding:10px 0;border-top:1px solid var(--line)}
.day b{font-size:14px;line-height:40px}
.sel{height:44px;border:1px solid var(--line-strong);border-radius:6px;display:flex;align-items:center;padding:0 12px;gap:8px;background:#fff;font-size:14px}
.sel::after{content:"";margin-left:auto;width:8px;height:8px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg) translateY(-3px)}
.pnav span.on{color:var(--ink);font-weight:700;box-shadow:inset 0 2px var(--brand)}
.vstations{display:flex;flex-direction:column;gap:0;position:relative;padding-left:4px}
.vst{display:flex;gap:12px;align-items:flex-start;position:relative;padding-bottom:14px}
.vst::before{content:"";position:absolute;left:7px;top:16px;bottom:0;width:3px;background:var(--ink)}
.vst:last-child::before{display:none}
.vst.p::before{background:var(--passed)}
.vst i{width:17px;height:17px;border-radius:50%;background:#fff;border:3px solid var(--ink);flex:none;position:relative;z-index:1}
.vst.p i{background:var(--passed);border-color:var(--passed-ink)}
.vst.c i{border-color:var(--brand);border-width:5px}
.vst .t{display:flex;flex-direction:column}
.vst.p .t{color:var(--passed-ink)}
.note{border:1px dashed var(--line-strong);border-radius:8px;padding:14px 16px;background:#fff;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.6}
.note b{font-size:14px}
.flow{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;align-items:start}
.flow .step{display:flex;flex-direction:column;gap:10px}
.flow .step>span{font-size:12px;font-weight:700;color:var(--muted)}
.keyline{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:8px 10px;overflow-wrap:anywhere}
.typing{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:22px;line-height:1.8;letter-spacing:.02em}
.typing .ok{color:var(--done)}.typing .cur{background:var(--brand-soft);border-bottom:2px solid var(--brand)}
.col>.chip,.col>.lane,.col>.b,.panel>.b,.panel>.chip,.pcard>.b,.meta>.b{align-self:flex-start}
.b{flex-shrink:0;line-height:18px}
.panel>*,.slot>*,.col>*,.pbody>*,.pcard>*{flex-shrink:0}
.link{display:flex;align-items:center;gap:8px;font-size:13px;min-width:0}
.link .k{font-size:12px;color:var(--muted);flex:none}
.link .u{color:var(--prog);overflow-wrap:anywhere;flex:1;min-width:0}
.play{position:relative;display:grid;place-items:end start;padding:8px 10px}.play::after{content:"▶";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:44px;height:44px;border-radius:50%;background:rgba(20,24,31,.78);color:#fff;display:grid;place-items:center;font-size:16px}
.drop{border:1px dashed var(--control);border-radius:8px;padding:14px;display:flex;gap:12px;align-items:center;background:var(--soft)}
.mini{display:flex;gap:3px;align-items:center}.mini i{width:16px;height:8px;border-radius:2px;background:var(--line)}.mini i.p{background:var(--passed)}.mini i.c{background:var(--brand)}.mini i.h{background:var(--warn-bg);box-shadow:inset 0 0 0 1px var(--warn)}.mini i.x{background:none;box-shadow:inset 0 0 0 1px var(--line-strong)}
.wk{display:inline-flex;gap:3px}.wk i{width:22px;height:22px;border-radius:4px;display:grid;place-items:center;font-style:normal;font-size:12px;font-weight:700}.wk .o{background:var(--done-bg);color:var(--done)}.wk .x{background:var(--act);color:#fff}.wk .l{background:var(--warn-bg);color:var(--warn)}.wk .n{box-shadow:inset 0 0 0 1px var(--line)}
.gap{display:inline-block;width:10px}
.kv{display:grid;grid-template-columns:120px 1fr;gap:8px 12px;font-size:14px}.kv dt{color:var(--muted)}.kv dd{margin:0}
@media (prefers-reduced-motion: reduce){*{scroll-behavior:auto}}
</style>
"""

# ---------- helpers ----------
NAV = {"dashboard":"대시보드","schedule":"시간표","attendance":"출결","operations":"운영기록","messages":"문자 발송",
       "students":"재원생 관리","counseling":"상담 관리","feedback":"학기 피드백",
       "curriculum":"커리큘럼","lessons":"교안/자료","certifications":"자격증","testing":"진단 테스트",
       "typing":"타자 연습","contests":"대회 참가","instructors":"강사 관리","accounts":"계정·링크 관리",
       "mywork":"포트폴리오","path":"커리큘럼"}
ROLES = {
 "admin":("관리자 · 데스크",[("오늘",["dashboard","schedule","attendance","operations","messages"]),("학생",["students","counseling","feedback"]),("학습",["curriculum","lessons","certifications","testing","contests"]),("설정",["instructors","accounts"])]),
 "teacher":("강사",[("오늘",["dashboard","schedule","attendance","operations"]),("학생",["students","feedback"]),("학습",["curriculum","lessons","testing"])]),
 "student":("학생",[("학습",["dashboard","path","lessons","testing"]),("활동",["mywork","typing","contests","certifications"])]),
}
def rail(role, cur):
    who, groups = ROLES[role]
    acct = {"admin":"관리자 계정","teacher":"이강사","student":"서지우"}[role]
    s = f'<aside class="rail"><div class="logo"><span class="mark">LOGO</span><div><b>예시 학원</b><small>{who}</small></div></div>'
    for g, items in groups:
        s += f'<div class="ng"><span>{g}</span>'
        for i in items:
            s += f'<div class="ni{" on" if i==cur else ""}">{NAV[i]}</div>'
        s += '</div>'
    s += f'<div class="grow"></div><div class="me"><i></i>{acct}</div></aside>'
    return s
def btn(t, v="secondary", sm=False): return f'<span class="btn {v}{" sm" if sm else ""}">{t}</span>'
def b(t, tone): return f'<span class="b {tone}">{t.replace(" · ", ", ")}</span>'
def chip(n, g): return f'<span class="chip"><b>{n}</b><small>{g}</small></span>'
def lane(k, t):
    a, _, z = t.partition(" · ")
    return f'<span class="lane c-{k}"><span style="color:var(--ink)">{a}</span>{f"<span>{z}</span>" if z else ""}</span>'
def room(n): return f'<span class="room">{n}강의실</span>'
def ph(title, sub, actions=""): return f'<div class="ph"><div class="t"><h1>{title}</h1><span class="sub">{sub}</span></div>{actions}</div>'
def panel(title, n=None, meta="", body="", cls=""):
    head = f'<div class="ph2"><h2>{title}</h2>' + (f'<span class="n">{n}</span>' if n is not None else "") + (f'<span class="sp"></span><span class="cap">{meta}</span>' if meta else "") + '</div>'
    return f'<section class="panel {cls}">{head}{body}</section>'
def tabs(items, on): return '<div class="tabs">' + "".join(f'<span class="tab{" on" if i==on else ""}">{t}</span>' for i,t in enumerate(items)) + '</div>'
def pills(items, on=0): return '<div class="row w">' + "".join(f'<span class="pill{" on" if i==on else ""}">{t}</span>' for i,t in enumerate(items)) + '</div>'
def field(label, val, ph=False, hint="", ta=False):
    return f'<div class="field"><label>{label}</label><div class="input{" ph" if ph else ""}{" ta" if ta else ""}">{val}</div>' + (f'<span class="hint">{hint}</span>' if hint else "") + '</div>'
def desk(role, cur, inner, extra=""):
    return f'<div class="screen desk{extra}">{rail(role,cur)}<main class="main">{inner}</main></div>'

SCREENS = []  # (group, id, title, caption, html)
def add(group, sid, title, cap, h): SCREENS.append((group, sid, title, cap, h))

# ================= 패턴 =================
flow = '<div class="screen desk" style="grid-template-columns:1fr"><main class="main">'
flow += ph("편집 경로","모든 관리 화면에 같은 순서를 씁니다")
flow += '<div class="flow">'
flow += '<div class="step"><span>1 · 목록</span><div class="panel"><div class="row"><b class="h3">재원생</b><span class="sp"></span>'+btn("학생 등록","primary",True)+'</div><div class="hint">추가 버튼은 항상 머리 오른쪽 같은 자리</div><table class="tbl"><tr><td>'+chip("서지우","초5")+'</td><td>'+b("재원","neu")+'</td></tr><tr class="sel"><td>'+chip("박도윤","중1")+'</td><td>'+b("재원","neu")+'</td></tr><tr><td>'+chip("이하린","초6")+'</td><td>'+b("휴원","warn")+'</td></tr></table><div class="hint">행 전체를 누르면 오른쪽 패널이 열림. 자주 바꾸는 값(출결·상태)은 목록에서 바로 바꿈</div></div></div>'
flow += '<div class="step"><span>2 · 읽기 패널</span><div class="panel"><div class="row"><b class="h3">박도윤</b><span class="sp"></span>'+btn("편집","secondary",True)+'<span class="btn icon">⋯</span></div><div class="cap">중1 · AI Studio 2 · 이강사</div><div class="hint">편집은 같은 자리에서. ⋯ 안에 복제·보관·삭제</div></div></div>'
flow += '<div class="step"><span>3 · 같은 패널에서 편집</span><div class="panel"><div class="row"><b class="h3">박도윤</b></div>'+field("학년","중1")+field("보호자 번호","010-0000-7710")+'<div class="drawer-foot">'+btn("저장","ink",True)+btn("취소","ghost",True)+'</div><div class="hint">편집 폼에는 상태를 두지 않음. 휴원·퇴원은 별도 버튼. 저장 성공은 응답 뒤에 알림. 실패하면 입력을 그대로 둠</div></div></div>'
flow += '<div class="step"><span>4 · 상태 변경 확인</span><div class="panel"><b class="h3">퇴원 처리</b><p class="sub">시간표·출결 대상에서 빠집니다. 기록은 모두 남습니다.</p><div class="row">'+btn("퇴원 처리","ink",True)+btn("취소","ghost",True)+'</div><div class="hint">무엇이 바뀌고 무엇이 남는지 먼저 보여 줌</div></div></div>'
flow += '</div><div class="flow" style="grid-template-columns:1fr 1fr 1fr">'
flow += '<div class="note"><b>빈 상태에는 만드는 길</b>“등록된 과정이 없습니다”만 쓰지 않고 바로 옆에 [첫 과정 추가]를 둡니다.</div>'
flow += '<div class="note"><b>상태 변경은 삭제가 아님</b>퇴원·휴원·보관은 목록에서 빠질 뿐 기록은 그대로입니다. 삭제는 기록이 하나도 없는 항목만, 이름을 입력해 확인합니다.</div>'
flow += '<div class="note"><b>여러 개 한 번에</b>체크하면 아래 먹색 바에 일괄 작업이 뜹니다. 출결·학생 배치·문자에 공통.</div>'
flow += '</div></main></div>'
add("공통","pattern","편집 경로 패턴","모든 관리 화면에 같은 순서로 적용합니다: 목록 → 읽기 패널 → 같은 자리 편집 → 영향 범위를 보여 주는 확인.",flow)

rt = '<section class="panel flush"><table class="tbl"><tr><th>도구</th><th>포트폴리오에서</th><th>방법</th><th>학생이 할 일</th></tr>'
for tool,how,way,todo,tn in [
 ("스크래치","바로 실행","공유 프로젝트를 스크래치 플레이어로 띄움","프로젝트 공유 후 주소 붙여 넣기","done"),
 ("엔트리","바로 실행","엔트리 작품 페이지를 띄움 (임베드 지원 확인 필요)","작품 공개 후 주소 붙여 넣기","done"),
 ("turtle","바로 실행","브라우저 안 파이썬(Pyodide)으로 실행","GitHub 저장소 · main.py","done"),
 ("pygame","바로 실행 (빌드 필요)","pygbag으로 웹 빌드해 GitHub Pages에 올림","강사와 함께 웹 빌드 · 안 되면 영상","warn"),
 ("Streamlit · AI 웹","배포 주소 열기","Streamlit Community Cloud 등 배포 주소. API 키는 학원 키로 배포","배포 주소 + GitHub","warn"),
 ("tkinter · PyQt","영상","브라우저에서 실행 불가","실행 화면 녹화 영상","neu"),
]:
    rt += f'<tr><td><b>{tool}</b></td><td>{b(how,tn)}</td><td>{way}</td><td class="cap">{todo}</td></tr>'
rt += '</table></section>'
rt += '<div class="flow" style="grid-template-columns:1fr 1fr 1fr"><div class="note"><b>실행은 별도 도메인에서</b>학생 코드는 LMS와 다른 도메인의 격리된 iframe에서만 돌립니다. 학부모 링크 키·로그인 정보에 닿지 않게.</div><div class="note"><b>영상은 언제나 가능</b>실행이 되는 도구도 영상을 함께 붙일 수 있습니다. 실행이 깨지면 영상으로 대신 보여 줍니다.</div><div class="note"><b>AI 웹의 API 키</b>학생 개인 키를 코드에 넣지 않습니다. 공개 배포는 학원 키와 사용량 제한을 건 뒤에만.</div></div>'
add("공통","run-spec","프로젝트 실행 방식","학부모·강사가 포트폴리오에서 작품을 직접 실행해 볼 수 있는 범위. 안 되는 도구는 영상으로 받습니다.",'<div class="screen desk" style="grid-template-columns:1fr;min-height:auto"><main class="main">'+ph("프로젝트 실행 방식","도구별로 포트폴리오에서 보이는 방식")+rt+'</main></div>')


# ================= 관리자 =================
# 운영 홈
st = '<div class="stations c-python" style="--p:20%;--lc:var(--ink)">' + "".join(f'<div class="st{" p" if i<3 else " c" if i==3 else ""}"><i></i>{i}주</div>' for i in range(1,12)) + '</div>'
band = f'<section class="panel" style="flex-direction:row;align-items:center;gap:32px;padding:16px 24px"><div class="fig"><small>2026 겨울학기</small><b>3주차 <span class="sub">/ 11주</span></b></div>{st}<div class="row" style="gap:24px"><div class="fig"><b class="num">31/53</b><small>출결 확인</small></div><div class="fig"><b style="color:var(--act)">6</b><small>미도착·지각</small></div><div class="fig"><b>2</b><small>이번 주 보강</small></div></div></section>'
contacts = ""
for n,g,k,c,s,tone,gd in [("서지우","초5","python","Python AI Studio 1","미도착","act","어머니 010-••••-2381"),("박도윤","중1","aistudio","AI Studio 2","미도착","act","아버지 010-••••-7710"),("이하린","초6","common","공통 입문 · 중급","12분 지각","warn","어머니 010-••••-0952"),("정민준","고1","data","Python Data KOAI 1","미도착","act","보호자 이름 미확인")]:
    contacts += f'<div class="row" style="border-top:1px solid var(--line);padding-top:10px"><div class="col" style="gap:4px;width:200px">{chip(n,g)}{lane(k,c)}</div>{b(s,tone)}<span class="sp" style="{ "color:var(--muted)" if "미확인" in gd else ""}">{gd}</span>{btn("번호 보기","ghost",True)}{btn("연락 완료","secondary",True)}</div>'
shared = '<div class="row" style="align-items:flex-end"><div class="input ph ta" style="flex:1">@이름으로 전달…</div>'+btn("공유","ink")+'</div>'
shared += f'<div class="rec pin"><div class="body"><div class="row">{b("확인 필요","act")}<span class="cap">강사 전달 · 오후 1:42 · 김강사 → 데스크</span></div><p>정민준 보호자: 오늘 15시 수업 20분 늦게 도착한다고 연락 왔습니다.</p></div>{btn("확인","secondary",True)}</div>'
shared += f'<div class="rec"><div class="body"><span class="cap">시설 · 오전 9:58</span><p>3강의실 프로젝터 교체 완료.</p></div><span class="btn icon">⋯</span></div>'
tt = ""
for time,state,tone,cl,past in [("10:00","종료","neu",[],True),("13:00","수업 중","prog",[("aistudio","AI Studio 2","이강사 · 4/5",2),("python","Python AI Studio 1","최강사 · 2/2",3),("common","공통 입문 · 기본","박강사 · 1/2",1)],False),("15:00","예정","neu",[("data","Python Data KOAI 1","김강사 · 0/4",3),("python","Python AI Studio 2","최강사 · 0/3",1),("maker","M4 하드웨어·AI 로봇","이강사 · 0/6",2)],False)]:
    tt += f'<div class="slot"><div class="row"><b class="h3" style="color:{"var(--passed-ink)" if past else "var(--ink)"}">{time}</b>{b(state,tone)}</div>'
    if past: tt += '<span class="cap" style="color:var(--passed-ink)">수업 2개 · 출결 모두 확인</span>'
    for k,n,m,r in cl: tt += f'<div class="cls"><span class="bar c-{k}" style="height:32px"></span><div class="t"><b>{n}</b><span class="cap">{m}</span></div>{room(r)}</div>'
    tt += '</div>'
changes = "".join(f'<div class="row" style="padding:4px 0"><b style="width:64px">{d}</b>{b(l,t)}<span>{x}</span></div>' for d,l,t,x in [("12/6 토","보강","prog","AI Studio 2 · 14:00 · 2강의실"),("12/9 화","휴강","neu","Python AI Studio 1 · 강사 사정")])
changes += '<div class="row"><span class="sp"></span>'+btn("보강·휴강 추가","secondary",True)+'</div>'
inner = ph("대시보드","12월 5일 토요일 · 2026 겨울학기 3주차",'<span class="search">학생·반 검색…&nbsp;⌘K</span>'+btn("문자 발송"))+band
inner += f'<div class="grid2"><div class="col" style="gap:20px"><div class="ink-band"><div class="col" style="gap:2px;flex:1"><b style="font-size:16px">다음 수업 15:00 · 12분 뒤</b><small>수업 3개 · 도착 9/14명</small></div>{btn("출결 열기")}</div>'
inner += panel("연락할 학생",4,"13:00·15:00 수업 기준",contacts) + panel("오늘 공유된 내용",None,"",shared) + '</div>'
inner += '<div class="col" style="gap:20px">' + panel("오늘 시간표",None,"수업 14개",tt) + panel("이번 주 일정 변경",None,"",changes) + '</div></div>'
add("관리자·데스크","a-home","대시보드","연락할 학생 → 오늘 공유된 내용 → 일정 변경 순서. 반 이름은 새 커리큘럼 과정명과 트랙 색을 씁니다.",desk("admin","dashboard",inner))

# 시간표 + 수업 편집
grid = '<section class="panel flush"><table class="tbl"><tr><th style="width:88px">시간</th>' + "".join(f'<th>{r}강의실</th>' for r in (1,2,3)) + '</tr>'
data = [("10:00","종료",[("common","공통 입문 · 기본","박강사",6),None,("python","Python AI Studio 1","김강사",5)]),("13:00","지금",[("common","공통 입문 · 중급","박강사",2),("aistudio","AI Studio 2","이강사",5),("python","Python AI Studio 2","최강사",2)]),("15:00","예정",[("python","Python AI Studio 1","최강사",3),("maker","M4 하드웨어·AI 로봇","이강사",6),("data","Python Data KOAI 1","김강사",4)]),("17:00","예정",[("aistudio","AI Studio 1","박강사",5),None,("data","Python Data KOAI 2","김강사",3)])]
for t,s,cells in data:
    now = s=="지금"; past = s=="종료"
    grid += f'<tr><td style="{ "box-shadow:inset 0 2px var(--brand);" if now else ""}"><b style="color:{"var(--brand-strong)" if now else "var(--passed-ink)" if past else "var(--ink)"}">{t}</b><div class="cap">{s}</div></td>'
    for c in cells:
        sty = "box-shadow:inset 0 2px var(--brand);" if now else ""
        if not c: grid += f'<td style="{sty}"></td>'; continue
        k,n,tch,cnt = c; sel = (n=="AI Studio 2")
        grid += f'<td style="{sty}"><div class="row" style="border:{"2px solid var(--brand)" if sel else "1px solid var(--line)"};border-radius:6px;padding:8px 10px;background:{"var(--soft)" if past else "#fff"}"><span class="bar c-{"past" if past else k}" style="height:40px"></span><div class="col" style="gap:0"><b style="color:{"var(--passed-ink)" if past else "var(--ink)"}">{n}</b><span class="cap">{tch} · 학생 {cnt}명</span></div></div></td>'
    grid += '</tr>'
grid += '</table></section>'
edit = '<section class="panel" style="gap:14px"><div class="row"><b class="h3">수업 편집</b><span class="sp"></span><span class="btn icon">×</span></div>'
edit += field("커리큘럼 과정",'<span class="lane c-aistudio">AI Studio 2</span>')
edit += '<div class="fgrid">'+field("요일·시간","토 13:00–14:50")+field("강의실","2강의실")+'</div>'
edit += field("담당 강사","이강사")
edit += '<div class="field"><label>학생 5명</label><div class="row w">'+"".join(f'<span class="tag">{n} <small>{g}</small><i>×</i></span>' for n,g in [("박도윤","중1"),("한유진","중2"),("오시우","초6"),("윤채원","중1"),("강지호","초6")])+'<span class="btn sm secondary">+ 학생 추가</span></div></div>'
edit += '<div class="field"><label>적용 범위</label>'+pills(["이번 주만","학기 끝까지"],1)+'<span class="hint">보강·휴강은 이번 주만 적용됩니다</span></div>'
edit += '<div class="drawer-foot">'+btn("저장","ink")+btn("취소","ghost")+'<span class="sp"></span>'+btn("수업 삭제","danger")+'</div></section>'
inner = ph("시간표","2026 겨울학기 · 3주차 (12/1–12/6)",btn("학기 관리")+btn("수업 추가","primary"))
inner += tabs(["평일","토요일","강사별","보강·휴강"],1) + f'<div class="grid2s">{grid}{edit}</div>'
add("관리자·데스크","a-schedule","시간표 · 수업 편집","칸을 누르면 오른쪽에서 바로 편집합니다. 빈 강의실 칸에서 수업을 추가하고, 반복 수업은 적용 범위를 고릅니다.",desk("admin","schedule",inner))

# 출결
def seg(sel):
    m={"출석":"s-done","지각":"s-warn","결석":"","미확인":"s-neu"}
    return '<span class="seg">'+"".join(f'<span class="{m[o] if o==sel else ""}">{o}</span>' for o in ["출석","지각","결석","미확인"])+'</span>'
att = ""
for k,cname,tch,r,arr,rows in [("data","Python Data KOAI 1","김강사",3,"도착 3/4",[("정민준","고1","미확인","—","미발송",False),("임서연","고2","출석","14:52","보냄 14:52",False),("조현우","중3","출석","14:55","보냄 14:55",False),("한유진","중2","휴원","—","—",False)]),("maker","M4 하드웨어·AI 로봇","이강사",2,"도착 4/7",[("서지우","초5","미확인","—","미발송",True),("이하린","초6","지각","15:12","보냄 15:12",True),("남궁율","중1","미확인","—","미발송",True),("송다은","초6","출석","14:50","보냄 14:50",False)])]:
    att += f'<section class="panel flush"><div class="row" style="padding:14px 20px;background:var(--soft);gap:12px"><span class="cb"></span><span class="bar c-{k}" style="height:28px"></span><div class="col" style="gap:0"><b class="h3">{cname}</b><span class="cap">{tch} · 15:00–16:50</span></div>{room(r)}{b(arr,"warn")}<span class="sp"></span>{btn("남은 학생 모두 출석","secondary",True)}</div><table class="tbl"><tr><th style="width:40px"></th><th>학생</th><th>출결</th><th>도착</th><th>보호자 문자</th><th></th></tr>'
    for n,g,s,t,sms,sel in rows:
        if s=='휴원':
            att += f'<tr><td></td><td>{chip(n,g)}</td><td colspan="3"><span class="cap">휴원 중 · 2/7 복귀 · 출결 대상 아님</span></td><td></td></tr>'; continue
        att += f'<tr{" class=sel" if sel else ""}><td><span class="cb{" on" if sel else ""}">{"✓" if sel else ""}</span></td><td>{chip(n,g)}</td><td>{seg(s)}</td><td class="num" style="color:{"var(--passed-ink)" if t=="—" else "var(--ink)"}">{t}</td><td>{b("미발송","neu") if sms=="미발송" else f"<span class=cap>{sms}</span>"}</td><td style="text-align:right">{btn("보호자 연락","ghost",True) if s=="미확인" else ""}</td></tr>'
    att += '</table></section>'
inner = ph("출결","12월 5일 토요일 · 수업 14개 · 학생 53명",btn("날짜 바꾸기")+btn("키오스크 열기"))
inner += tabs(["10:00 · 완료","13:00 · 수업 중","15:00 · 9/14","17:00 · 0/11"],2)
inner += '<div class="row">'+pills(["전체 14","미도착 5","지각 2","문자 미발송 3"])+'</div>' + att
inner += '<div class="bulk"><b>3명 선택됨 · M4 하드웨어·AI 로봇</b><span class="sp"></span>'+btn("출석으로")+btn("지각으로")+btn("결석으로")+btn("보호자 문자 보내기","primary")+'</div>'
add("관리자·데스크","a-attendance","출결","수업별로 묶고, 상태는 목록에서 바로 바꿉니다. 체크하면 아래 바에서 한꺼번에 처리합니다.",desk("admin","attendance",inner))

# 운영기록
recs = f'<div class="rec pin"><div class="body"><div class="row">{b("확인 필요","act")}<span class="cap">보호자 연락 · 12/5 오후 1:42 · 김강사 → 데스크</span></div><p>정민준 보호자: 오늘 15시 수업 20분 늦게 도착한다고 연락 왔습니다.</p><div class="row">{chip("정민준","고1")}</div></div>{btn("확인","secondary",True)}<span class="btn icon">⋯</span></div>'
recs += '<div class="rec" style="background:var(--soft);border-radius:8px;padding:14px;border-top:none;flex-direction:column;gap:10px"><div class="row"><span class="cap">수업 메모 · 12/5 오전 11:20 · 이강사</span></div><div class="input ta">AI Studio 2 다음 주 노트북 지참 안내 부탁드립니다. 보호자 문자는 데스크에서 보냅니다.</div><div class="row">'+pills(["수업 메모","보강 요청","보호자 연락","시설","일반"],0)+'<span class="sp"></span>'+btn("저장","ink",True)+btn("취소","ghost",True)+btn("삭제","danger",True)+'</div></div>'
for m,t in [("시설 · 12/5 오전 9:58 · 데스크","3강의실 프로젝터 교체 완료."),("보호자 연락 · 12/5 오전 9:30 · 데스크","서지우 12/12 결석 예정 (가족 행사)."),("보강 요청 · 12/4 오후 6:10 · 최강사","Python AI Studio 1 12/9 휴강분 보강 날짜 잡아 주세요.")]:
    recs += f'<div class="rec"><div class="body"><span class="cap">{m}</span><p>{t}</p></div><span class="btn icon">⋯</span></div>'
filt = '<section class="panel" style="gap:16px"><b class="h3">찾기</b>'+field("날짜","12월 5일 (오늘)")+'<div class="field"><label>유형</label>'+pills(["전체","확인 필요","수업 메모","보강 요청","보호자 연락","시설","휴강"],0)+'</div>'+field("학생","학생 이름…",ph=True)+field("작성자","전체")+'</section>'
inner = ph("운영기록","12월 5일 · 기록 9건 · 확인 대기 1건",btn("어제")+btn("오늘","ink"))
inner += f'<div class="grid2s" style="grid-template-columns:1fr 340px"><section class="panel"><div class="row" style="align-items:flex-end"><div class="input ph ta" style="flex:1">@이름으로 전달, #이름으로 학생 연결…</div>{btn("공유","ink")}</div>{recs}</section>{filt}</div>'
add("관리자·데스크","a-operations","운영기록","기록을 쓴 그 자리에서 고치고 지웁니다. 유형·학생 연결도 편집 중에 바꿀 수 있습니다.",desk("admin","operations",inner))

# 문자 발송
rcpt = '<section class="panel"><b class="h3">받는 보호자 3명</b>'+field("학생·반으로 추가","이름 또는 반",ph=True)+'<div class="col" style="gap:8px">'
for n,g,p in [("서지우","초5","어머니 010-••••-2381"),("남궁율","중1","아버지 010-••••-5512"),("정민준","고1","보호자 번호 없음")]:
    rcpt += f'<div class="row">{chip(n,g)}<span class="cap" style="flex:1;color:{"var(--act)" if "없음" in p else "var(--muted)"}">{p}</span><span class="btn icon">×</span></div>'
rcpt += '</div><div class="hint">번호가 없는 1명은 보내지 않습니다. 학생 패널에서 번호를 추가할 수 있습니다.</div></section>'
comp = '<section class="panel"><div class="row"><b class="h3">내용</b><span class="sp"></span>'+btn("템플릿 관리","ghost",True)+'</div>'+'<div class="field"><label>템플릿</label>'+pills(["미도착 안내","보강 안내","휴강 안내","직접 쓰기"],0)+'</div>'
comp += '<div class="input ta" style="min-height:140px">[예시 학원] {학생} 학생이 15:00 수업에 아직 도착하지 않았습니다. 늦거나 결석하면 학원으로 알려 주세요.</div><div class="row"><span class="cap">74자 · 단문</span><span class="sp"></span>'+btn("미리 보기","secondary")+btn("2명에게 보내기","primary")+'</div></section>'
hist = '<section class="panel flush"><div style="padding:16px 20px"><b class="h3">발송 기록</b></div><table class="tbl"><tr><th>시각</th><th>내용</th><th>결과</th></tr>'
for t,c,r,tone in [("15:12","미도착 안내 · 3명","성공 3","done"),("13:05","미도착 안내 · 2명","실패 1","act"),("어제","보강 안내 · 6명","성공 6","done")]:
    hist += f'<tr><td class="num">{t}</td><td>{c}</td><td>{b(r,tone)}</td></tr>'
hist += '</table><div style="padding:12px 20px" class="row"><span class="cap">실패 건은 눌러서 다시 보낼 수 있습니다</span></div></section>'
inner = ph("문자 발송","오늘 11건 발송 · 실패 1건","") + f'<div style="display:grid;grid-template-columns:320px 1fr 360px;gap:20px;align-items:start">{rcpt}{comp}{hist}</div>'
add("관리자·데스크","a-messages","문자 발송","받는 사람 → 내용 → 기록이 한 화면에 있습니다. 템플릿은 [템플릿 관리]에서 추가·수정·삭제합니다.",desk("admin","messages",inner))

# 재원생 목록 + 읽기 패널
def stud_table(sel_idx=0):
    t = '<section class="panel flush"><table class="tbl"><tr><th>학생</th><th>과정</th><th>담당</th><th>최근 4주</th><th>상태</th></tr>'
    rows=[("서지우","초5","python","Python AI Studio 1 · 기본기","김강사","●●○○","결석 2회 연속","act"),("박도윤","중1","aistudio","AI Studio 2","이강사","●●●○",None,None),("이하린","초6","common","공통 입문 · 중급","박강사","◐●◐●",None,None),("정민준","고1","data","Python Data KOAI 1","김강사","●●●●","보호자 이름 미확인","warn"),("최서아","초4","common","공통 입문 · 기본","박강사","●◐●●",None,None),("한유진","중2","aistudio","AI Studio 2","이강사","●●●●","휴원 중 · 2/2 복귀","neu"),("임서연","고2","data","Python Data 프로젝트","최강사","··●●","12/6 합류","prog"),("오시우","초6","maker","M4 하드웨어·AI 로봇","이강사","●●●●",None,None)]
    for i,(n,g,k,c,tch,a,s,tone) in enumerate(rows):
        dots = '<span class="wk">'+"".join({"●":'<i class="o">출</i>',"○":'<i class="x">결</i>',"◐":'<i class="l">지</i>',"·":'<i class="n"></i>'}[x] for x in a)+'</span>'
        t += f'<tr{" class=sel" if i==sel_idx else ""}><td>{chip(n,g)}</td><td>{lane(k,c)}</td><td>{tch}</td><td>{dots}</td><td>{b(s,tone) if s else "<span class=cap>재원</span>"}</td></tr>'
    t += '</table><div class="row" style="padding:12px 16px;border-top:1px solid var(--line)"><span class="cap">128명 중 1–8</span><span class="sp"></span>'+btn("이전","secondary",True)+btn("다음","secondary",True)+'</div></section>'
    return t
detail = '<section class="panel" style="gap:16px"><div class="row"><div class="col" style="gap:2px;flex:1"><h2 style="font-size:20px">서지우</h2><span class="sub">초등 5학년 · 예시초 · 2025년 3월 등록</span></div>'+btn("프로필","ghost",True)+btn("편집","secondary",True)+'</div>'+b("결석 2회 연속 · 연락 필요","act")
detail += '<div class="col" style="gap:6px"><b class="h3">보호자</b><div class="row"><span style="flex:1">어머니 · 010-••••-2381</span>'+btn("번호 보기","ghost",True)+'</div></div>'
detail += '<div class="col" style="gap:6px"><b class="h3">커리큘럼 위치</b>'+lane("python","Python AI Studio 1 · 기본기 & 원리 체화")+'<div class="pbar c-python"><i style="width:40%"></i></div><span class="cap">레벨업 목표: 학원 자체 테스트 · 진단 테스트 12/20</span></div>'
detail += '<div class="col" style="gap:6px"><b class="h3">수강 반</b><div class="row">'+lane("python","토 17:00 · 1강의실 · 김강사")+'</div></div>'
detail += '<div class="col" style="gap:8px"><b class="h3">학기 피드백</b>' + "".join(f'<div class="row"><span style="flex:1">{l}</span>{b(s,t)}</div>' for l,s,t in [("초기 (2주차)","공유됨","done"),("중간 (6주차)","AI 초안 있음","prog"),("마무리 (11주차)","예정","neu")]) + '</div>'
detail += '<div class="col" style="gap:6px"><b class="h3">학부모 링크</b><div class="row"><span class="cap" style="flex:1">발급됨 · 최근 열람 12/3</span>'+btn("링크 복사","ghost",True)+'</div></div>'
detail += '<div class="col" style="gap:8px;border-top:1px solid var(--line);padding-top:14px"><b class="h3">재원 상태</b><div class="row"><span style="flex:1">재원 · 2025년 3월 2일부터</span></div><div class="row">'+btn("휴원 등록","secondary",True)+btn("퇴원 처리","secondary",True)+'</div></div></section>'
inner = ph("재원생 관리","재원 128명 · 휴원 3명 · 이번 학기 신규 9명",btn("내보내기")+btn("학생 등록","primary"))
inner += '<div class="row"><span class="search" style="width:260px">이름·보호자 번호 끝 4자리</span>'+pills(["전체","초등","중등","고등"])+'<span style="width:1px;height:24px;background:var(--line-strong)"></span>'+pills(["확인 필요 4","커리큘럼 미배치 11","휴원 중 3","퇴원생 41"],-1)+'</div>'
inner += f'<div class="grid2s">{stud_table(0)}{detail}</div>'
add("관리자·데스크","a-students","재원생 관리","목록에서 고르면 오른쪽에 읽기 패널. 학생 하나에 걸린 피드백·학부모 링크·커리큘럼 위치를 한곳에서 엽니다.",desk("admin","students",inner))

# 학생 편집 드로어 + 퇴원 확인
form = '<div class="drawer"><div class="row"><h2 style="font-size:20px">서지우</h2><span class="sp"></span><span class="btn icon">×</span></div>'
form += '<div class="fgrid">'+field("이름","서지우")+field("학년","초등 5학년")+'</div>'+field("학교","예시초등학교")
form += '<div class="field"><label>보호자</label><div class="col" style="gap:8px"><div class="row"><div class="input" style="width:96px">어머니</div><div class="input" style="flex:1">010-0000-0001</div><span class="cap">대표</span><span class="btn icon">×</span></div><div class="row"><div class="input ph" style="width:96px">관계</div><div class="input ph" style="flex:1">번호</div><span class="btn icon">×</span></div><span class="btn sm ghost" style="align-self:flex-start">+ 보호자 추가</span></div></div>'
form += '<div class="field"><label>커리큘럼 위치</label><div class="row"><div class="input" style="flex:1"><span class="lane c-python">Python AI Studio 1</span></div><div class="input" style="width:140px">기본기</div></div><span class="hint">바꾸면 학생 홈·학부모 화면 노선이 함께 바뀝니다</span></div>'
form += '<div class="field"><label>수강 반</label><div class="row w">'+lane("python","토 17:00 · 김강사")+'<span class="btn icon">×</span><span class="btn sm secondary">+ 반 추가</span></div></div>'
form += '<div class="drawer-foot">'+btn("저장","ink")+btn("취소","ghost")+'</div></div>'
inner = ph("재원생 관리","재원 128명",btn("내보내기")+btn("학생 등록","primary")) + stud_table(0)
add("관리자·데스크","a-student-edit","학생 편집","편집 패널은 정보만 고칩니다. 재원 상태는 여기서 바꾸지 않고, 읽기 패널의 [휴원 등록]·[퇴원 처리]로만 바꿉니다.",f'<div class="overlay screen">{desk("admin","students",inner)}<div class="scrim"></div>{form}</div>')
dlg = '<div class="dialog"><h2 style="font-size:20px">서지우 학생 퇴원 처리</h2>'+'<div class="fgrid">'+field("마지막 수업일","12월 27일 (토)")+field("사유 (선택)","이사, 시간 변경 등",ph=True)+'</div>'+'<dl class="kv"><dt>바뀌는 것</dt><dd>12/28부터 시간표·출결·문자 대상에서 빠집니다. 학부모 링크가 닫힙니다.</dd><dt>남는 것</dt><dd>출결, 피드백, 포트폴리오, 상담, 운영기록 모두. [퇴원생]에서 볼 수 있습니다.</dd><dt>다시 오면</dt><dd>재등록하면 기록이 이어집니다.</dd></dl>'+'<div class="row" style="justify-content:flex-end">'+btn("취소","ghost")+btn("퇴원 처리","ink")+'</div></div>'
add("관리자·데스크","a-confirm","퇴원 처리","퇴원은 삭제가 아니라 상태 변경입니다. 바뀌는 것과 남는 것을 나눠 보여 주고, 빨간 버튼을 쓰지 않습니다.",f'<div class="overlay screen">{desk("admin","students",inner)}<div class="scrim"></div>{dlg}<div class="toast">서지우 학생을 12/27자로 퇴원 처리했습니다 <a>되돌리기</a></div></div>')

# 휴원 등록
hold = '<div class="drawer"><div class="row"><h2 style="font-size:20px">휴원 등록 · 한유진</h2><span class="sp"></span><span class="btn icon">×</span></div>'
hold += '<div class="fgrid">'+field("쉬는 첫 수업","1월 3일 (토)")+field("돌아오는 수업","2월 7일 (토)")+'</div>'
hold += '<div class="field"><label>학기 안에서 보면</label><div class="mini">'+''.join('<i class="p"></i>' if w<5 else '<i class="h"></i>' if w<10 else '<i></i>' for w in range(1,12))+'<span class="cap" style="margin-left:8px">5–9주 휴원 · 10주 복귀</span></div></div>'
hold += '<div class="field"><label>반 자리</label>'+pills(["자리 유지","자리 비움"],0)+'<span class="hint">유지하면 그 기간 다른 학생을 넣을 때 경고합니다</span></div>'
hold += field("사유 (선택)","가족 여행",ph=False)
hold += '<dl class="kv"><dt>쉬는 동안</dt><dd>출결·문자 대상에서 빠지고 출결 목록에 ‘휴원’으로 보입니다.</dd><dt>피드백</dt><dd>중간 피드백(6주차)은 건너뜁니다. 마무리 피드백은 그대로.</dd><dt>돌아오는 날</dt><dd>2/7 수업부터 자동으로 재원. 일주일 전에 대시보드에 알림.</dd></dl>'
hold += '<div class="drawer-foot">'+btn("휴원 등록","ink")+btn("취소","ghost")+'</div></div>'
add("관리자·데스크","a-hold","휴원 등록","‘한 달만 쉬기’를 기간으로 받습니다. 복귀일에 자동으로 재원으로 돌아오고, 그 사이 출결·피드백 대상에서 빠집니다.",f'<div class="overlay screen">{desk("admin","students",inner)}<div class="scrim"></div>{hold}</div>')

# 학생 등록 · 학기 중간 합류
join = '<div class="drawer"><div class="row"><h2 style="font-size:20px">학생 등록</h2><span class="sp"></span><span class="btn icon">×</span></div>'
join += '<div class="fgrid">'+field("이름","윤하나")+field("학년","중등 1학년")+'</div>'
join += '<div class="fgrid">'+field("보호자","어머니 · 010-0000-0002")+field("커리큘럼 위치",'<span class="lane c-aistudio">AI Studio 1</span>')+'</div>'
join += field("수강 반","토 17:00 AI Studio 1 · 박강사")
join += '<div class="field"><label>첫 수업</label><div class="input">12월 20일 (토) · 겨울학기 5주차</div><div class="mini">'+''.join('<i class="x"></i>' if w<5 else '<i class="c"></i>' if w==5 else '<i></i>' for w in range(1,12))+'<span class="cap" style="margin-left:8px">5주차 합류 · 남은 수업 7회</span></div></div>'
join += '<dl class="kv"><dt>1–4주</dt><dd>출결 대상이 아닙니다. 출석률은 5주차부터 셉니다.</dd><dt>피드백</dt><dd>초기 피드백을 첫 수업 2주 뒤(1/3)로 잡습니다. 중간 피드백은 건너뜁니다.</dd><dt>교안</dt><dd>AI Studio 1을 1강부터 엽니다. 반 진도와 다르면 강사 홈에 표시합니다.</dd></dl>'
join += '<div class="drawer-foot">'+btn("등록","ink")+btn("취소","ghost")+'</div></div>'
add("관리자·데스크","a-join","학생 등록 · 학기 중간 합류","첫 수업일을 받으면 그 전 주차는 출결·출석률에서 빠지고, 피드백 일정이 합류 시점에 맞춰 잡힙니다.",f'<div class="overlay screen">{desk("admin","students",inner)}<div class="scrim"></div>{join}</div>')

# 학생 프로필 (관리자·강사 공용)
pf_head = '<div class="ph"><div class="t"><div class="row" style="gap:10px"><h1>서지우</h1>'+b("재원","neu")+'</div><span class="sub">초등 5학년 · 예시초 · 2025년 3월 등록 · 담당 김강사</span></div>'+btn("휴원 등록")+btn("퇴원 처리")+btn("편집","ink")+'</div>'
pf_tabs = tabs(["개요","포트폴리오 5","출결","피드백","기록·상담"],1)
pf_work = '<section class="panel"><div class="row"><b class="h3" style="flex:1">포트폴리오</b>'+btn("학생 대신 올리기","secondary",True)+'</div>'
for k,cname,items in [("python","Python AI Studio 1",[("숫자 맞히기 게임","GitHub","확인 대기","prog","학생"),("별 패턴 그리기","turtle","웹에서 실행","done","학생"),("내 소개 카드","tkinter","영상","done","김강사 대신")]),("common","공통 입문",[("고양이 미로","스크래치","웹에서 실행","done","학생"),("구구단 퀴즈","엔트리","웹에서 실행","done","학생")])]:
    pf_work += f'<div class="lanehead c-{k}"><i></i>{cname}</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">'
    for n,tool,run,tn,who in items:
        pf_work += f'<div class="work"><div class="thumb{" play" if run=="영상" else ""}">{tool}</div><div class="meta" style="gap:4px"><b>{n}</b><span class="cap">{run}{"" if who=="학생" else " · "+who}</span>{b("확인 대기",tn) if run=="확인 대기" else ""}</div></div>'
    pf_work += '</div>'
pf_work += '</section>'
pf_side = '<section class="panel" style="gap:14px"><b class="h3">요약</b><dl class="kv"><dt>커리큘럼</dt><dd><span class="lane c-python">Python AI Studio 1 · 원리 체화</span></dd><dt>수강 반</dt><dd>토 17:00 · 1강의실</dd><dt>이번 학기</dt><dd><div class="mini">'+''.join('<i class="p"></i>' if w<3 else '<i class="c"></i>' if w==3 else '<i></i>' for w in range(1,12))+'</div></dd><dt>출석</dt><dd>7/9회 · 결석 2</dd><dt>보호자</dt><dd>어머니 · 010-••••-2381</dd><dt>학부모 링크</dt><dd>사용 중 · 12/3 열람</dd></dl></section>'
pf_side += '<section class="panel"><b class="h3">재원 이력</b>'+''.join(f'<div class="row"><span class="cap" style="width:92px">{d}</span><span>{t}</span></div>' for d,t in [("2025.03.02","등록 · 공통 입문"),("2025.07.05","휴원 (여름 4주)"),("2025.08.02","복귀"),("2025.10.18","Python AI Studio 1로 레벨업")])+'</section>'
inner = pf_head + pf_tabs + f'<div class="grid2s" style="grid-template-columns:1fr 360px">{pf_work}<div class="col" style="gap:20px">{pf_side}</div></div>'
add("관리자·데스크","a-profile","학생 프로필","관리자와 강사가 학생 한 명의 모든 기록을 보는 화면. 재원생 패널의 [프로필], 출결·피드백의 학생 이름에서 엽니다. 휴원·복귀·레벨업 이력이 남습니다.",desk("admin","students",inner))

# 강사가 학생 대신 올리기 (실행 안 되는 도구 → 영상)
up = '<div class="drawer"><div class="row"><h2 style="font-size:20px">서지우 대신 올리기</h2><span class="sp"></span><span class="btn icon">×</span></div>'
up += field("만든 도구","tkinter")
up += '<div class="row" style="background:var(--warn-bg);border-radius:6px;padding:10px 12px"><span style="color:var(--warn);font-size:13px">tkinter는 브라우저에서 실행할 수 없습니다. 실행 영상을 올려 주세요.</span></div>'
up += '<div class="field"><label>실행 영상</label><div class="drop"><div class="thumb play" style="width:120px;aspect-ratio:16/10;border-radius:4px;flex:none">0:42</div><div class="col" style="gap:2px"><b>about-me-run.mp4</b><span class="cap">42초 · 18MB · 올리는 중 64%</span></div></div><span class="hint">2분, 200MB까지. 화면 녹화 파일 그대로 올리면 됩니다</span></div>'
up += field("코드 링크 (선택)","github.com/example/jiwoo-about-me",hint="학원 GitHub 계정 저장소")
up += field("제목","내 소개 카드") + field("작품 설명","이름·취미·좋아하는 과목을 버튼으로 바꿔 보여 주는 창을 만들었습니다.",ta=True)
up += '<div class="row"><span class="cap" style="flex:1">강사가 올린 작품은 확인 없이 바로 공개됩니다</span></div>'
up += '<div class="drawer-foot"><span class="btn ink" style="opacity:.4">올리는 중…</span>'+btn("취소","ghost")+'</div></div>'
add("관리자·데스크","a-proxy","학생 대신 올리기","GitHub 로그인이 안 되거나 만 13세 미만인 학생은 강사가 프로필에서 대신 올립니다. 브라우저에서 실행할 수 없는 도구는 영상을 받습니다.",f'<div class="overlay screen">{desk("admin","students",inner)}<div class="scrim"></div>{up}</div>')


# 상담
cols = [("신규 문의",3,[("김예준","초3","공통 입문","내일 연락","act"),("문하율","중2","Python AI Studio","",None),("최다인","초5","AI Studio","",None)]),("체험 예정",2,[("박서준","초4","공통 입문","12/6 토 13:00","prog"),("이로운","중1","AI Studio 1","12/7 일 11:00","prog")]),("등록 전환",1,[("장하은","초6","공통 입문","12/2 등록","done")]),("보류",2,[("오지후","고1","Python Data","1월 재연락","neu"),("한소율","초2","공통 입문","",None)])]
kb = '<div class="kanban">'
for t,n,cards in cols:
    kb += f'<div class="kcol"><div class="row"><b>{t}</b><span class="cap">{n}</span><span class="sp"></span><span class="btn icon">+</span></div>'
    for nm,g,c,nx,tone in cards:
        kb += f'<div class="kcard{' sel' if nm=='박서준' else ''}"><div class="row">{chip(nm,g)}<span class="sp"></span><span class="btn icon">⋯</span></div><span class="cap">관심: {c}</span>{b(nx,tone) if nx else ""}</div>'
    kb += '</div>'
kb += '</div>'
cdet = '<section class="panel"><div class="row"><b class="h3">박서준 · 초4</b><span class="sp"></span>'+btn("편집","secondary",True)+'</div><span class="cap">보호자 010-••••-3390 · 진단 테스트 전</span>'+'<div class="field"><label>상태</label>'+pills(["신규 문의","체험 예정","등록 전환","보류"],1)+'</div>'+field("다음 연락","12/6 토 13:00 체험 수업 · 1강의실")+'<div class="field"><label>진행 기록</label><div class="input ph ta">상담 내용이나 다음 조치를 남기세요.</div></div><div class="rec" style="border-top:none;padding:0"><div class="body"><span class="cap">12/2 · 데스크</span><p style="font-size:14px">스크래치 경험 있음. 토요일 오후 희망.</p></div><span class="btn icon">⋯</span></div><div class="row">'+btn("메모 저장","ink")+btn("등록으로 전환","secondary")+'</div></section>'
inner = ph("상담 관리","진행 중 8건 · 이번 달 등록 전환 3건",'<span class="search" style="width:240px">학생·보호자·과정 검색</span>'+btn("상담 추가","primary")) + f'<div class="grid2s" style="grid-template-columns:1fr 360px">{kb}{cdet}</div>'
add("관리자·데스크","a-counseling","상담 관리","단계별 칸으로 보고 카드에서 상태를 옮깁니다. [등록으로 전환]은 학생 등록 패널을 상담 내용으로 채워서 엽니다.",desk("admin","counseling",inner))

# 학기 피드백 (AI 리포트)
fl = '<section class="panel flush"><div style="padding:14px 16px" class="col"><b class="h3">중간 피드백 · 6주차</b><span class="cap">마감 12/19 · 12명 중 3명 공유</span>'+pills(["전체 12","초안 없음 5","AI 초안 4","검토 완료 0","공유됨 3"],0)+'</div><table class="tbl">'
for n,g,s,t,sel in [("서지우","초5","AI 초안","prog",True),("박도윤","중1","초안 없음","neu",False),("이하린","초6","공유됨","done",False),("정민준","고1","초안 없음","neu",False),("최서아","초4","AI 초안","prog",False),("오시우","초6","공유됨","done",False)]:
    fl += f'<tr{" class=sel" if sel else ""}><td>{chip(n,g)}</td><td style="text-align:right">{b(s,t)}</td></tr>'
fl += '</table><div style="padding:12px 16px">'+btn("초안 없는 5명 AI 초안 만들기","secondary",True)+'</div></section>'
ed = '<section class="panel" style="gap:16px"><div class="row"><div class="col" style="gap:2px;flex:1"><h2 style="font-size:20px">서지우 · 중간 피드백</h2><span class="sub">Python AI Studio 1 · 김강사 · AI 초안 12/5 오후 2:10</span></div>'+btn("AI 초안 다시 만들기","secondary",True)+'</div>'
ed += '<div class="ai"><div class="row"><b>이번 시기 학습</b><span class="sp"></span><span class="cap">수정됨</span></div><div class="input ta">터틀 그래픽으로 반복 패턴을 그리는 미션을 마쳤고, 변수·조건·반복을 섞어 쓰는 데 익숙해졌습니다. 리스트는 아직 인덱스를 헷갈려 해서 다음 2주 동안 반복 연습합니다.</div><span class="src">근거: 수업 기록 4건 · 교안 진도 5/8강 · 진단 테스트 1회</span></div>'
ed += '<div class="fgrid"><div class="ai"><b>잘하는 점</b><div class="input ta">아이디어를 먼저 마인드맵으로 정리하고 코드로 옮기는 습관이 생겼습니다.</div></div><div class="ai"><b>다음 목표</b><div class="input ta">리스트·딕셔너리로 미니 게임 점수판 만들기 → 학원 자체 테스트</div></div></div>'
ed += '<div class="fgrid"><div class="ai"><b>출석</b><span>9회 중 7회 출석 · 결석 2회 (보강 1회 예정)</span><span class="src">출결 기록에서 자동</span></div><div class="ai"><b>함께 보낼 작품</b><div class="row">'+chip("별 패턴 그리기","5강")+chip("숫자 맞히기","7강")+'</div><span class="btn sm ghost" style="align-self:flex-start">+ 작품 고르기</span></div></div>'
ed += '<div class="row"><span class="cap" style="flex:1">공유하면 학부모 화면에 보이고 보호자에게 링크 문자를 보냅니다.</span>'+btn("저장","secondary")+btn("검토 완료","ink")+btn("보호자에게 공유","primary")+'</div></section>'
inner = ph("학기 피드백","2026 겨울학기 · 초기 완료 · 중간 진행 중 · 마무리 2/20",tabs(["초기","중간","마무리"],1)) + f'<div style="display:grid;grid-template-columns:340px 1fr;gap:20px;align-items:start">{fl}{ed}</div>'
add("관리자·데스크","a-feedback","학기 피드백 · AI 리포트","수업 기록·출결·진도로 AI가 초안을 만들고, 강사가 문단마다 고친 뒤 공유합니다. 근거 데이터를 문단 아래 표시합니다.",desk("admin","feedback",inner))

# 커리큘럼 보드 (편집)
LANES=[("common","공통 과정","누구나 여기서 시작",[("공통 입문","기본 · 중급 · 심화","COS / AICE(Future)",38)]),
       ("aistudio","AI Studio","코딩 없이 AI 활용",[("AI Studio 1","미니 프로젝트 기획","",14),("AI Studio 2","깃허브 퍼블리싱","AICE(Junior)",9)]),
       ("python","Python AI Studio","파이썬과 AI 활용",[("Python AI Studio 1","기본기 & 원리 체화","학원 자체 테스트",22),("Python AI Studio 2","중급 문법 & 웹·앱","PCCE LV.2 / COS Pro",11),("Python AI Studio 3","확장 & 퍼블리싱","서비스 + 코드 설명",4)]),
       ("maker","메이커 트랙","하드웨어 연동",[("M4 하드웨어·AI 로봇","센서·모터 제어","",7),("M5 대회·창업 프로젝트","팀 프로젝트","대회 출전 + 작품 설명",3)]),
       ("data","AI·데이터 트랙","KOAI 대비",[("Python Data KOAI 1","데이터·수학 기초","AICE(Junior)",8),("Python Data KOAI 2","머신러닝·딥러닝","모델 결과 설명",5),("Python Data 프로젝트","탐구 보고서","탐구 보고서 제작",2)])]
bd = '<section class="panel" style="gap:16px">'
for k,ln,lsub,courses in LANES:
    bd += f'<div class="col" style="gap:6px"><div class="lanehead c-{k}"><i></i>{ln}<span class="sp"></span><span class="btn sm ghost">+ 과정</span></div><table class="tbl ctbl">'
    for t,s,lv,n in courses:
        sel = t=="Python AI Studio 1"
        bd += f'<tr{" class=sel" if sel else ""}><td><b>{t}</b></td><td class="cap">{s}</td><td>{lv or "<span class=cap>없음</span>"}</td><td class="num" style="text-align:right">{n}명</td></tr>'
    bd += '</table></div>'
bd += '<div class="row"><span class="btn sm secondary">+ 트랙 추가</span></div></section>'
ce = '<section class="panel" style="gap:14px"><div class="row"><b class="h3">Python AI Studio 1</b><span class="sp"></span><span class="cap">22명 배치됨</span></div>'
ce += tabs(["카드","상세","단계","시간표","대회","연결"],0)
ce += '<div class="fgrid">'+field("과정 이름","Python AI Studio 1")+field("부제","기본기 & 원리 체화")+'</div>'
ce += '<div class="field"><label>카드에 보이는 줄</label>' + "".join(f'<div class="stagerow"><span class="grip">⋮⋮</span><span style="flex:1">{t}</span><span class="btn icon">⋯</span></div>' for t in ["미션형 프로젝트 블록","조건·반복·리스트·딕셔너리·함수","터틀 그래픽"]) + '<span class="hint">3줄까지 보드 카드에 그대로 나옵니다. 긴 설명은 상세 탭에 씁니다.</span></div>'
ce += '<div class="field"><label>레벨업 기준</label><div class="row w"><span class="tag">학원 자체 테스트<i>×</i></span><span class="btn sm ghost">+ 기준</span></div></div>'
ce += '<div class="field"><label>보드 연결</label><div class="row w"><span class="tag"><small>앞</small>공통 입문</span><span class="tag"><small>다음</small>Python AI Studio 2</span></div><span class="hint">화살표·위치는 연결 탭에서 바꿉니다. 바꾸면 PC 보드와 휴대폰 세로 보드에 함께 반영됩니다.</span></div>'
ce += '<div class="drawer-foot"><span class="cap">고친 곳 2군데, 아직 게시 전</span><span class="sp"></span>'+btn("미리보기","secondary")+btn("게시","ink")+'</div></section>'
CUR = "curriculum/index.html?embed"
board = f'<section class="panel flush"><iframe class="cfr" src="{CUR}" style="height:820px" title="커리큘럼 보드"></iframe></section>'
inner = ph("커리큘럼","트랙 5개 · 과정 12개 · 학생 123명",btn("공개 페이지 보기")+btn("학생 배치")+btn("과정 추가","ink")) + board
add("관리자·데스크","a-curriculum","커리큘럼 보드","받은 커리큘럼 페이지를 그대로 씁니다(디자인만 캠퍼스 규칙으로). 카드를 누르면 상세, [시간표]·[대회]는 말풍선, 위 버튼으로 전체 시간표·대회를 고칩니다.",desk("admin","curriculum",inner))
board2 = f'<section class="panel flush"><iframe class="cfr" src="{CUR}&open=pas1&ro" style="height:820px" title="커리큘럼 상세"></iframe></section>'
add("관리자·데스크","a-curriculum-detail","커리큘럼 · 과정 상세","카드를 누르면 원본 페이지의 상세 창(단계·배우는 내용·그림·레벨업)이 열립니다.",desk("admin","curriculum",ph("커리큘럼","트랙 5개 · 과정 12개 · 학생 123명",btn("공개 페이지 보기")+btn("학생 배치")+btn("과정 추가","ink"))+board2))
inner = ph("커리큘럼","트랙 5개 · 과정 12개 · 학생 123명",btn("공개 페이지 보기")+btn("학생 배치")+btn("과정 추가","ink")) + f'<div class="grid2s" style="grid-template-columns:1fr 400px"><section class="panel flush"><iframe class="cfr" src="{CUR}&ro" style="height:820px" title="커리큘럼 보드"></iframe></section>{ce}</div>'
add("관리자·데스크","a-curriculum-edit","커리큘럼 · 과정 편집","보드에서 카드를 고르면 오른쪽 패널이 열립니다. 탭은 상세 창의 구성과 같습니다(카드·상세·단계·시간표·대회·연결). 고친 내용은 왼쪽 보드에 바로 미리 보이고, [게시]해야 공개 페이지·학생·학부모 화면에 나갑니다. 시간표 탭은 LMS 시간표의 반을 과정에 연결하는 방식이라 따로 입력하지 않습니다.",desk("admin","curriculum",inner))

# 학생 배치
pl = '<section class="panel flush"><div class="row" style="padding:14px 20px;background:var(--soft)"><span class="bar c-python" style="height:28px"></span><b class="h3">Python AI Studio 1</b><span class="cap">22명</span><span class="sp"></span>'+tabs(["기본기 9","원리 체화 8","미션 프로젝트 5"],0)+'</div><table class="tbl"><tr><th style="width:40px"></th><th>학생</th><th>단계 시작</th><th>진단·테스트</th><th>교안 진도</th><th></th></tr>'
for n,g,s,tst,pg,sel in [("서지우","초5","11/2","진단 B","5/8강",False),("최하람","초6","10/19","자체 테스트 통과","8/8강",True),("윤서진","중1","10/19","자체 테스트 통과","8/8강",True),("강지호","초6","11/16","진단 B","3/8강",False)]:
    pl += f'<tr{" class=sel" if sel else ""}><td><span class="cb{" on" if sel else ""}">{"✓" if sel else ""}</span></td><td>{chip(n,g)}</td><td class="num">{s}</td><td>{b(tst,"done") if "통과" in tst else f"<span class=cap>{tst}</span>"}</td><td class="num">{pg}</td><td style="text-align:right">{btn("단계 바꾸기","ghost",True)}</td></tr>'
pl += '</table></section>'
side = '<section class="panel"><b class="h3">커리큘럼 미배치 11명</b><span class="cap">진단 후 과정과 단계를 정해 주세요</span>' + "".join(f'<div class="row">{chip(n,g)}<span class="cap" style="flex:1">{d}</span>{btn("배치","secondary",True)}</div>' for n,g,d in [("김예준","초3","진단 전"),("장하은","초6","진단 A · 공통 입문 추천"),("이로운","중1","진단 B · AI Studio 1 추천")]) + '</section>'
inner = ph("커리큘럼 · 학생 배치","학습 단계 화면을 대신합니다 · 레벨업하면 학생·학부모 화면 노선이 바로 바뀝니다",btn("과정 보드")) + pills(["공통 입문 38","AI Studio 1 14","AI Studio 2 9","Python AI Studio 1 22","Python AI Studio 2 11","M4 7","Data KOAI 1 8","…"],3)
inner += f'<div class="grid2s" style="grid-template-columns:1fr 360px">{pl}{side}</div><div class="bulk"><b>2명 선택됨 · 자체 테스트 통과</b><span class="sp"></span>{btn("다음 단계로")}{btn("Python AI Studio 2로 레벨업","primary")}</div>'
add("관리자·데스크","a-placement","커리큘럼 · 학생 배치","과정·단계별 학생을 보고 단계 이동과 레벨업을 한꺼번에 기록합니다. 미배치 학생은 오른쪽에서 바로 배치합니다.",desk("admin","curriculum",inner))

# 교안/자료
tree = '<section class="panel" style="gap:6px"><b class="h3">과정</b>' + "".join(f'<div class="row" style="padding:6px 8px;border-radius:6px;{"background:var(--soft);font-weight:600" if t=="Python AI Studio 1" else ""}"><span class="bar c-{k}" style="height:18px"></span><span style="flex:1">{t}</span><span class="cap">{n}</span></div>' for k,t,n in [("common","공통 입문",24),("aistudio","AI Studio 1",10),("aistudio","AI Studio 2",10),("python","Python AI Studio 1",8),("python","Python AI Studio 2",9),("maker","M4 하드웨어·AI 로봇",6),("data","Python Data KOAI 1",10)]) + '<div class="row" style="padding:6px 8px"><span class="cap">교안 없는 과정 3</span></div></section>'
ls = '<section class="panel flush"><div class="row" style="padding:14px 20px"><b class="h3">Python AI Studio 1 · 교안 8</b><span class="sp"></span>'+btn("단원 추가","secondary",True)+btn("외부 교안 등록","secondary",True)+btn("교안 만들기","primary",True)+'</div><table class="tbl"><tr><th>단계 · 강</th><th>교안</th><th>실습</th><th>상태</th><th>수정</th><th></th></tr>'
for st_,t,p,s,tone,d in [("기본기 · 1강","변수와 입력·출력","3","공개","done","11/02"),("기본기 · 2강","조건문으로 판단하기","4","공개","done","11/09"),("원리 체화 · 5강","터틀로 반복 패턴 그리기","5","공개","done","11/30"),("원리 체화 · 6강","리스트와 인덱스","4","작성 중","warn","12/04"),("미션 · 7강","while로 숫자 맞히기 게임","5","공개","done","12/01"),("미션 · 8강","딕셔너리 점수판","—","초안 없음","neu","—")]:
    ls += f'<tr><td class="cap">{st_}</td><td><b>{t}</b></td><td class="num">{p}</td><td>{b(s,tone)}</td><td class="num cap">{d}</td><td style="text-align:right">{btn("열기","ghost",True)}<span class="btn icon">⋯</span></td></tr>'
ls += '</table><div style="padding:12px 20px" class="cap">⋯ → 이름 바꾸기 · 복제 · 다른 단원으로 옮기기 · 보관</div></section>'
inner = ph("교안/자료","교안은 커리큘럼 과정·단계에 붙습니다","<span class='search'>교안 검색</span>") + f'<div style="display:grid;grid-template-columns:280px 1fr;gap:20px;align-items:start">{tree}{ls}</div>'
add("관리자·데스크","a-lessons","교안/자료","교안을 커리큘럼 과정 아래에 둡니다. 교안 없는 과정·작성 중 교안이 먼저 보입니다.",desk("admin","lessons",inner))

# 진단 테스트
tl = '<section class="panel flush"><table class="tbl"><tr><th>테스트</th><th>대상</th><th>문항</th></tr>' + "".join(f'<tr{" class=sel" if i==1 else ""}><td><b>{t}</b><div class="cap">{s}</div></td><td>{lane(k,c)}</td><td class="num">{n}</td></tr>' for i,(t,s,k,c,n) in enumerate([("입학 진단","배치용 · 응시 41","common","공통 입문",12),("Python 기본기 확인","레벨업 · 응시 9","python","Python AI Studio 1",10),("KOAI 1 중간 점검","응시 0","data","Python Data KOAI 1",15)])) + '</table></section>'
qe = '<section class="panel" style="gap:14px"><div class="row"><b class="h3">Python 기본기 확인</b><span class="sp"></span>'+btn("학생 화면 미리 보기","ghost",True)+btn("저장","ink",True)+'</div><div class="fgrid">'+field("레벨업 대상",'<span class="lane c-python">Python AI Studio 1 → 2</span>')+field("통과 기준","70점 이상")+'</div>'
for i,(q,t) in enumerate([("리스트 nums = [3, 1, 4] 에서 nums[1]의 값은?","객관식"),("1부터 10까지 짝수만 출력하는 코드를 쓰세요","코드 입력")]):
    qe += f'<div class="stagerow" style="align-items:flex-start;padding:12px"><span class="grip">⋮⋮</span><div class="col" style="gap:4px;flex:1"><span class="cap">{i+1}번 · {t} · 10점</span><b>{q}</b></div><span class="btn icon">⋯</span></div>'
qe += '<div class="row">'+btn("+ 문항 추가","secondary",True)+'<span class="cap">⋯ → 복제 · 삭제 · 위아래 이동</span></div></section>'
inner = ph("진단 테스트","배치와 레벨업에 쓰는 테스트",btn("테스트 추가","primary")) + f'<div style="display:grid;grid-template-columns:420px 1fr;gap:20px;align-items:start">{tl}{qe}</div>'
add("관리자·데스크","a-testing","진단 테스트","테스트를 커리큘럼 과정의 레벨업 기준과 연결합니다. 통과하면 학생 배치 화면에 ‘통과’로 표시됩니다.",desk("admin","testing",inner))

# 자격증 + 대회
cert = '<section class="panel flush"><div class="row" style="padding:14px 20px"><b class="h3">자격증</b><span class="sp"></span>'+btn("자격증 추가","secondary",True)+'</div><table class="tbl"><tr><th>이름</th><th>연결 과정</th><th>준비 학생</th><th>상태</th><th></th></tr>' + "".join(f'<tr><td><b>{t}</b><div class="cap">{o}</div></td><td>{lane(k,c)}</td><td class="num">{n}</td><td>{b(s,tone)}</td><td>{btn("편집","ghost",True)}</td></tr>' for t,o,k,c,n,s,tone in [("COS","YBM","common","공통 입문",6,"안내 중","done"),("AICE Future","KT","common","공통 입문",4,"안내 중","done"),("AICE Junior","KT","data","Python Data KOAI 1",5,"안내 중","done"),("PCCE LV.2","그렙","python","Python AI Studio 2",2,"안내 중","done"),("COS Pro 2·3급","YBM","python","Python AI Studio 2",0,"사용 안 함","neu")]) + '</table></section>'
con = '<section class="panel flush"><div class="row" style="padding:14px 20px"><b class="h3">대회</b><span class="sp"></span>'+btn("대회 추가","secondary",True)+'</div><table class="tbl"><tr><th>대회</th><th>일정</th><th>참가</th><th></th></tr>' + "".join(f'<tr{" class=sel" if t.startswith("한국인공") else ""}><td><b>{t}</b></td><td>{w}</td><td class="num">{n}</td><td>{btn("편집","ghost",True)}</td></tr>' for t,w,n in [("한국인공지능올림피아드 (KOAI)","2027년 1월 30일","5명"),("AI·SW사고력올림피아드 (ASTO)","2027년 6월 예정 (미정)","—"),("전국학생 AI경진대회","2027년 하반기 (미정)","—"),("대한민국 청소년 창업경진대회","2027년 5~7월 모집 (미정)","—")]) + '</table></section>'
cd = '<section class="panel"><div class="row"><b class="h3">KOAI 참가 학생 5명</b><span class="sp"></span>'+btn("학생 추가","secondary",True)+'</div>' + "".join(f'<div class="row">{chip(n,g)}<span class="sp"></span>{b(s,t)}<span class="btn icon">×</span></div>' for n,g,s,t in [("정민준","고1","접수 완료","done"),("임서연","고2","접수 완료","done"),("조현우","중3","접수 전","warn")]) + '<span class="hint">일정이 ‘(미정)’이면 공식 일정 확인 필요로 표시합니다</span></section>'
inner = ph("자격증·대회","커리큘럼 과정의 레벨업·연결 대회와 같은 데이터","") + f'<div class="grid2s" style="grid-template-columns:1fr 1fr">{cert}<div class="col" style="gap:20px">{con}{cd}</div></div>'
add("관리자·데스크","a-certs","자격증 · 대회","커리큘럼 데이터의 레벨업 자격증과 대회 목록을 그대로 씁니다. 대회는 참가 학생과 접수 상태까지 관리합니다.",desk("admin","contests",inner))

# 강사 관리
it = '<section class="panel flush"><table class="tbl"><tr><th>강사</th><th>담당 과정</th><th>이번 주 수업</th></tr>' + "".join(f'<tr{" class=sel" if n=="이강사" else ""}><td><b>{n}</b></td><td>{lane(k,c)}</td><td class="num">{w}</td></tr>' for n,k,c,w in [("김강사","data","Data KOAI · Python","9"),("이강사","aistudio","AI Studio · M4","8"),("박강사","common","공통 입문","10"),("최강사","python","Python AI Studio","7")]) + '</table></section>'
perm = '<section class="panel"><div class="row"><b class="h3">이강사 · 권한</b><span class="sp"></span>'+btn("시간표 보기","ghost",True)+'</div>' + "".join(f'<div class="row" style="border-top:1px solid var(--line);padding-top:10px"><div class="col" style="gap:0;flex:1"><b>{t}</b><span class="cap">{d}</span></div><span class="tog{" on" if on else ""}"></span></div>' for t,d,on in [("담당 수업 출결","담당 반 출결 확인·변경",True),("담당 학생 기록","운영기록·상담 메모 작성",True),("보호자 피드백","학기 피드백 저장·공유",True),("교안 수정","공용 교안과 자료 변경",False),("시간표 수정","수업 추가·변경",False),("학부모 링크 발급","담당 학생 링크 발급·폐기",False)]) + '<div class="row"><span class="cap" style="flex:1">바꾸면 바로 저장 · 변경 이력은 설정 → 이력</span></div></section>'
inner = ph("강사 관리","강사 4명",btn("강사 초대","primary")) + f'<div class="grid2s" style="grid-template-columns:1fr 420px">{it}{perm}</div>'
add("관리자·데스크","a-instructors","강사 관리","권한은 켜고 끄는 즉시 저장합니다. 학부모 링크 발급 권한이 새로 추가됩니다.",desk("admin","instructors",inner))

# 계정·링크 관리
lk = '<section class="panel flush"><table class="tbl"><tr><th>학생</th><th>링크</th><th>최근 열람</th><th>잘못 입력</th><th></th></tr>'
for n,g,s,tone,v,f,sel in [("서지우","초5","사용 중","done","12/3 오후 9:12","0",True),("박도윤","중1","사용 중","done","11/30","0",False),("이하린","초6","잠김","act","—","5회 · 12/4","False"=="x"),("정민준","고1","발급 전","neu","—","—",False),("한유진","중2","만료","warn","10/2","0",False)]:
    acts = btn("잠금 풀기","secondary",True) if s=="잠김" else btn("발급","secondary",True) if s=="발급 전" else btn("다시 발급","secondary",True) if s=="만료" else btn("링크 복사","ghost",True)
    lk += f'<tr{" class=sel" if sel else ""}><td>{chip(n,g)}</td><td>{b(s,tone)}</td><td class="cap num">{v}</td><td class="num">{f}</td><td style="text-align:right">{acts}</td></tr>'
lk += '</table></section>'
ld = '<section class="panel" style="gap:14px"><b class="h3">서지우 · 학부모 링크</b><div class="keyline">example.com/p/7Qm4-Xa9e-2KpV-bT3w</div><div class="row">'+btn("링크 복사","ink")+btn("문자로 보내기","secondary")+'</div>'
ld += '<div class="col" style="gap:6px"><div class="row"><span style="flex:1">입장 확인</span><b>학생 이름 + 보호자 번호 끝 4자리</b></div><div class="row"><span style="flex:1">유효 기간</span><b>2027-02-26 (학기 종료)</b></div><div class="row"><span style="flex:1">보이는 내용</span><b>리포트 · 출석 · 보강 · 커리큘럼 · 작품</b></div></div>'
ld += '<span class="hint">새로 발급하면 지금 링크는 바로 닫힙니다.</span><div class="row">'+btn("새로 발급","secondary")+'<span class="sp"></span>'+btn("링크 닫기","danger")+'</div></section>'
inner = ph("계정·링크 관리","학생 계정 112 · 학부모 링크 사용 중 96",tabs(["학생 계정","학부모 링크","강사 계정"],1)) + '<div class="row">'+pills(["전체 128","사용 중 96","발급 전 21","잠김 1","만료 10"])+'<span class="sp"></span>'+btn("발급 전 21명 한 번에 발급","secondary",True)+'</div>' + f'<div class="grid2s" style="grid-template-columns:1fr 420px">{lk}{ld}</div>'
add("관리자·데스크","a-links","계정 · 학부모 링크","학생별 링크를 발급·복사·재발급·닫기 합니다. 잘못 입력이 5번 쌓이면 잠기고 여기서 풉니다.",desk("admin","accounts",inner))

# ================= 강사 =================
inbox = "".join(f'<div class="rec pin"><div class="body"><div class="row">{b("확인 필요","act")}<span class="cap">{m}</span></div><p>{t}</p></div>{btn("답장","ghost",True)}{btn("확인","secondary",True)}</div>' for m,t in [("데스크 → 이강사 · 오후 12:10","AI Studio 2 다음 주 노트북 지참 안내 부탁드립니다. 보호자 문자는 데스크에서 보냈습니다."),("김강사 → 이강사 · 오전 11:02","M4 송다은 학생 지난주 작품 파일이 공유 폴더에 없어요. 수업 전에 확인 부탁해요.")])
cur = f'<section class="panel" style="border:2px solid var(--brand)"><div class="row" style="gap:12px"><span class="bar c-aistudio" style="height:40px"></span><div class="col" style="gap:2px;flex:1"><h2 style="font-size:20px">AI Studio 2</h2><span class="sub">13:00–14:50 · 단계 2 · 깃허브 퍼블리싱</span></div>{room(2)}{b("수업 중 · 14:50 끝","prog")}</div><div class="row w">{chip("한유진","중2")}{chip("오시우","초6")}{chip("윤채원","중1")}{chip("강지호","초6")}{chip("박도윤","중1")}{b("미도착","act")}</div><div class="row">{btn("출결 확인","ink")}{btn("교안 열기")}{btn("수업 기록 쓰기")}</div></section>'
nxt = "".join(f'<section class="panel" style="flex-direction:row;align-items:center;padding:14px 20px"><span class="bar c-{k}" style="height:36px"></span><div class="col" style="gap:0;flex:1"><b class="h3">{n}</b><span class="sub">{t}</span></div>{room(2)}<span class="cap">{c}</span>{b("예정","neu")}</section>' for k,n,t,c in [("maker","M4 하드웨어·AI 로봇","15:00–16:50 · 센서로 로봇 멈추기","학생 7명"),("aistudio","AI Studio 1","17:00–18:50 · 생성형 AI 미디어","학생 5명")])
fb = '<section class="panel"><b class="h3" style="font-size:20px">학기 피드백</b><span class="sub">중간 피드백 · 12/19까지</span><div class="row"><div class="pbar c-python" style="flex:1"><i style="width:25%;background:var(--ink)"></i></div><b>3/12</b></div><span class="cap">AI 초안 4명 검토 대기</span>'+btn("검토하러 가기")+'</section>'
wr = '<section class="panel"><div class="ph2"><h2>작품 확인</h2><span class="n">3</span></div>'
for n,g,t,k,u in [("박도윤","중1","나만의 퀴즈 웹페이지","GitHub","github.com/doyun-p/quiz-web"),("오시우","초6","펭귄 눈싸움 게임","스크래치","scratch.mit.edu/projects/921377"),("한유진","중2","AI 그림 일기","GitHub","github.com/yujin-h/ai-diary")]:
    wr += f'<div class="col" style="gap:6px;border-top:1px solid var(--line);padding-top:10px"><div class="row">{chip(n,g)}<b style="flex:1">{t}</b></div><div class="link"><span class="k">{k}</span><span class="u">{u}</span></div><div class="row">{btn("확인","ink",True)}{btn("고쳐 달라고 하기","ghost",True)}</div></div>'
wr += '</section>'
inner = ph("대시보드","12월 5일 토요일 · 내 수업 3개",btn("운영기록 쓰기")) + panel("나에게 온 전달",2,"",inbox)
inner += f'<div class="grid2s"><div class="col" style="gap:14px"><h2 style="font-size:20px">내 수업</h2>{cur}{nxt}<span class="cap" style="color:var(--passed-ink);padding-left:20px">10:00 AI Studio 1 끝남 · 출결 6/6</span></div><div class="col" style="gap:20px">{fb}{wr}</div></div>'
add("강사","t-home","강사 홈","나에게 온 전달이 맨 위. 오른쪽에서 학기 피드백과 학생이 올린 작품 확인을 처리합니다.",desk("teacher","dashboard",inner))

# 수업 시작 팝업: 출결 바로 체크 (키오스크로 이미 온 학생은 체크돼 있음) + 안 온 학생 보호자 문자
def seg3(on):
    cls={"출석":"s-done","지각":"s-warn","결석":"s-neu"}
    return '<span class="seg">'+"".join(f'<span class="{cls[x] if x==on else ""}">{x}</span>' for x in ["출석","지각","결석"])+'</span>'
sd = '<div class="dialog" style="width:620px;gap:12px"><div class="row"><span class="bar c-aistudio" style="height:40px"></span><div class="col" style="gap:2px;flex:1"><b class="h3" style="font-size:19px">AI Studio 2 수업이 시작됐습니다</b><span class="sub">13:00–14:50, 2강의실. 출결을 확인해 주세요.</span></div></div>'
sd += '<div class="col" style="gap:0">'
for n,g,st,src in [("한유진","중2","출석","키오스크 12:52"),("오시우","초6","출석","키오스크 12:57"),("윤채원","중1","출석","키오스크 12:58"),("강지호","초6","지각","키오스크 13:06")]:
    sd += f'<div class="row" style="border-top:1px solid var(--line);padding:8px 0">{chip(n,g)}<span class="cap" style="flex:1">{src}</span>{seg3(st)}</div>'
sd += f'<div class="col" style="border-top:1px solid var(--line);padding:8px 0;gap:8px"><div class="row">{chip("박도윤","중1")}<span class="cap" style="flex:1;color:var(--act);font-weight:600">아직 안 왔어요</span>{seg3("")}</div>'
sd += '<div class="msgbox" style="border:1px solid var(--line-strong);border-radius:6px;padding:10px 12px;display:flex;flex-direction:column;gap:8px"><span class="cap">보호자 박○○ 010-****-4821 에게</span><span style="font-size:14px;line-height:1.55">[예시 학원] 박도윤 학생이 13:00 AI Studio 2 수업에 아직 도착하지 않았습니다. 확인 부탁드립니다.</span><div class="row"><span class="cap" style="flex:1">문구 고치기</span>'+btn("문자 보내기","secondary",True)+'</div></div></div>'
sd += f'<div class="row" style="border-top:1px solid var(--line);padding:8px 0">{chip("이서아","초6")}<span class="cap" style="flex:1">휴원 중 (1/10 복귀), 출결 대상 아님</span></div>'
sd += '</div><div class="drawer-foot"><span class="cap">출석 3, 지각 1, 미확인 1</span><span class="sp"></span>'+btn("나중에","ghost")+btn("출결 저장","ink")+'</div></div>'
add("강사","t-class-start","수업 시작 · 출결 팝업","수업 시작 시각에 강사 화면에 뜹니다. 키오스크로 찍고 온 학생은 이미 출석·지각이 채워져 있고, 강사는 남은 학생만 고릅니다. 안 온 학생은 그 자리에서 보호자 문자를 보낼 수 있습니다(문구는 고칠 수 있음). [나중에]를 누르면 수업 카드의 [출결 확인]으로 이어서 합니다.",f'<div class="overlay screen">{desk("teacher","dashboard",inner)}<div class="scrim"></div>{sd}</div>')

# 수업 종료 팝업: 수업 기록 + 피드백 이어서
ed = '<div class="dialog" style="width:620px;gap:14px"><div class="row"><span class="bar c-aistudio" style="height:40px"></span><div class="col" style="gap:2px;flex:1"><b class="h3" style="font-size:19px">AI Studio 2 수업이 끝났습니다</b><span class="sub">수업 기록을 남기시겠어요? 출결은 저장됐습니다(출석 4, 지각 1).</span></div></div>'
ed += field("오늘 진도","단계 2, 3강 깃허브 Pages로 배포하기",hint="교안 순서대로 채워 둡니다. 다르면 고르세요.")
ed += field("수업 기록","오늘 수업에서 남길 내용…",ph=True,ta=True)
ed += '<div class="field"><label>학생별 메모 (선택)</label><div class="row w">'+''.join(f'<span class="tag">{n}<small>{m}</small></span>' for n,m in [("강지호","배포 오류 해결 못 함, 다음 시간 이어서")])+'<span class="btn sm ghost">+ 학생 메모</span></div><span class="hint">학생별 메모는 학기 피드백 초안에 모입니다.</span></div>'
ed += '<div class="row"><span style="flex:1">데스크에 전달</span><span class="cap">박도윤 결석, 보호자 문자 보냄</span><span class="tog on"></span></div>'
ed += '<div class="drawer-foot"><span class="cap">이 반 중간 피드백 2명 남음, 12/19까지</span><span class="sp"></span>'+btn("나중에 쓰기","ghost")+btn("기록 저장","ink")+'</div></div>'
add("강사","t-class-end","수업 종료 · 기록 팝업","끝나는 시각에 뜹니다. 진도는 교안 순서로 미리 채우고, 자유 기록과 학생별 메모만 쓰면 됩니다. 결석·문자 내용은 데스크 전달에 자동으로 들어갑니다. [나중에 쓰기]는 강사 홈 ‘기록 안 쓴 수업’에 남습니다.",f'<div class="overlay screen">{desk("teacher","dashboard",inner)}<div class="scrim"></div>{ed}</div>')

# 미리 보강(당겨서 하는 보강) 등록: 보호자 선택 범위를 벗어난 예외는 강사·데스크가 직접 등록
ad = '<div class="dialog" style="width:520px"><b class="h3" style="font-size:19px">미리 보강 등록</b><span class="sub">결석 예정인 수업을 그 전에 보강합니다. 보호자 선택 규칙(다음 주·다다음 주) 밖의 예외입니다.</span>'
ad += '<div class="fgrid">'+field("학생",chip("서지우","초5"))+field("빠질 수업","12/19 토 17:00 정규 수업")+'</div>'
ad += '<div class="fgrid">'+field("보강 날짜","12/15 화")+field("시간","15:00, 2강의실")+'</div>'
ad += field("사유","가족 여행으로 12/19 결석 예정, 보호자 전화 요청")
ad += '<div class="row"><span style="flex:1">보호자에게 문자로 알리기</span><span class="tog on"></span></div>'
ad += '<div class="drawer-foot"><span class="sp"></span>'+btn("취소","ghost")+btn("보강 등록","ink")+'</div></div>'
add("강사","t-makeup-advance","미리 보강 등록","당겨서 하는 보강은 보호자 링크에서 고를 수 없으니 강사·데스크가 등록합니다. 빠질 수업의 출결은 미리 ‘보강 완료’로 연결됩니다.",f'<div class="overlay screen">{desk("teacher","dashboard",inner)}<div class="scrim"></div>{ad}</div>')

# ================= 학생 =================
def hstations(k, labels, cur):
    p = (cur/(len(labels)-1))*100
    return f'<div class="stations c-{k}" style="--p:{p:.0f}%">' + "".join(f'<div class="st{" p" if i<cur else " c" if i==cur else ""}" style="width:84px"><i></i>{l}</div>' for i,l in enumerate(labels)) + '</div>'
cont = f'<section class="panel" style="flex-direction:row;align-items:center;gap:24px;padding:24px 28px"><span class="bar c-python" style="height:96px;width:6px"></span><div class="col" style="gap:6px;flex:1">{lane("python","Python AI Studio 1 · 원리 체화 · 7강")}<h2 style="font-size:24px">while로 숫자 맞히기 게임 만들기</h2><span class="sub" style="font-size:16px">실습 5개 중 3개 완료</span></div><div class="col" style="align-items:flex-end;gap:8px">{btn("이어서 학습","primary")}</div></section>'
route = panel("내 커리큘럼",None,"",'<span class="sub">Python AI Studio 1 · 원리 체화 단계</span><div style="padding:8px 0">'+hstations("python",["공통 입문","PY1 기본기","PY1 원리","PY1 미션","PY2","PY3","Data KOAI 1"],2)+'</div><div class="row"><span class="cap" style="flex:1">12/19 학원 자체 테스트를 통과하면 Python AI Studio 2로 올라갑니다</span></div>')
sch = panel("출결·보강 일정",None,"","".join(f'<div class="row"><b style="width:120px">{d}</b>{b(l,t)}<span>{x}</span></div>' for d,l,t,x in [("12/6 토 17:00","수업","neu","1강의실"),("12/12 금","결석 예정","warn","가족 행사"),("12/13 토 14:00","보강","prog","7강 보강 · 2강의실")]))
mw = panel("포트폴리오",None,"",'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">'+"".join(f'<div class="work"><div class="thumb">{t}</div><div class="meta"><b>{n}</b>{b(s_,tn)}</div></div>' for n,t,s_,tn in [("별 패턴","GitHub","공개됨","done"),("숫자 맞히기","GitHub","확인 중","prog"),("내 소개 카드","스크래치","공개됨","done")])+'</div><div class="row"><span class="sp"></span>'+btn("모두 보기","ghost",True)+btn("작품 올리기","secondary",True)+'</div>')
inner = '<h1 style="font-size:24px">대시보드</h1>' + cont + route + f'<div class="grid2s" style="grid-template-columns:1fr 1fr">{sch}{mw}</div>'
sc = ph("커리큘럼","Python AI Studio 1 원리 체화 단계") + '<section class="panel flush"><iframe class="cfr" src="curriculum/index.html?embed&ro&me=pas1&done=intro" style="height:820px" title="커리큘럼"></iframe></section>'
add("학생","s-curriculum","커리큘럼","학생도 같은 보드를 봅니다. 트랙 색은 그대로, 지금 과정은 주황 테두리. 보기 전용.",desk("student","path",sc))
add("학생","s-home","학생 홈","이어서 학습 하나가 맨 위. 로드맵 대신 새 커리큘럼 노선 위의 현재 역을 보여 줍니다.",desk("student","dashboard",inner))
ty = '<section class="panel" style="gap:20px;padding:28px"><div class="row">'+pills(["한글 짧은글","영어","파이썬 코드"],2)+'<span class="sp"></span><div class="row" style="gap:24px"><div class="fig"><b class="num">182</b><small>현재 타/분</small></div><div class="fig"><b class="num">96%</b><small>정확도</small></div><div class="fig"><b class="num">214</b><small>최고 기록</small></div></div></div>'
ty += '<div class="typing"><span class="ok">for i in range(1, 11):</span><br><span class="ok">    if i % 2 == </span><span class="cur">0</span>:<br>        print(i)</div><div class="input ph" style="font-family:ui-monospace,monospace">여기에 입력을 시작하세요</div><span class="cap">틀린 글자는 빨간 밑줄 · 다음 키는 아래 키보드에 표시</span></section>'
inner = ph("타자 연습","이번 주 연습 4회 · 최고 214타",btn("기록 보기")) + ty
add("학생","s-typing","타자 연습","코드 타자는 지금 배우는 과정의 코드에서 문장을 가져옵니다.",desk("student","typing",inner))
PF = [("common","공통 입문",[("고양이 미로","스크래치","10/12 · 중급","scratch.mit.edu/projects/918204","공개됨","done"),("구구단 퀴즈","엔트리","9/28 · 기본","playentry.org/project/66f1…","공개됨","done")]),
      ("python","Python AI Studio 1",[("숫자 맞히기 게임","GitHub","12/5 · 7강","github.com/jiwoo-s/guess-number","확인 중","prog"),("별 패턴 그리기","GitHub","11/30 · 5강","github.com/jiwoo-s/turtle-stars","공개됨","done"),("내 소개 카드","GitHub","11/9 · 2강","github.com/jiwoo-s/about-me","고쳐 주세요","warn")])]
wl = '<section class="panel" style="gap:18px"><div class="row"><span class="sp"></span>'+pills(["전체 5","바로 실행 3","영상 1","확인 대기 1"],0)+'</div>'
for k,cname,items in PF:
    wl += f'<div class="col" style="gap:10px"><div class="lanehead c-{k}"><i></i>{cname}<span class="cap" style="font-weight:400">작품 {len(items)}</span></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">'
    for n,plat,d,u,s_,tn in items:
        wl += f'<div class="work"><div class="thumb">{plat} 미리보기</div><div class="meta" style="gap:6px"><div class="row"><b style="flex:1">{n}</b><span class="btn icon" style="height:24px">⋯</span></div><div class="row"><span class="link" style="border:none;padding:0"><span class="k">{plat}</span></span><span class="cap">{d}</span></div>{b(s_,tn)}</div></div>'
    wl += '</div></div>'
wl += '</section>'
wf = '<section class="panel" style="gap:14px"><div class="row"><b class="h3">프로젝트 올리기</b><span class="sp"></span><span class="btn icon">×</span></div>'
wf += '<div class="field"><label>만든 도구</label><div class="input">스크래치</div><span class="hint">스크래치 · 엔트리 · turtle · pygame · Streamlit · tkinter · PyQt · 기타</span></div>'
wf += '<div class="field"><label>스크래치 프로젝트 주소</label><div class="input">https://scratch.mit.edu/projects/921377</div></div>'
wf += '<div class="row" style="border:1px solid var(--done);background:var(--done-bg);border-radius:8px;padding:10px;gap:12px;align-items:flex-start"><div class="thumb" style="width:96px;aspect-ratio:4/3;border-radius:4px;flex:none">썸네일</div><div class="col" style="gap:2px"><b>펭귄 눈싸움 게임</b><span class="cap">스크래치 공유 프로젝트 · 12/4 수정</span></div></div>'
wf += field("제목","펭귄 눈싸움 게임")
wf += field("작품 설명","방향키로 펭귄을 움직여 눈덩이를 피하는 게임이에요. 점수 변수와 복제 블록으로 눈덩이를 계속 만들었어요.",ta=True,hint="무엇을 만들었고 어디가 어려웠는지")
wf += field("과정",'<span class="lane c-common">공통 입문 · 중급</span>',hint="지금 배우는 과정으로 자동 선택")
wf += '<div class="row"><span class="b done">바로 실행</span><span class="cap">포트폴리오에서 스크래치 플레이어로 열립니다</span></div><div class="field"><label>실행 영상 (선택)</label><div class="drop"><span class="cap">영상 파일 끌어 놓기 · 2분, 200MB까지</span></div></div>'
wf += '<div class="drawer-foot">'+btn("선생님께 보내기","primary")+btn("임시 저장","ghost")+'</div></section>'
inner = ph("내 포트폴리오","작품 5개 · 확인 중 1개 · 고쳐 줄 것 1개",btn("프로젝트 올리기","secondary")) + f'<div class="grid2s" style="grid-template-columns:1fr 440px">{wl}{wf}</div>'
add("학생","s-works","포트폴리오 · 프로젝트 올리기","스크래치·엔트리·GitHub 프로젝트를 주소로 올리면 제목과 미리보기를 가져옵니다. 커리큘럼 과정별로 쌓여 포트폴리오가 됩니다.",desk("student","mywork",inner))

# ================= 학부모 (모바일) =================
def phone(inner, nav=None, top=True):
    t = '<div class="ptop"><span class="mark">LOGO</span><div><b>서지우 학생</b><small>예시 학원</small></div></div>' if top else ""
    n = "" if nav is None else '<div class="pnav">' + "".join(f'<span class="{"on" if i==nav else ""}">{x}</span>' for i,x in enumerate(["홈","리포트","커리큘럼","포트폴리오","일정"])) + '</div>'
    return f'<div class="screen phone">{t}<div class="pbody">{inner}</div>{n}</div>'
enter = '<div style="padding:24px 0 8px" class="col"><span class="mark" style="width:44px;height:44px">LOGO</span><h1 style="font-size:22px;line-height:1.4">예시 학원<br>우리 아이 학습 기록</h1></div>'
enter += field("학생 이름","서지우") + field("보호자 휴대폰 번호 끝 4자리","2381") + '<span class="btn primary" style="height:48px;justify-content:center">확인하고 들어가기</span><span class="cap" style="line-height:1.6">5번 틀리면 잠깁니다. 잠기면 학원으로 연락해 주세요.</span>'
add("학부모 (모바일)","p-enter","입장 확인","로그인 없이 링크의 키 + 학생 이름(+ 번호 끝 4자리)으로 들어옵니다.",phone(enter,top=False))
err = '<div style="padding:24px 0 8px" class="col"><h1 style="font-size:22px">학생 이름이 맞지 않습니다</h1><p class="sub" style="font-size:15px;line-height:1.6">남은 횟수 2번</p></div>' + field("학생 이름","서지후") + '' + field("보호자 휴대폰 번호 끝 4자리","2381") + '<span class="btn primary" style="height:48px;justify-content:center">다시 확인</span><div class="pcard"><b>링크가 열리지 않으면</b><span class="sub">학원에 연락하면 새 링크를 보내 드립니다.</span><span class="keyline">02-000-0000</span></div>'
add("학부모 (모바일)","p-error","입장 실패·만료","틀린 횟수와 학원 연락처를 보여 줍니다. 만료·닫힌 링크도 같은 화면 아래쪽에 안내합니다.",phone(err,top=False))
home = '<div class="pcard"><div class="row"><b style="font-size:16px;flex:1">중간 리포트 · 12월 18일</b>'+b("새 리포트","prog")+'</div><p style="line-height:1.6">터틀 그래픽으로 반복 패턴 미션을 마쳤고 변수·조건·반복을 섞어 쓰는 데 익숙해졌습니다…</p><span class="btn secondary" style="justify-content:center">이 리포트 읽기</span></div>'
home += '<div class="pcard" style="gap:0"><dl class="kv" style="grid-template-columns:72px 1fr;gap:10px 12px"><dt>출석</dt><dd><b class="num">7/9회</b> <span class="cap">결석 2회, 보강 1회 예정</span></dd><dt>다음 수업</dt><dd><b>12/5 토 17:00</b> <span class="cap">1강의실, 김강사</span></dd></dl></div>'
home += '<div class="pcard"><div class="row"><b style="flex:1">보강</b>'+b("날짜 선택 필요","act")+'</div><span>11/28 토 결석한 수업</span><span class="cap">12/1부터 12/13 사이에서 고를 수 있어요</span><span class="btn ink" style="justify-content:center;height:44px">보강 날짜 고르기</span></div>'
home += '<div class="pcard"><b>커리큘럼 위치</b><div class="vstations">' + "".join(f'<div class="vst c-python{" p" if i<2 else " c" if i==2 else ""}"><i></i><div class="t"><b>{a}</b><span class="cap">{s}</span></div></div>' for i,(a,s) in enumerate([("공통 입문","완료 · 2025년 10월"),("Python AI Studio 1 · 기본기","완료 · 11월"),("Python AI Studio 1 · 원리 체화","지금 · 터틀·리스트"),("미션 프로젝트","다음 · 레벨업 테스트 12/19"),("Python AI Studio 2","Streamlit 웹 · PyQt 앱")])) + '</div><span class="btn secondary" style="justify-content:center">커리큘럼 전체 보기</span></div>'
add("학부모 (모바일)","p-home","홈","리포트 → 출석 → 보강 → 커리큘럼 위치 순서. 버튼은 [이 리포트 읽기]처럼 무엇이 열리는지 적습니다. 보강 날짜를 골라야 하면 보강 카드가 ‘날짜 선택 필요’로 바뀝니다.",phone(home,0))
rep = '<div class="sel"><b>2026 겨울학기 중간 리포트</b><span class="cap">12/18</span></div>'
rep += '<div class="col" style="gap:4px"><h1 style="font-size:22px">서지우 학생 학습 리포트</h1><span class="cap">Python AI Studio 1, 김강사 작성</span></div>'
for t,x in [("이번 시기 학습","터틀 그래픽으로 반복 패턴을 그리는 미션을 마쳤고, 변수·조건·반복을 섞어 쓰는 데 익숙해졌습니다. 리스트는 아직 인덱스를 헷갈려 해서 다음 2주 동안 반복 연습합니다."),("잘하는 점","아이디어를 먼저 마인드맵으로 정리하고 코드로 옮기는 습관이 생겼습니다."),("다음 목표","리스트·딕셔너리로 미니 게임 점수판 만들기. 12/19 학원 자체 테스트를 통과하면 Python AI Studio 2로 올라갑니다.")]:
    rep += f'<div class="pcard"><b>{t}</b><p style="line-height:1.7;font-size:15px">{x}</p></div>'
rep += '<div class="pcard"><b>출석</b><div class="row" style="gap:4px">'+'<span class="wk">'+"".join({"o":'<i class="o">출</i>',"x":'<i class="n">결</i>',"m":'<i class="n" style="box-shadow:inset 0 0 0 1px var(--prog);color:var(--prog)">보</i>'}[c] for c in "ooooxmooo")+'</span>'+'</div><span class="cap">9회 중 7회 출석 · 결석 2회 중 1회 보강 예정</span></div>'
rep += '<div class="pcard"><b>함께 보는 작품</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'+"".join(f'<div class="work"><div class="thumb">{t}</div><div class="meta"><b>{n}</b></div></div>' for n,t in [("별 패턴 그리기","터틀 그래픽"),("숫자 맞히기","실행 화면")])+'</div></div>'
add("학부모 (모바일)","p-report","리포트","강사가 검토한 AI 리포트. 맨 위 선택 상자로 지난 학기·다른 수업의 리포트를 고릅니다. 문단·출석 칸·작품으로 짧게 읽힙니다.",phone(rep,1))
works = '<div class="col" style="gap:4px"><h1 style="font-size:20px">포트폴리오</h1><span class="cap">작품 4개</span></div>'
works += '<div class="work"><div class="thumb play" style="aspect-ratio:16/10">turtle 실행</div><div class="meta" style="gap:8px"><div class="row"><b style="font-size:16px;flex:1">별 패턴 그리기</b><span class="cap">대표</span></div><span class="cap">Python AI Studio 1 · 11/30</span><p style="line-height:1.6">“반복문 두 개를 겹쳐서 크기가 다른 별을 그렸어요.” <span class="cap">— 지우</span></p><div class="row"><span class="btn ink sm">실행해 보기</span><span class="link" style="flex:1"><span class="k">GitHub</span><span class="u">turtle-stars</span></span></div><span class="cap" style="line-height:1.6">강사 한마디 · 반복 횟수를 변수로 바꿔 보는 응용까지 스스로 했어요.</span></div></div>'
works += '<div class="vstations">'
for i,(k,c,items) in enumerate([("python","Python AI Studio 1 · 지금",[("숫자 맞히기","GitHub"),("내 소개 카드","영상")]),("common","공통 입문 · 2025년 완료",[("고양이 미로","스크래치"),("구구단 퀴즈","엔트리")])]):
    works += f'<div class="vst c-{k}{" c" if i==0 else " p"}"><i></i><div class="col" style="gap:8px;flex:1"><b>{c}</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' + "".join(f'<div class="work"><div class="thumb{" play" if pl=="영상" else ""}">{pl}</div><div class="meta"><b style="font-size:13px">{n}</b><span class="link" style="border:none;padding:0"><span class="k">{pl}</span></span></div></div>' for n,pl in items) + '</div></div></div>'
works += '</div>'
PQ = "curriculum/index.html?embed&ro&me=pas1&done=intro&path=intro,pas1,pas2,pas3"
pc = f'<iframe class="cfr" src="{PQ}" style="height:700px" title="커리큘럼"></iframe>'
add("학부모 (모바일)","p-curriculum","커리큘럼","같은 보드를 휴대폰 폭에 맞게 90° 돌린 세로 보드. 트랙 색은 그대로 두고 지금 과정은 주황 실선, 다음 과정은 검정 점선 테두리로만 구분합니다. 보드가 그림처럼 보여 누를 수 있다는 걸 모를 수 있어서, 맨 위에 지금 과정 요약과 [배우는 내용 보기] 버튼을 두고 카드마다 › 표시를 붙였습니다. 시간은 위→아래로 흐르고, 왼쪽 열은 AI Studio→메이커, 오른쪽 열은 Python→AI·데이터. 갈라짐·점선·Python AI Studio 3→M4 합류 화살표는 PC 보드와 같은 데이터로 그립니다. 우리 아이의 마친 과정·지금·다음 과정이 흐름 위에 표시되고, 카드를 누르면 상세가 열립니다.",phone(pc,2).replace('class="pbody"','class="pbody flush"'))
pcd = f'<iframe class="cfr" src="{PQ}&open=pas1" style="height:700px" title="과정 상세"></iframe>'
add("학부모 (모바일)","p-curriculum-detail","커리큘럼 · 과정 상세","카드를 누르면 원본 페이지의 상세 시트가 휴대폰 화면에 맞게 열립니다.",phone(pcd,2).replace('class="pbody"','class="pbody flush"'))
add("학부모 (모바일)","p-works","포트폴리오","강사가 확인한 작품이 커리큘럼 노선을 따라 쌓입니다. 대표 작품 하나를 크게, 학생 설명·링크·강사 한마디와 함께.",phone(works,3))

# 홈 진입 시 보강 안내 (바텀 시트)
home2 = '<div class="pcard"><div class="row"><b style="font-size:16px;flex:1">이번 학기 리포트</b><span class="cap">준비 중</span></div><span>중간 리포트는 12/18에 올라와요.</span><span class="btn secondary" style="justify-content:center">지난 리포트 보기</span></div>' + home[home.index('<div class="pcard" style="gap:0">'):]
msh = '<div class="pscrim"></div><div class="psheet"><b style="font-size:18px">보강 날짜를 골라 주세요</b><p style="line-height:1.6;margin:0">11월 28일(토) Python AI Studio 1 수업에 결석했어요. 12/1부터 12/13 사이 학원 수업 시간 중에서 보강 날짜를 고를 수 있습니다.</p><span class="btn ink" style="justify-content:center;height:48px">보강 날짜 고르기</span><span class="btn ghost" style="justify-content:center">나중에</span></div>'
add("학부모 (모바일)","p-home-makeup","홈 · 보강 안내","보강을 골라야 할 결석이 있으면 링크로 들어왔을 때 아래에서 안내가 올라옵니다. [나중에]를 눌러도 홈의 보강 카드와 일정 탭에 남습니다. 뒤 화면은 리포트가 아직 없는 때의 홈: 버튼이 [지난 리포트 보기]로 바뀝니다.",phone(home2+msh,0).replace('</div><div class="pnav">','</div><div class="pnav">'))

# 일정 탭
sch = '<div class="col" style="gap:4px"><h1 style="font-size:20px">일정</h1><span class="cap">Python AI Studio 1, 매주 토 17:00</span></div>'
sch += '<div class="pcard" style="border:2px solid var(--act)"><div class="row"><b style="flex:1">보강 날짜 선택</b>'+b("선택 필요","act")+'</div><span>11/28 토 결석</span><span class="cap">12/1–12/13 중에서 고를 수 있어요</span><span class="btn ink" style="justify-content:center;height:44px">날짜 고르기</span></div>'
sch += '<div class="pcard" style="gap:0"><b style="padding-bottom:6px">다가오는 수업</b>' + "".join(f'<div class="row" style="border-top:1px solid var(--line);padding:10px 0"><b class="num" style="width:92px">{d}</b><span style="flex:1">{t}</span>{x}</div>' for d,t,x in [("12/5 토","17:00 정규 수업",""),("12/9 수","15:00 보강, 11/21 결석분",b("보강","prog")),("12/12 토","17:00 정규 수업",""),("12/19 토","17:00 레벨업 테스트","")]) + '</div>'
sch += '<div class="pcard" style="gap:0"><b style="padding-bottom:6px">지난 보강</b><div class="row" style="border-top:1px solid var(--line);padding:10px 0"><b class="num" style="width:92px">11/11 수</b><span style="flex:1">10/31 결석분</span><span class="cap">보강 출석</span></div></div>'
add("학부모 (모바일)","p-schedule","일정","정규 수업·보강·테스트를 날짜순으로. 골라야 할 보강이 있으면 맨 위에 둡니다.",phone(sch,4))

# 보강 날짜 고르기
mk = '<div class="col" style="gap:4px"><span class="cap">11/28 토 결석분 보강</span><h1 style="font-size:20px">보강 날짜 고르기</h1><span class="cap" style="line-height:1.6">학원에 같은 과정 수업이 있는 시간만 보입니다. 결석한 주의 다음 주와 그다음 주에서 고를 수 있어요.</span></div>'
for wk,days in [("다음 주 11/30–12/6",[("12/1 화",[("15:00",""),]),("12/2 수",[("15:00",""),("17:00","on"),("19:00","")]),("12/3 목",[("17:00",""),("19:00","")]),("12/4 금",[("16:00",""),("18:00","")]),("12/5 토",[("13:00",""),("15:00","")])]),("다다음 주 12/7–12/13",[("12/8 화",[("15:00",""),("17:00","")]),("12/9 수",[("15:00",""),("17:00",""),("19:00","")])])]:
    mk += f'<div class="col" style="gap:0"><b style="padding:6px 0">{wk}</b>' + "".join(f'<div class="day"><b>{d}</b><div class="slots">' + "".join(f'<span class="slot2 {c}">{t}</span>' for t,c in sl) + '</div></div>' for d,sl in days) + '</div>'
mk += '<span class="cap" style="text-align:center">아래로 더 있어요</span>'
mk += '<div class="pcard" style="position:sticky;bottom:0;gap:8px"><span>12/2 수 17:00, 2강의실</span><span class="btn ink" style="justify-content:center;height:48px">이 시간으로 보강 신청</span><span class="cap">수업 전날까지 바꿀 수 있어요</span></div>'
add("학부모 (모바일)","p-makeup-pick","보강 날짜 고르기","평일 포함, 학원에 같은 과정 수업이 있는 시간만 고를 수 있습니다. 범위는 결석한 주의 다음 주와 다다음 주.",phone(mk,4))

# 리포트 고르기 (지난 학기·다른 수업)
rl = rep + '<div class="pscrim"></div><div class="psheet"><b style="font-size:17px">리포트 고르기</b>' + "".join(f'<div class="row" style="border-top:1px solid var(--line);padding:12px 0;{"font-weight:700" if on else ""}"><div class="col" style="gap:2px;flex:1"><span>{t}</span><span class="cap" style="font-weight:400">{c}</span></div>{"<span class=cap>보는 중</span>" if on else ""}</div>' for t,c,on in [("2026 겨울학기 중간 리포트","Python AI Studio 1, 12/18",True),("2026 겨울학기 종료 리포트","2/20 올라올 예정",False),("2026 가을학기 종료 리포트","Python AI Studio 1, 11/21",False),("2026 가을학기 중간 리포트","Python AI Studio 1, 10/10",False),("2026 여름학기 종료 리포트","공통 입문, 8/22",False)]) + '</div>'
add("학부모 (모바일)","p-report-list","리포트 · 지난 리포트","선택 상자를 누르면 학기별·수업별 리포트 목록이 올라옵니다. 아직 안 올라온 리포트는 예정일만 보여 줍니다.",phone(rl,1))

# ---------- render ----------
groups = []
for g,*_ in SCREENS:
    if g not in groups: groups.append(g)
out = [CSS, '<div class="cat fit" id="cat"><header class="cat-head"><h1>캠퍼스 화면 시안</h1><p>관리자·강사·학생·학부모 화면. 결제 메뉴는 숨김. 이름과 번호는 예시입니다.</p><nav class="toc">']
for g,sid,t,_,_ in SCREENS: out.append(f'<a href="#{sid}">{E(t)}</a>')
out.append('</nav></header>')
for g in groups:
    out.append(f'<h2 class="group-title">{E(g)}</h2>')
    for gg,sid,t,cap,h in SCREENS:
        if gg!=g: continue
        out.append(f'<section class="shot" id="{sid}"><div class="shot-cap"><h3>{E(t)}</h3><p>{E(cap)}</p></div><div class="viewport">{h.replace(" · ", '<span class="gap"></span>')}</div></section>')
out.append('</div>')
out.append("""<script>
(function(){var cat=document.getElementById('cat');function fit(){document.querySelectorAll('.viewport').forEach(function(v){var s=v.querySelector('.screen');if(!s)return;var avail=v.clientWidth-2;var z=Math.min(1,avail/ (s.classList.contains('phone')?390:1440));v.style.setProperty('--z',z.toFixed(3));});}
window.addEventListener('resize',fit);fit();})();
</script>""")
open(OUT,"w").write("\n".join(out))
print("screens", len(SCREENS))
