/* 01-02 망령 「저건 어디까지나 초안이고 전체적으로 더 개선할 부분들은 다 검토해」 「디자인들을 전체적으로 완전히 개선해줘」:
   화면 테마 넷(P5 예고장 · 미사그 심야 도서관 · 화이트 맑은 종이 · 동양풍 한지와 먹)의 css 를 한 벌로 만든다.
     node tools/themes.js . ../mangketmon-notes  →  두 저장소의 css/themes.css
   칼데아(cd)는 css/chaldea.css 그대로 쓴다. 테마 이름과 차례는 js/vtlist.js.

   짜임새: 부품 모양은 parts() 한 벌, 테마마다 다른 것은 KITS 의 값(--t-…)과 motif() 의 장식뿐이다. 새 칸은 parts() 에 한 번만 적는다.
   색은 모두 「화면에 보일 색」으로 적는다. 밝은 테마(light)는 html[data-lt] 가 화면 전체의 밝기를 뒤집으므로(css/vtheme.css) tone() 이 뒤집히기 전 값으로 바꿔 준다.
   배경 그림을 깐 무대(.rpstage.hasbg)는 한 번 더 뒤집혀 제 색으로 보이므로 그 안에서는 보일 색을 그대로 쓴다.

   지켜야 하는 것 (지난 결정):
   · 무대(.rpstage) 안에서는 흐린 그림자 · 글자 그림자를 쓰지 않는다 — 기울인 말풍선 글자가 자글거린다 (10-31 · 11-03)
   · 바탕에 svg 필터 · background-attachment:fixed 를 쓰지 않는다 (10-31)
   · 밝은 테마는 없는 굵기를 흉내 내지 않고 꾸밈 글꼴(Black Han Sans · Do Hyeon)도 쓰지 않는다 (12-01)
   · 화자 색을 직접 넣은 말풍선(style 에 background)은 건드리지 않는다 (12-01) */
'use strict';
const fs = require('fs');
const path = require('path');

/* 화면 = hue-rotate(180deg)(invert(색)). 보일 색에서 거꾸로 셈한다: 뒤집히기 전 = 1 − M·보일 색 (M = hue-rotate 180° 행렬, 두 번 하면 제자리) */
const HUE180 = [
  [-0.574, 1.43, 0.144],
  [0.426, 0.43, 0.144],
  [0.426, 1.43, -0.856]
];
const clamp = v => Math.min(1, Math.max(0, v));
const before = rgb => HUE180.map(row => Math.round(clamp(1 - row.reduce((sum, k, i) => sum + (k * rgb[i]) / 255, 0)) * 255));
const hexRgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
/* '#rrggbb' 또는 '#rrggbb/0.3'(투명도) → rgba */
function tone(color, flip) {
  const [hex, alpha = '1'] = color.split('/');
  const rgb = hexRgb(hex);
  return `rgba(${(flip ? before(rgb) : rgb).join(',')},${alpha})`;
}

const SERIF = "'Noto Serif KR','Noto Sans KR',serif";
const PRETENDARD = "'Pretendard Variable',Pretendard,'Noto Sans KR',system-ui,sans-serif";
const FONTS = [
  "@import url('https://fonts.googleapis.com/css2?family=Anton&family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@500;600;700;900&display=swap');",
  "@import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css');"
];

/* 테마 하나의 생김새.
   바탕 bg · 위 띠 bar · 판 panel/panel2 · 선 line(옅게)/line2(또렷) · 글자 ink/ink2/mute
   강조 acc(고른 것 · 으뜸 단추) 위 글자 accInk · 둘째 강조 acc2(옛 노랑 자리 — 넓은 칠과 글자에 다 쓰인다) · 종이 머리 paper/paperInk
   말풍선 bub/bubInk · 경고 bad · 모서리 r · 제목 글꼴 head 와 굵기 */
const KITS = {
  p5: {
    bg: '#0c0b0d', bar: '#000000', panel: '#19181b', panel2: '#111012', field: '#0a090b',
    line: '#ffffff/0.14', line2: '#ffffff/0.36', ink: '#f4f1ee', ink2: '#d0c9c7', mute: '#978f8e',
    acc: '#e5001a', accInk: '#ffffff', acc2: '#f4f1ee', acc2Ink: '#0c0b0d', hover: '#ffffff/0.1',
    paper: '#f4f1ee', paperInk: '#0c0b0d', bub: '#f4f1ee', bubInk: '#0c0b0d', bad: '#ff4b5c',
    ok: '#3ddc84', yel: '#ffd12e', blue: '#63b0ff', accText: '#ff3b50', left: '#2f7fd6', right: '#e5001a', sideInk: '#ffffff',
    shade: '#000000/0.7', bubMute: '#6b6462', num: "Anton,var(--t-head)", rp: 0,
    stage: () => 'radial-gradient(at 50% 60%,#3a0710,#0c0b0d 75%)',
    r: 0, head: 'var(--head)', headWeight: 400, button: 'var(--font)', buttonWeight: 700, slant: true
  },
  mm: {
    bg: '#120e0b', bar: '#0e0b08', panel: '#1f1813', panel2: '#17120e', field: '#0f0c09',
    line: '#cfae6e/0.2', line2: '#8a7145', ink: '#efe5d0', ink2: '#cfc1a2', mute: '#a5967c',
    acc: '#7f1a27', accInk: '#f8ecd6', acc2: '#cfae6e', acc2Ink: '#1a130c', hover: '#cfae6e/0.12',
    paper: '#ebe0c7', paperInk: '#1c150e', bub: '#2a211a', bubInk: '#efe5d0', bad: '#e8707a',
    ok: '#8fc98a', yel: '#e3bf6f', blue: '#8fb7d8', accText: '#e0909a', left: '#3f6f9c', right: '#9c2c38', sideInk: '#ffffff',
    shade: '#000000/0.6', bubMute: '#a5967c', num: SERIF, rp: 4,
    stage: () => 'radial-gradient(at 50% 40%,#3a2a1a,#120e0b 78%)',
    r: 3, head: SERIF, headWeight: 700, button: SERIF, buttonWeight: 700
  },
  wh: {
    light: true,
    bg: '#f3f6fb', bar: '#ffffff', panel: '#ffffff', panel2: '#f7f9fd', field: '#ffffff',
    line: '#d9e0ec', line2: '#aab6ca', ink: '#151c2b', ink2: '#3b465a', mute: '#65718a',
    acc: '#1d5fd1', accInk: '#ffffff', acc2: '#1d5fd1', acc2Ink: '#ffffff', hover: '#1d5fd1/0.08',
    paper: '#e6eefb', paperInk: '#123a80', bub: '#ffffff', bubInk: '#151c2b', bad: '#c6283a',
    ok: '#137a45', yel: '#9a6200', blue: '#1d5fd1', accText: '#1d5fd1', left: '#2f6fd0', right: '#d0394d', sideInk: '#ffffff',
    shade: '#1b2b4d/0.18', bubMute: '#65718a', num: PRETENDARD, rp: 12,
    stage: c => `linear-gradient(${c('panel')},${c('paper')})`,
    r: 8, head: PRETENDARD, headWeight: 700, button: PRETENDARD, buttonWeight: 600
  },
  sg: {
    light: true,
    bg: '#efe7d6', bar: '#f6f0e3', panel: '#faf5ea', panel2: '#f3ebdb', field: '#fdfaf2',
    line: '#d3c5aa', line2: '#8c7b62', ink: '#1f1913', ink2: '#463a2e', mute: '#756650',
    acc: '#2b2420', accInk: '#faf5ea', acc2: '#2b2420', acc2Ink: '#faf5ea', hover: '#2b2420/0.07',
    paper: '#e6dac1', paperInk: '#1f1913', bub: '#fdfaf2', bubInk: '#1f1913', bad: '#b3261e',
    ok: '#2f6b3c', yel: '#8a5a12', blue: '#2b4c7e', seal: '#b3261e', accText: '#a5342b', left: '#2b4c7e', right: '#a5342b', sideInk: '#ffffff',
    shade: '#3a2c1a/0.25', bubMute: '#756650', num: SERIF, rp: 2,
    stage: c => `linear-gradient(${c('panel')},${c('paper')})`,
    r: 2, head: SERIF, headWeight: 700, button: SERIF, buttonWeight: 600
  }
};
const COLORS = Object.keys(KITS.p5).filter(name => typeof KITS.p5[name] === 'string' && KITS.p5[name][0] === '#');
const root = key => `html[data-vt="${key}"]`;
const colorVars = (kit, flip) => COLORS.map(name => `--t-${name}:${tone(kit[name], flip)}`).join(';');

/* 세션 노트의 종이 판(인물 카드 · 학생증 · 서류철): 어느 테마에서나 같은 종이 색이라 밝은 테마에서는 통째로 되돌린다(세션 노트 css/vtheme.css) — 그 안의 단추도 보일 색 그대로 */
const PAPER_PIECES = '.enti.ew,.enti.el,.idcard,.pccard,.entcard,.card.entd,.ux-sec,.mkr,.pmc.u';
const PAPER_INK =
  '--t-ink:#1a140d;--t-ink2:#4a3f30;--t-mute:#7a6a50;--t-line:#c9b994;--t-line2:#a8936a;--t-panel:#efe6d2;--t-panel2:#e9dfc8;--t-field:#f7f0e0;--t-hover:rgba(110,16,25,.1);--t-blue:#1f4f86;--t-yel:#7a5410;--t-ok:#2b6b3c;--t-bad:#a3182a;--t-accText:#8f1a26';
/* 꾸밈 「대학」의 종이 판은 제 모양을 쓴다 (특정도를 올리지 않게 :where) */
const NOT_PAPER = `:where(:not(html[data-skin="univ"] :is(${PAPER_PIECES})))`;
/* 밝은 테마에서 그림 글자(🔔 📁 🎲 …)가 든 단추는 뒤집히면 빛깔이 바뀐다 → 단추째 되돌리고 보일 색을 그대로 준다.
   이미 통째로 되돌린 종이 판 안에 있는 것은 뺀다 (두 번 되돌리지 않게) */
const EMOJI_PIECES = '.top .btn,.top .bell,.phone .ptitle .btn,.prpslot .plog,.mebtns .btn,.rpbtns .btn,.btn.rpemo,.spk.folder i,.visb';
const TURNED = ':is(.enti.eid,.cb-sizer,.cb-dossier,.shelf,.shelfm,.rpstage.hasbg)';
/* 화면 가득 덮는 연출(VS · 경고 · 컷인 · 진화): 밝은 테마에서도 제 빛깔로 — 전에는 검은 몬스터볼 · 분홍 경고가 됐다 */
const SHOWS = '.c2,.v3,.r3,.cutov,.phov,.dg-cut';
const PICTURES = ':is(img,[style*="url("],[style*="background"])';
function emojiPieces() {
  const outside = `:where(:not(${TURNED} *,html[data-skin="univ"] :is(${PAPER_PIECES}) *))`;
  const pieces = `${EMOJI_PIECES},${SHOWS}`.split(',').map(one => `html[data-lt] ${one}${outside}`);
  return [`${pieces.join(',')}{filter:invert(1) hue-rotate(180deg)}`, `${pieces.map(one => `${one} ${PICTURES}`).join(',')}{filter:none!important}`];
}
/* 기본 화면(css/app.css)의 색 변수를 테마 값에 잇는다 — 따로 적지 않은 칸은 이걸로 따라온다 */
function variables(key, kit) {
  const S = root(key);
  const c = name => tone(kit[name] || name, kit.light);
  const own = `${colorVars(kit, kit.light)};--t-seal:${tone(kit.seal || kit.acc, kit.light)};--t-r:${kit.r}px;--t-rp:${kit.rp}px;--t-num:${kit.num};--t-stage:${kit.stage(c)};--t-head:${kit.head};--t-hw:${kit.headWeight};--t-btn:${kit.button};--t-bw:${kit.buttonWeight}`;
  const base =
    '--bg:var(--t-bg);--bg2:var(--t-panel2);--panel:var(--t-panel);--panel2:var(--t-panel2);--line:var(--t-line);--line2:var(--t-line2);--fg:var(--t-ink);--fg2:var(--t-ink2);--mute:var(--t-mute);' +
    '--red:var(--t-acc);--red2:var(--t-bad);--ok:var(--t-ok);--yel:var(--t-yel);--yel2:var(--t-acc2);--blue:var(--t-blue);--left:var(--t-left);--right:var(--t-right);--ci-hi:var(--t-acc2);--ci-ink:var(--t-acc2Ink)';
  const straight = kit.slant ? '' : ';--skew:0deg;--cut:none;--slant:none;--ci-font:var(--t-head)';
  const type = kit.light ? `;--font:${key === 'wh' ? PRETENDARD : "'Noto Sans KR',system-ui,sans-serif"}!important;--head:var(--t-head)!important;--lab:var(--t-btn)!important` : '';
  const out = [`${S}{${own};${base}${straight}${type}}`];
  const shown = `${colorVars(kit, false)};--t-seal:${tone(kit.seal || kit.acc, false)};${base}`;
  if (kit.light) out.push(`${S} :is(.rpstage.hasbg,.shelf,.d4win-b iframe,${EMOJI_PIECES},${SHOWS}){${shown}}`);
  out.push(`${S} .enti.eid${key === 'mm' ? '.big' : ''},${S}[data-skin="univ"] :is(${PAPER_PIECES}){${shown};${PAPER_INK}}`);
  return out;
}

/* 바탕 css 에 박아 둔 기울기(skew)를 반듯한 테마에서는 편다 — 기울기 말고 다른 것(자리 옮기기 · 돌리기)은 그대로 둔다.
   컷인 · 발동 연출 · 판정 창처럼 제 모양이 있는 것은 뺀다 */
const KEEP_SLANT = /data-vt|^(from|to)$|^\.(c2|v3|r3|ci|phov|phin|sgb|sgj|sgc|opc|vs-|p-|ev-|cin|dlg|gcfx|clb|dg-cut)|@|%$/;
function straighten(dir) {
  const found = new Map();
  eachRule(dir, (selectors, body) => {
    const shape = body.match(/(?:^|[;{\s])transform:\s*([^;}]*skew[XY]?\([^;}]*)/);
    if (!shape || /skew[XY]?\((var|calc)/.test(shape[1])) return;
    const left = shape[1].replace(/\s*skew[XY]?\((?:[^()]|\([^()]*\))*\)/g, '').replace('!important', '').trim() || 'none';
    for (const one of selectors) if (!KEEP_SLANT.test(one)) found.set(one, left);
  });
  return [...found];
}
/* 12-01 망령 「오른쪽 테마 글자 조정」: 강조색 바탕에 흰 글씨(#fff)를 박아 둔 칸은 밝기를 뒤집으면 검은 글씨가 돼 안 읽힌다 → 글씨를 강조 위 글자색으로 돌린다 */
const ACCENT_BG = /background(-color)?:\s*var\(--red2?[,)]/;
const WHITE_INK = /(^|[;{\s])color:\s*#fff(fff)?\b/;
function onAccent(dir) {
  const found = [];
  eachRule(dir, (selectors, body) => {
    if (!ACCENT_BG.test(body) || !WHITE_INK.test(body)) return;
    for (const one of selectors) if (one && !/data-vt|\.btn|\.bub|^@|^html|^:root/.test(one)) found.push(one);
  });
  return [...new Set(found)];
}
/* 강조색을 글씨로 쓰던 칸(color:var(--red)): 미사그의 포도주색은 어두운 바탕에서, 동양풍의 먹색은 본문과 구별이 안 된다 → 글씨용 강조색으로 */
const ACCENT_INK = /(^|[;{\s])color:\s*var\(--red[,)]/;
function accentInk(dir) {
  const found = [];
  eachRule(dir, (selectors, body) => {
    if (!ACCENT_INK.test(body) || /background(-color)?:\s*(#fff|var\(--(fg|t-))/.test(body)) return;
    for (const one of selectors) if (one && !/data-vt|^@|^html|^:root/.test(one)) found.push(one);
  });
  return [...new Set(found)];
}
/* 01-02 망령 「전체적으로 더 개선할 부분들은 다 검토해」: 바탕 css 에 박아 둔 검정 · 회색 · 흰 칸은 미사그에서는 차갑게, 밝은 테마에서는 회색 · 새까맣게 뜬다
   → 검은 칸은 판 색, 흰 칸(검은 글씨)은 종이 색, 무채색 테두리는 선 색, 딱딱한 그림자는 없앤다.
   :where 로 특정도를 올리지 않아 「고른 것(.on)」 같은 더 자세한 규칙은 그대로 이긴다 */
const PLAIN_FILES = ['app.css', 'sg.css', 'dg_party.css', 'notes.css', 'ux.css', 'blue.css', 'dungeon.css', 'mindmap.css', 'acct.css'];
/* 제 모양이 정해진 것: 무대 · 대사창 · 컷인 · 말풍선 · 휴대폰 · 포켓몬 카드 · 기술 카드 · 튜토리얼 · 단서 카드 */
const OWN_LOOK =
  /data-|#_|^(from|to)$|%$|@|::|\.(rpstage|stand|dname|dtext|dlg|lcover|mon\b|p-|vs-|ev-|cutov|c2|v3|r3|ci-|npcut|npslot|seal|stfx|evo|bsay|bsm|bsvn|msg|bub|ph-|sp-|phin|pot|skcut|gd-|gc|clc|clbx|clz|dg-|dgcl|rpclue|hc-|htr|hm\b|hallshot|toast|btn|dc\b|dcb|ivc|ivt|pk\b|dkc|obj|bcard|mapempty|sg[a-z]|memon|emo|spcut)|#toast|^(input|select)/;
const GREY = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const last = (body, pattern) => [...body.matchAll(pattern)].pop();
function shadeOf(hex) {
  if (!GREY.test(hex)) return '';
  const rgb = hexRgb(hex.length === 4 ? '#' + [...hex.slice(1)].map(one => one + one).join('') : hex);
  const [low, high] = [Math.min(...rgb), Math.max(...rgb)];
  if (high - low > 14) return '';
  if (high <= 0x12) return 'field';
  if (high <= 0x38) return 'panel2';
  return low >= 0xe8 ? 'paper' : 'grey';
}
/* 칸을 칠한 색 하나 — 어두운 회색끼리 잇는 그라데이션도 어두운 칸으로 친다 */
function fillOf(body) {
  const flat = last(body, /background(?:-color)?:\s*(#[0-9a-f]{3,6})\s*(!important)?\s*(?:;|$)/gi);
  if (flat) return { shade: shadeOf(flat[1]), strong: flat[2] ? '!important' : '', name: 'background-color' };
  const blend = last(body, /background:\s*(linear-gradient\([^()]*\))\s*(!important)?\s*(?:;|$)/gi);
  const dark = blend && (blend[1].match(/#[0-9a-f]{3,6}\b|rgba?|var|transparent/gi) || []).every(one => ['field', 'panel2'].includes(shadeOf(one)));
  return { shade: dark ? 'panel2' : '', strong: dark && blend[2] ? '!important' : '', name: 'background' };
}
function plainBoxes(dir) {
  const all = [];
  const straight = [];
  eachRule(
    dir,
    (selectors, body) => {
      const mine = selectors.filter(one => one && !OWN_LOOK.test(one));
      if (!mine.length) return;
      const { shade, strong, name } = fillOf(body);
      const darkInk = /(^|[;{\s])color:\s*#(000|111|1a1a1a)\b/.test(body);
      if (shade === 'field' || shade === 'panel2') all.push([mine, `${name}:var(--t-${shade})${strong}`]);
      if (shade === 'paper' && darkInk) all.push([mine, `background-color:var(--t-paper)${strong};color:var(--t-paperInk)${strong}`]);
      const edges = [...body.matchAll(/(border(?:-(?:top|right|bottom|left))?):\s*[\d.]+px\s+\w+\s+(#[0-9a-f]{3,6})\s*(!important)?/gi)].filter(edge => shadeOf(edge[2]));
      const lines = edges.map(edge => `${edge[1]}-color:var(--t-line2)${edge[3] || ''}`);
      if (/box-shadow:\s*-?\d+px\s+-?\d+px\s+0\s+(#|var\(--red)/.test(body)) lines.push('box-shadow:none');
      if (lines.length) straight.push([mine, lines.join(';')]);
    },
    PLAIN_FILES
  );
  return { all, straight };
}
const MADE = ['themes.css', 'chaldea.css', 'vtheme.css'];
function eachRule(dir, visit, only) {
  const cssDir = path.join(dir, 'css');
  for (const file of fs.readdirSync(cssDir).filter(name => name.endsWith('.css') && !MADE.includes(name) && (!only || only.includes(name)))) {
    const text = fs.readFileSync(path.join(cssDir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors, body] of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) visit(selectors.split(',').map(x => x.trim()), body);
  }
}

/* 네 테마가 같이 쓰는 부품 모양. & = 칼데아가 아닌 테마 */
const parts = () => `
/* 바탕 · 글 */
&{background:var(--t-bg)!important}
& body{display:flow-root;background-color:var(--t-bg)!important;color:var(--t-ink)!important;font-family:var(--font)!important}
& :is(h1,h2,h3,h4){letter-spacing:0}
& ::selection{background:var(--t-acc);color:var(--t-accInk)}
& ::-webkit-scrollbar{width:10px;height:10px}
& ::-webkit-scrollbar-track{background:transparent}
& ::-webkit-scrollbar-thumb{background:var(--t-line2);background-clip:padding-box;border:3px solid transparent;border-radius:9px}
& :focus-visible{outline:2px solid var(--t-acc2);outline-offset:2px}

/* 위 띠: 왼쪽 = 어디인지, 가운데 = 화면 고르기, 오른쪽 = 도구. 도구 단추는 조용하게 */
& .top{background:var(--t-bar)!important;border-bottom:1px solid var(--t-line2)!important;box-shadow:none!important;color:var(--t-ink)!important}
& .top .name,& .top h1{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:22px!important;color:var(--t-ink)!important;text-shadow:none!important;transform:none!important;letter-spacing:0!important}
& .top .name small{color:var(--t-mute)!important;font-family:var(--font)!important;font-weight:400!important;font-size:12px!important}
& .top .back{color:var(--t-ink2)}
& .top .back:hover{color:var(--t-ink)}
& .top :is(.small,#conn,.presence){color:var(--t-mute)!important}
& .top .btn{background:transparent!important;color:var(--t-ink2)!important;border:1px solid var(--t-line)!important;box-shadow:none!important;transform:none!important;font-weight:600!important}
& .top .btn:hover{background:var(--t-hover)!important;color:var(--t-ink)!important;border-color:var(--t-line2)!important}
& .top .btn.on{background:var(--t-acc)!important;color:var(--t-accInk)!important;border-color:var(--t-acc)!important}
& .badge.gm{background:var(--t-acc)!important;color:var(--t-accInk)!important;border:0!important;box-shadow:none!important;font-family:var(--t-btn)!important;font-weight:700!important}
& .badge.seat{background:var(--t-paper)!important;color:var(--t-paperInk)!important;border-color:var(--t-line2)!important}

/* 화면 고르기 */
& #sceneTabs button,& .tabs button{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:16px!important;background:transparent!important;color:var(--t-mute)!important;border:0!important;border-radius:var(--t-r)!important;box-shadow:none!important;text-shadow:none!important;transform:none!important;clip-path:none!important;padding:6px 13px!important}
& #sceneTabs button:hover,& .tabs button:hover{color:var(--t-ink)!important;background:var(--t-hover)!important}
& #sceneTabs button.on,& .tabs button.on{color:var(--t-accInk)!important;background:var(--t-acc)!important}
& #sceneTabs button .skillbtn{font-size:13px!important}

/* 테마 고르기 */
& .vtsw{border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important}
& .vtsw button{font-family:var(--t-btn)!important;font-weight:600!important;color:var(--t-ink2)!important;background:transparent!important;border-radius:var(--t-r)}
& .vtsw button.on{background:var(--t-acc)!important;color:var(--t-accInk)!important}
& .vtsw.compact{border:0!important}
& .vtsw.compact .vtcur{background:transparent!important;color:var(--t-ink2)!important;border:1px solid var(--t-line)!important}
& .vtsw.compact .vtmenu{background:var(--t-panel)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-r);box-shadow:0 8px 20px var(--t-shade)!important}
& .top .vtsw.compact .vtmenu button{color:var(--t-ink)!important}
& .top .vtsw.compact .vtmenu button.on{color:var(--t-accInk)!important}
& .vtsw.compact .vtmenu button:hover:not(.on){background:var(--t-hover)!important}

/* 단추: 보통(테두리) · 으뜸(.pri 칠) · 조용한 것(.ghost) — 으뜸만 눈에 띈다 */
& .btn{font-family:var(--t-btn)!important;font-weight:var(--t-bw)!important;letter-spacing:0!important;background:var(--t-panel2)!important;color:var(--t-ink)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-r)!important;box-shadow:none!important;text-shadow:none!important;transform:none!important;clip-path:none!important}
& .btn>*{transform:none!important}
& .btn:hover{background:var(--t-hover)!important;color:var(--t-ink)!important;border-color:var(--t-acc2)!important}
& .btn.ghost{background:transparent!important;color:var(--t-ink2)!important;border-color:var(--t-line)!important}
& .btn.ghost:hover{background:var(--t-hover)!important;color:var(--t-ink)!important;border-color:var(--t-line2)!important}
& .btn.pri,& #rpsend,& .btn:is(.on,.arm),& .lgok{background:var(--t-acc)!important;color:var(--t-accInk)!important;border-color:var(--t-acc)!important}
& .btn.pri:hover,& #rpsend:hover{filter:brightness(1.12)}
& .btn.danger{color:var(--t-bad)!important}
& .btn.danger:hover{border-color:var(--t-bad)!important;color:var(--t-bad)!important}
& .btn.on.danger{background:var(--t-bad)!important;color:var(--t-accInk)!important}

/* 적는 칸 */
& :is(input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file]),select,textarea){background-color:var(--t-field)!important;color:var(--t-ink)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-r)!important;box-shadow:none}
& :is(input,select,textarea):focus{border-color:var(--t-acc2)!important}
& ::placeholder{color:var(--t-mute)!important;opacity:1}
& :is(input[type=checkbox],input[type=radio],input[type=range]){accent-color:var(--t-acc)}
& a{color:var(--t-blue)}
& .pf input[type=range]::-webkit-slider-thumb{background:var(--t-bub);border:2px solid var(--t-acc);box-shadow:none}
& .pf input[type=range]::-moz-range-thumb{background:var(--t-bub);border:2px solid var(--t-acc);box-shadow:none}
& .pf-sw input:checked+i::after{background:var(--t-accInk)}

/* 판 · 창 · 꼬리표 */
& .card${NOT_PAPER},& .modal,& .rpbox{background:var(--t-panel)!important;color:var(--t-ink);border:1px solid var(--t-line)!important;border-radius:var(--t-rp)!important;outline:0!important;clip-path:none!important;box-shadow:none!important}
& .modal{border-color:var(--t-line2)!important;box-shadow:0 18px 50px var(--t-shade)!important}
& .card h2::before{background:var(--t-acc);transform:none}
& :is(.tag,.badge){transform:none!important;border-radius:var(--t-r);font-family:var(--t-btn)}
& :is(.tag,.badge)>*{transform:none!important}
& .tag{background:var(--t-panel2);border-color:var(--t-line2);color:var(--t-ink2)}
& .tag.me{background:var(--t-acc);border-color:var(--t-acc);color:var(--t-accInk)}
& .tag.ok{background:var(--t-paper);border-color:var(--t-line2);color:var(--t-paperInk)}
& .chip{background:var(--t-panel2);border:1px solid var(--t-line);border-radius:var(--t-r);color:var(--t-ink2);transform:none}
& .chip.on{background:var(--t-acc);border-color:var(--t-acc);color:var(--t-accInk)}

/* RP 무대: 날짜 · 곳 이름은 그 테마의 종이표. 무대 안에서는 번지는 그림자를 쓰지 않는다 */
& .rpstage{border:1px solid var(--t-line2)!important;outline:0!important;border-radius:var(--t-rp)!important;box-shadow:none!important;background:var(--t-stage)}
& .rpstage.hasbg{background-color:#000!important;background-image:var(--stbg)!important;background-size:cover!important;background-position:center!important;background-repeat:no-repeat!important}
& .stagetags{gap:0}
& .daytag{background:var(--t-paper)!important;color:var(--t-paperInk)!important;border:0!important;border-radius:0!important;box-shadow:none!important;transform:none!important;padding:4px 12px 4px 14px!important;align-items:center}
& .daytag *{text-shadow:none!important}
& .daytag b{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:26px!important;line-height:1.1;color:inherit!important;letter-spacing:0!important}
& .daytag i{border-left-color:currentColor}
& .daytag .phase{background:var(--t-acc)!important;color:var(--t-accInk)!important;border-radius:var(--t-r)!important;box-shadow:none!important;transform:none!important;font-family:var(--t-btn)!important;font-size:12px!important;font-weight:700!important;padding:3px 8px!important;white-space:nowrap}
& .stagetags .bgname{background:var(--t-bar)!important;color:var(--t-ink)!important;border:0!important;outline:0!important;border-radius:0!important;box-shadow:none!important;transform:none!important;clip-path:none!important;font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:14px!important;padding:5px 14px!important;letter-spacing:.04em}
& .rpbtns .btn{background:var(--t-bar)!important;color:var(--t-ink)!important;font-size:13px!important}
& .rpstage :is(.btn,.bgname,.bgmw,.stagetags *,.rpbtns *,.typing,.typingslot){box-shadow:none!important;text-shadow:none!important}

/* 무대 아래: 화자 줄 · 대사 칸 · 내 캐릭터 */
& .spkbar{background:transparent!important;border:0!important;border-top:1px solid var(--t-line2)!important;padding-top:8px!important}
& .spk{background:var(--t-panel2)!important;color:var(--t-ink2)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important;box-shadow:none!important;transform:none!important}
& .spk i{background-color:var(--t-panel);border-color:var(--t-line2)}
& .spk:hover{border-color:var(--t-line2)!important;color:var(--t-ink)!important}
& .spk.on{background:var(--t-panel)!important;color:var(--t-ink)!important;border-color:var(--t-acc)!important;box-shadow:inset 0 -3px 0 var(--t-acc)!important}
& .spk.on i{border-color:var(--t-acc)}
& .spk.folder i{background:var(--t-panel)}
& .spkbar.sub{border-left:3px solid var(--t-acc)!important}
& .mebar{background:var(--t-panel)!important;color:var(--t-ink)!important;border:1px solid var(--t-line)!important;border-left:3px solid var(--t-acc)!important;border-radius:var(--t-r)!important;box-shadow:none!important}
& .mebar .meid b{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:18px!important;color:var(--t-ink)!important;text-shadow:none!important}
& .mebtns [data-rp="roll"]{background:var(--t-acc)!important;color:var(--t-accInk)!important;border-color:var(--t-acc)!important}

/* 채팅 칸 */
& .phone{background:var(--t-panel2)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-rp)!important;outline:0!important;box-shadow:none!important}
& .phone :is(.pbar,.ptitle){background:var(--t-paper)!important;color:var(--t-paperInk)!important;border:0!important;clip-path:none!important}
& .phone .ptitle{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:19px!important;padding:2px 16px 9px!important}
& .phone .ptitle :is(small,.pname){color:inherit!important;text-shadow:none!important;font-weight:inherit!important}
& .phone .ptitle .btn{background:transparent!important;color:var(--t-paperInk)!important;border:1px solid transparent!important;padding:3px 5px!important}
& .phone .ptitle .btn:hover{border-color:currentColor!important}
& .phone .prprow{background:transparent;border-bottom:1px solid var(--t-line)}
&:not(#_) .prpslot .plog{background:transparent!important;color:var(--t-ink2)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important;box-shadow:none!important}
&:not(#_) .prpslot .plog:hover{background:var(--t-hover)!important;border-color:var(--t-line2)!important;color:var(--t-ink)!important}
&:not(#_) .prpslot .plog.on,&:not(#_) .prpslot .plog[data-rp="gm"]{background:var(--t-acc)!important;color:var(--t-accInk)!important;border-color:var(--t-acc)!important}
&:not(#_) .prpslot .bgmw{background:transparent!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important;box-shadow:none!important}
&:not(#_) .prpslot .bgmw .bt{color:var(--t-ink2)!important}
& .prpslot .prpmore{background:var(--t-panel);border:1px solid var(--t-line2);border-radius:var(--t-r);box-shadow:0 8px 20px var(--t-shade)}
& .ctabs{background:transparent!important;border-bottom:1px solid var(--t-line2)!important;padding:0 8px!important;gap:2px}
& .ctabs button{background:transparent!important;color:var(--t-mute)!important;border:0!important;border-bottom:3px solid transparent!important;border-radius:0!important;box-shadow:none!important;transform:none!important;font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:14px!important;padding:8px 0 5px!important}
& .ctabs button.on{color:var(--t-ink)!important;border-bottom-color:var(--t-acc)!important}
& .phone .log{background:transparent!important;background-image:none!important}
& .inbox{background:var(--t-panel)!important;border-top:1px solid var(--t-line2)!important}
& .msg .bub${PLAIN}{background:var(--t-bub);color:var(--t-bubInk);border:1px solid var(--t-line);box-shadow:none}
& .msg .bub${PLAIN} .who{color:var(--t-bubMute)}
& .msg.me .bub${PLAIN}{background:var(--t-acc);color:var(--t-accInk);border-color:var(--t-acc)}
& .msg.me .bub${PLAIN} .who{color:var(--t-accInk);opacity:.8}
& .msg:is(.battle,.dice,.whisper) .bub${PLAIN}{background:var(--t-panel);color:var(--t-ink);border:1px solid var(--t-line2);box-shadow:none}
& .msg.dice .bub${PLAIN}{border-left:3px solid var(--t-yel)}
& .msg.battle .bub${PLAIN}{border-left:3px solid var(--t-acc)}
& .msg.whisper .bub${PLAIN}{border-left:3px solid var(--t-blue)}
& .msg.sys .bub{background:transparent!important;border:0!important;color:var(--t-mute)!important}
& .msg.narr .bub${PLAIN}{color:var(--t-bubMute)}
& .msg.me.narr .bub${PLAIN}{color:var(--t-accInk)}
& .msg .time{color:var(--t-mute)}

/* 자료 탭 (세션 노트) */
&:not(#_) .shelf-h{--sg:var(--t-yel)}
&:not(#_) .shelf-h :is(.shelf-btn,.shelf-all){color:var(--t-yel)}
& .bp-meta{background:var(--t-panel);border-color:var(--t-line2)}
& .entkinds button{border-radius:var(--t-r);color:var(--t-ink2)}
& .entkinds button.on{background:var(--t-acc);color:var(--t-accInk)}
& .entkinds button.on .kdot{background:var(--t-accInk)}
& .entbar{border-bottom-color:var(--t-line2)}
& .entidle h4{font-family:var(--t-head);font-weight:var(--t-hw)}
& .rpbox>h4 b{color:var(--t-accText)!important}
& .pccard.on${NOT_PAPER}{border-color:var(--t-acc)!important;outline-color:var(--t-acc)!important;box-shadow:0 0 0 1px var(--t-acc)!important}

/* 시트 */
& .ttabs{border-bottom-color:var(--t-line2)}
& :is(.ttab,.tfold){font-family:var(--t-btn)!important;font-weight:600!important;font-size:14px!important;background:transparent!important;color:var(--t-ink2)!important;border:1px solid transparent!important;border-radius:var(--t-r)!important;box-shadow:none!important;transform:none!important;clip-path:none!important}
& :is(.ttab,.tfold):hover{background:var(--t-hover)!important;color:var(--t-ink)!important}
& :is(.ttab,.tfold).on{background:var(--t-acc)!important;color:var(--t-accInk)!important}
& .tfold.on .n{color:inherit}
& .sheet .hero{background:var(--t-panel)!important;color:var(--t-ink)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-rp)!important;outline:0!important;clip-path:none!important;box-shadow:none!important;text-shadow:none!important}
& .hpic{border:1px solid var(--t-line2)!important;border-radius:var(--t-r)!important;box-shadow:none!important;outline:0!important;transform:none!important}
& .hname,& .hname .qe{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:34px!important;color:var(--t-ink)!important;text-shadow:none!important;font-style:normal!important}
& .hb{background:var(--t-panel2)!important;color:var(--t-ink2)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important;transform:none!important}
& .hb b{color:var(--t-ink)!important}
& .hsock{color:var(--t-ink2)!important}
& .hsock :is(.hsk,.hsk *,b){color:var(--t-ink2)!important}
& .hsock .hsbar{background:var(--t-line)}
& .hsock .hsbar i{background:var(--t-acc)}
& .hsock.over .hsbar i{background:var(--t-bad)}
& .hpmi{border-color:var(--t-line2)!important}
& .hpm.on .hpmi{border-color:var(--t-acc)!important}
& .hpmn{color:var(--t-ink)!important;text-shadow:none!important}
& .hpbl{color:var(--t-ink)!important;background:transparent!important;font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:16px!important;letter-spacing:0!important;text-shadow:none!important}
& .tile{background:var(--t-panel2)!important;color:var(--t-ink)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important;box-shadow:none!important;transform:none!important}
& .tile b{font-family:var(--t-num)!important;font-weight:var(--t-hw)!important;font-size:25px!important;color:var(--t-ink)!important}
& .tile span{color:var(--t-mute)!important;font-weight:600}
& .stabs{border-bottom:1px solid var(--t-line2)!important;background:transparent!important}
& .stab{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;font-size:17px!important;background:transparent!important;color:var(--t-mute)!important;border:0!important;border-bottom:3px solid transparent!important;border-radius:0!important;box-shadow:none!important;text-shadow:none!important;transform:none!important}
& .stab.on{color:var(--t-ink)!important;border-bottom-color:var(--t-acc)!important}
& .sheet :is(.card,.panel,section){background:var(--t-panel)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-rp)!important;clip-path:none!important}
& .sheet :is(h3,h4){font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;color:var(--t-ink)!important;text-shadow:none!important;background:none!important;padding:0 0 5px!important;border-bottom:1px solid var(--t-line)}
& .sheet h3{font-size:18px!important}
& .sheet h4{font-size:15px!important}
& .pcard{background:var(--t-panel2)!important;color:var(--t-ink)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important}
& .pcard .pl{color:var(--t-mute)!important}
& .pcard .btn{color:var(--t-ink2);border-color:var(--t-line2)}
& .pcard.on{border-color:var(--t-acc)!important;outline:1px solid var(--t-acc)!important;outline-offset:0}
& .pcard.partner{border-color:#d873c8!important}
/* 포켓몬 상세의 왼쪽 칸: 노랑 판 · 검은 칸 대신 테마의 판 */
& .pportrait{background:var(--t-panel2)!important;color:var(--t-ink)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-rp)!important}
& .pportrait.partner{border-color:#d873c8!important}
& .pportrait .ppbig{border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important}
& .ppfacts>div{background:var(--t-field)!important;color:var(--t-ink)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important}
& .ppfacts small{color:var(--t-mute)!important}
& .pportrait .ppst{background:transparent!important;border:1px solid var(--t-line)!important;border-radius:var(--t-r)!important}
& .pportrait :is(.pph,.dim,.note,.ppname){color:var(--t-ink2)!important}
& .pview .pportrait .btn{color:var(--t-ink2)!important;border-color:var(--t-line2)!important}

/* 배틀 */
& .bstat{background:var(--t-bar)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-rp);clip-path:none!important}
& .bstat .turn{background:var(--t-acc)!important;color:var(--t-accInk)!important;border-radius:var(--t-r);transform:none!important;clip-path:none!important;box-shadow:none!important}
& .bstat .turn .tlab{color:inherit!important}
& .ph{background:transparent;border:1px solid var(--t-line);color:var(--t-mute);border-radius:var(--t-r);transform:none}
& .ph.on{background:var(--t-acc2);color:var(--t-acc2Ink);border-color:var(--t-acc2);box-shadow:none}
& .bcol{background:var(--t-panel2);border:1px solid var(--t-line);border-radius:var(--t-rp)}
& .bcol .trainer{background:var(--t-panel);border-left-color:var(--t-line2);border-radius:var(--t-r)}
& :is(.sname,.ahead,.alab){border-radius:var(--t-r);transform:none!important;clip-path:none!important;color:var(--t-sideInk)!important}
& .fgrid{background:var(--t-panel);border:1px solid var(--t-line);outline:0;border-radius:var(--t-rp)}
& .fgrid .area{background:var(--t-panel2)}
& .fstrip{background:var(--t-panel2);border:1px solid var(--t-line);border-radius:var(--t-rp)}

/* 캘린더 · 전당 · 건의함: 검은 판에 흰 테를 박아 둔 칸들 */
& :is(.calhead,.rpthead,.calside){background:var(--t-panel)!important;border:1px solid var(--t-line2)!important;border-radius:var(--t-rp)!important;clip-path:none!important}
& .caltoday{background:var(--t-acc)!important;color:var(--t-accInk)!important;border-radius:var(--t-r)}
& .caltoday .cd{font-family:var(--t-num)!important;font-weight:var(--t-hw)}
& .caltoday .cw{background:var(--t-accInk)!important;color:var(--t-acc)!important;border-radius:var(--t-r)}
& .caltitle .cm,& .cup{color:var(--t-ink)!important;font-family:var(--t-head)!important;font-weight:var(--t-hw)}
& :is(.caltitle .cm,.cup) b{color:var(--t-accText)!important}
& .calgrid{background:var(--t-line);border:1px solid var(--t-line2);border-radius:var(--t-rp);gap:1px;padding:0;overflow:hidden}
& .cwd{background:var(--t-paper)!important;color:var(--t-paperInk)!important;padding:5px 2px}
& .cwd.sun,& .ccell.sun .cn{color:var(--t-right)!important}
& .cwd.sat,& .ccell.sat .cn{color:var(--t-left)!important}
& .ccell{background:var(--t-panel);border:0;color:var(--t-ink2)}
& .ccell.out{opacity:1;background:var(--t-panel2)}
& .ccell.out .cn{opacity:.4}
& .ccell.cclk:hover{background:var(--t-panel2);box-shadow:inset 0 0 0 1px var(--t-line2)}
& .ccell.today{background:var(--t-panel2)!important;color:var(--t-ink)!important;box-shadow:inset 0 0 0 2px var(--t-acc)}
& .ccell.today .cn{color:var(--t-ink)!important}
& .ccell.today .cact{background:var(--t-acc)}
& .cev{background:var(--t-field);color:var(--t-ink);border-left-color:var(--t-acc);border-radius:var(--t-r)}
& .cupi,& .cleg{border-top-color:var(--t-line)}
& .cfcw{border-bottom-color:var(--t-line)}
& .cfcn{color:var(--t-yel)}
& .cfd{background:var(--t-field);border-color:var(--t-line);color:var(--t-ink2);border-radius:var(--t-r)}
& .cfd.sun i{color:var(--t-right)}
& .cfd.sat i{color:var(--t-left)}
& .cfd.now{background:var(--t-acc);border-color:var(--t-acc);color:var(--t-accInk)}
& .cfd.now i{color:inherit}
& .cupdd{color:var(--t-mute)}
& .cupdd.on{background:var(--t-acc);color:var(--t-accInk)}
& .rptsec pre,& .hallshot{background:var(--t-field)}
& .hpbar{border-radius:9px;transform:none;border-color:transparent}
& .hpbar.low i{background:var(--t-bad)}
& #mbar{background:var(--t-bar)!important;border-top:1px solid var(--t-line2)!important}
& #mbar :is(button,[data-m]).on{background:var(--t-acc)!important;color:var(--t-accInk)!important}

/* 로비 */
& .lobby .brand,& .lhead h1{font-family:var(--t-head)!important;font-weight:var(--t-hw)!important;color:var(--t-ink)!important;text-shadow:none!important;transform:none!important;letter-spacing:0!important}
& .lobby .brand small,& .lhead small{color:var(--t-mute)!important;letter-spacing:.06em}
& .lgtabs button{font-family:var(--t-btn)!important;font-weight:var(--t-bw)!important;background:transparent!important;color:var(--t-mute)!important;border:0!important;border-bottom:3px solid transparent!important;border-radius:0!important;box-shadow:none!important;transform:none!important;clip-path:none!important}
& .lgtabs button.on{color:var(--t-ink)!important;border-bottom-color:var(--t-acc)!important}
& .rmt{background:var(--t-panel)!important;color:var(--t-ink)!important;border:1px solid var(--t-line)!important;border-radius:var(--t-rp)!important;box-shadow:none!important;transform:none!important}
& .rmt:hover{border-color:var(--t-acc)!important}

/* 세션 노트 */
& .seg{background:var(--t-panel2);border:1px solid var(--t-line);border-radius:var(--t-r)}
& .seg button{color:var(--t-mute);border-radius:var(--t-r);font-family:var(--t-btn);font-weight:600}
& .seg button.on{background:var(--t-acc);color:var(--t-accInk)}
& .visb{border-color:var(--t-line2);color:var(--t-ink2);background:transparent}
& .visb.gm{border-color:var(--t-bad);color:var(--t-bad)}
& .mhead{border-bottom:1px solid var(--t-line2)}
& :is(table.t,table.poll) th{background:var(--t-panel2);color:var(--t-ink2)}
& .campcard{background:var(--t-panel);color:var(--t-ink);border:1px solid var(--t-line);border-radius:var(--t-rp);outline:0;box-shadow:none;transform:none}
& .campcard:hover{border-color:var(--t-acc);box-shadow:none}
& .campcard b{font-family:var(--t-head);font-weight:var(--t-hw)}
& .newcamp{background:var(--t-panel2);border:1px solid var(--t-line);border-radius:var(--t-rp)}
& :is(.favrail,.favbox,.ntc-pop,.mapwrap){background:var(--t-panel2);border-color:var(--t-line)}
& .empty{border-color:var(--t-line2);color:var(--t-mute);background:transparent}
& :is(.toolbar h2,.entsec>h3,.card h3,.rpbox h4,.pcsheet .hero h2){font-family:var(--t-head);font-weight:var(--t-hw);color:var(--t-ink)}
& :is(.pccard,.entcard)${NOT_PAPER}{background:var(--t-panel);border-color:var(--t-line)}
& .entcard.on{outline-color:var(--t-acc)}
& .cday.today .dn{background:var(--t-acc);color:var(--t-accInk)}
& :is(.nowcard,.nextsess){background:var(--t-panel);border-color:var(--t-line2)}
& #toast{background:var(--t-ink);color:var(--t-bg);border:0;box-shadow:0 8px 24px var(--t-shade);border-radius:var(--t-r);font-family:var(--t-btn)}

/* 밝은 테마의 글씨 · 체크 칸(브라우저가 그리는 칸은 어두운 쪽으로 두어야 뒤집혀 밝게 보인다) */
html[data-lt]{color-scheme:dark}
html[data-lt] *:where(:not(.c2 *,.v3 *,.r3 *,.cutov *,.phov *,.dg-cut *)){-webkit-text-stroke:0!important;font-synthesis-weight:none;text-shadow:none!important}
html[data-lt] :is(b,strong){font-weight:700!important}
html[data-lt] :is(.tag,label,summary,th){font-weight:500!important}

@media (min-width:761px) and (max-width:1400px){
& #sceneTabs button,& .tabs button{font-size:15px!important;padding:6px 9px!important}
& .top .name,& .top h1{font-size:19px!important}
}
@media (max-width:760px){
& .top .name{font-size:18px!important}
& .daytag b{font-size:21px!important}
& .hname,& .hname .qe{font-size:27px!important}
}
`;
const PLAIN = ':not([style*="background"])';

/* P5 예고장: 검정 · 흰 종이 · 빨강. 기울기는 방 이름 · 화면 고르기 · 으뜸 단추 모서리에만, 읽는 글은 모두 반듯하게 */
const motifP5 = () => `
& body{background:linear-gradient(112deg,#0c0b0d 0 84%,transparent 84.1%) 0 0/100% 900px no-repeat,linear-gradient(#0c0b0d,#0c0b0d) 0 900px/100% 100% no-repeat,radial-gradient(circle,#5d0813 0 1.6px,transparent 2px) 0 0/10px 10px,#150406!important}
& .top{border-bottom:3px solid var(--t-acc)!important}
& .top .name,& .top h1{transform:skewX(-8deg)!important;background:linear-gradient(transparent 60%,var(--t-acc) 60% 90%,transparent 90%)!important;padding:0 6px!important}
@media (min-width:1401px){
& .top .name,& .top h1{font-size:25px!important}
& #sceneTabs button,& .tabs button{font-size:17px!important}
}
& .badge.gm{clip-path:polygon(5px 0,100% 0,calc(100% - 5px) 100%,0 100%);padding:1px 10px}
& #sceneTabs button,& .tabs button{color:var(--t-ink2)!important;transform:skewX(-10deg)!important}
& #sceneTabs button.on,& .tabs button.on{background:#fff!important;color:#000!important;box-shadow:4px 4px 0 var(--t-acc)!important}
& .btn.pri,& #rpsend,& .lgok{clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%)!important}
& .lobby .brand,& .lhead h1{display:block;width:fit-content;transform:skewX(-8deg)!important;background:linear-gradient(transparent 62%,var(--t-acc) 62% 92%,transparent 92%) 0 0/100% 1.08em no-repeat!important;padding:0 10px!important}
& .lobby .brand small{background:var(--t-bg);padding:4px 0 4px 10px}
& .daytag{transform:skewX(-8deg)!important;padding-left:18px!important}
& .daytag b{font-family:Anton,var(--t-head)!important;font-size:30px!important}
& .stagetags .bgname{transform:skewX(-8deg)!important;border-left:6px solid var(--t-acc)!important}
& .phone{border:2px solid #fff!important}
& .phone .ptitle{border-bottom:4px solid var(--t-acc)!important}
& .ctabs button.on{background:var(--t-acc)!important;color:#fff!important}
& .sheet .hero{background:linear-gradient(112deg,#19181b 0 70%,transparent 70.1%),radial-gradient(circle,#7d0b19 0 1.6px,transparent 2px) 0 0/10px 10px,#22060b!important}
& .hname,& .hname .qe{font-size:38px!important}
& .hpic{border:3px solid #fff!important;transform:rotate(-2deg)!important}
& .stab.on{background:var(--t-acc)!important;color:#fff!important}
& .sheet h3,& .card h2,& .entsec>h3{text-transform:none}
& .sheet h3{border-bottom:2px solid #fff}
& .sheet h3::before{content:'';display:inline-block;width:10px;height:15px;margin-right:8px;background:var(--t-acc);transform:skewX(-12deg);vertical-align:-1px}
& .campcard{border-left:4px solid var(--t-acc)}
& .rpstage.hasbg{box-shadow:0 0 0 1px #000,0 0 0 2px var(--t-line2)!important}
`;
/* 미사그 심야 도서관: 호두나무 책장 · 등불 · 놋쇠 두 줄 테 · 크림 종이 표 · 포도주색은 누르는 것에만 */
const motifMm = () => `
& body{background:radial-gradient(900px 420px at 50% -60px,rgba(214,152,70,.2),transparent 72%),repeating-linear-gradient(90deg,rgba(0,0,0,.32) 0 1px,rgba(255,220,160,.018) 1px 3px,transparent 3px 118px),#120e0b!important}
& .top{background:linear-gradient(#1a130d,#0e0b08)!important;border-bottom:3px double var(--t-line2)!important}
& .top .name,& .top h1,& .lobby .brand,& .lhead h1{letter-spacing:.03em!important}
& #sceneTabs button,& .tabs button{border-radius:0!important;border-bottom:2px solid transparent!important}
& #sceneTabs button.on,& .tabs button.on{background:radial-gradient(60% 90% at 50% 100%,rgba(224,164,82,.36),transparent)!important;color:#f7e6c2!important;border-bottom-color:var(--t-acc2)!important}
& .btn.pri,& #rpsend,& .lgok{border-color:var(--t-line2)!important;box-shadow:inset 0 0 0 1px rgba(207,174,110,.3)!important}
& :is(.phone,.sheet .hero,.modal,.lobby .card,.campcard){border-color:var(--t-line2)!important;outline:1px solid var(--t-line)!important;outline-offset:-5px}
& .daytag{outline:1px solid #8a7145;outline-offset:-4px;padding:7px 15px!important}
& .stagetags .bgname{border-left:3px solid var(--t-acc2)!important;color:var(--t-acc2)!important}
& .phone .ptitle{border-bottom:3px double #8a7145!important}
& .ctabs button.on,& .stab.on,& .lgtabs button.on{border-bottom-color:var(--t-acc2)!important;color:#f7e6c2!important}
& .sheet .hero{background:radial-gradient(520px 240px at 12% 0,rgba(214,152,70,.18),transparent),var(--t-panel)!important}
& .spk.on,& .pcard.on{border-color:var(--t-acc2)!important;box-shadow:inset 0 -3px 0 var(--t-acc2)!important}
& .spk.on i,& .hpm.on .hpmi{border-color:var(--t-acc2)!important}
& .sheet :is(h3,h4){border-bottom-color:var(--t-line2)}
& .campcard .cvr{filter:sepia(.4)}
/* 자료 탭의 인물: 아치 창 앞에 선 스탠디 — 신분증 글은 누르면 나오는 상세에 있다. 이름이 한눈에 서게 창 · 이름판만 남긴다 */
& .entsplit .entgrid.eg-id{grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:20px 16px;padding-top:8px}
& .enti.eid:not(.big){background:none;border-radius:0;overflow:visible;box-shadow:none;color:var(--t-ink);padding:0}
& .enti.eid:not(.big) .eid-h,& .enti.eid:not(.big) :is(.eid-bar,.eid-l,.eid-no,.eid-seal){display:none}
& .enti.eid:not(.big) .eid-b{flex-direction:column;gap:0;padding:0}
& .enti.eid:not(.big) .eid-p{width:auto;height:218px;margin:0 9px;border-radius:999px 999px 0 0;border:1px solid var(--t-acc2);border-bottom:0;outline:1px solid var(--t-line2);outline-offset:4px;box-shadow:inset 0 0 0 5px #120e0b;filter:none;background-color:#2b211a;background-position:50% 12%}
& .enti.eid:not(.big) .eid-p.noimg{background:radial-gradient(at 50% 30%,#4a3622,#1a130d 75%);color:var(--t-acc2);font-size:54px}
& .enti.eid:not(.big) .eid-f{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:1px;padding:9px 10px 8px;text-align:center;background:linear-gradient(#2c2119,#1b140f);border:1px solid var(--t-line2);border-top:2px solid var(--t-acc2)}
& .enti.eid:not(.big) .eid-n{font-size:17px;color:var(--t-ink);font-weight:700}
& .enti.eid:not(.big) .eid-v{border:0;max-width:100%;font-size:12.5px;color:var(--t-mute)}
& .enti.eid:not(.big) .eid-v:nth-of-type(n+5){display:none}
& .enti.eid:not(.big) .eid-ft{margin:0;padding:6px 0 0;border:0;min-height:0;justify-content:center;flex-wrap:wrap}
& .enti.eid:not(.big) .eid-tg{flex:0 1 auto;justify-content:center;max-height:22px}
& .enti.eid:not(.big) .eid-tg em{background:transparent;border-color:var(--t-line2);color:var(--t-ink2)}
& .enti.eid:not(.big) .eid-ft .lki{color:var(--t-ink2)}
& .enti.eid:not(.big):hover .eid-p{border-color:#f0d9a2;box-shadow:inset 0 0 0 5px #120e0b,0 0 26px rgba(207,174,110,.28)}
& .enti.eid:not(.big).on .eid-f{background:var(--t-acc);border-color:var(--t-acc2)}
& .enti.eid:not(.big).on .eid-v{color:var(--t-accInk)}
`;
/* 화이트 맑은 종이: 흰 종이 · 얇은 선 · 또렷한 파랑 하나 */
const motifWh = c => `
& body{background:linear-gradient(${c('#ffffff')},transparent 420px),var(--t-bg)!important}
& .top{box-shadow:0 1px 6px ${c('#1b2b4d/0.07')}!important}
& :is(.card,.phone,.campcard,.sheet .hero,.mebar){box-shadow:0 1px 3px ${c('#1b2b4d/0.08')}!important}
& .phone .ptitle{border-bottom:1px solid var(--t-line)!important}
& .badge.gm,& :is(.tag,.chip){border-radius:99px}
& .tag{background:var(--t-paper);border-color:transparent;color:var(--t-paperInk)}
& .chip.on{background:var(--t-acc);color:var(--t-accInk)}
& .mebar{border-left-width:1px!important;border-left-color:var(--t-line)!important}
& .daytag{border-radius:0 0 10px 0!important;background:#fff!important;color:#151c2b!important}
& .stagetags{left:0;top:0}
& .stagetags .bgname{border-radius:0 0 10px 0!important;background:#1d5fd1!important;color:#fff!important}
`;
/* 동양풍 한지와 먹: 한지 결 · 또렷한 먹 산 한 줄기 · 낙관(붉은 도장)은 고른 것과 GM 표시에만 */
const hill = (d, ink) => `<path d="${d}" fill="${ink}"/>`;
function inkHills() {
  const ink = alpha => tone(`#3a3026/${alpha}`, true);
  const far = 'M0 190 L90 150 L150 168 L240 104 L300 138 L380 84 L470 150 L560 120 L660 176 L760 128 L850 162 L960 96 L1060 156 L1150 130 L1260 180 L1360 140 L1440 168 L1440 240 L0 240Z';
  const near = 'M0 226 L120 198 L210 214 L330 178 L450 218 L590 200 L720 226 L860 196 L990 220 L1120 186 L1240 216 L1340 200 L1440 222 L1440 240 L0 240Z';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 240" preserveAspectRatio="none">${hill(far, ink(0.07))}${hill(near, ink(0.12))}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
/* 12-15 망령 「시노비 웹툴 ui」: 배경을 아직 안 깐 RP 무대는 흰 빈칸 대신 붉은 해와 먹 산 */
const motifSg = c => `
& body{background:${inkHills()} 50% 100%/100% 200px no-repeat,repeating-linear-gradient(3deg,${c('#8c7b62/0.05')} 0 1px,transparent 1px 7px),repeating-linear-gradient(92deg,${c('#8c7b62/0.045')} 0 1px,transparent 1px 11px),var(--t-bg)!important;min-height:100vh}
& .top{border-bottom:2px solid var(--t-ink)!important}
& .badge.gm{background:var(--t-seal)!important;border-radius:2px!important}
& #sceneTabs button,& .tabs button{border-radius:0!important;border-bottom:3px solid transparent!important}
& #sceneTabs button.on,& .tabs button.on{background:linear-gradient(var(--t-seal),var(--t-seal)) calc(100% - 3px) 5px/6px 6px no-repeat!important;color:var(--t-ink)!important;border-bottom-color:var(--t-ink)!important}
& :is(.card,.modal,.campcard,.sheet .hero,.phone){border-top:2px solid var(--t-ink)!important}
& .phone .ptitle{border-bottom:1px solid var(--t-line2)!important}
& .ctabs button.on,& .stab.on,& .lgtabs button.on{border-bottom-color:var(--t-seal)!important}
& .spk.on,& .pcard.on{border-color:var(--t-ink)!important;box-shadow:inset 0 -3px 0 var(--t-seal)!important}
& .spk.on i{border-color:var(--t-seal)}
& .mebar{border-left-color:var(--t-seal)!important}
& .daytag{background:#faf5ea!important;color:#1f1913!important}
& .daytag .phase{background:#b3261e!important;color:#faf5ea!important}
& .stagetags .bgname{background:#1f1913!important;color:#faf5ea!important}
& .hsock .hsbar i{background:var(--t-seal)}
& .rpstage:not(.hasbg){background:${inkHills()} 50% 100%/100% 45% no-repeat,radial-gradient(circle at 78% 30%,${c('#b3261e/0.8')} 0 42px,transparent 43px),var(--t-stage)}
& .sheet h3::before{content:'';display:inline-block;width:7px;height:7px;margin-right:8px;background:var(--t-seal);vertical-align:3px}
`;
const MOTIFS = { p5: motifP5, mm: motifMm, wh: motifWh, sg: motifSg };

const scope = (css, selector) => css.trim().replace(/&(?=[ {:])/g, selector);
const KIT_ALL = 'html:not([data-vt="cd"])';
function build(dir) {
  const straight = Object.keys(KITS).filter(key => !KITS[key].slant);
  const STRAIGHT = `html:is(${straight.map(key => `[data-vt="${key}"]`).join(',')})`;
  const out = [...FONTS, '/* ⚠ 만들어지는 파일 — 화면 테마 넷. 웹툴 저장소의 tools/themes.js 가 만든다 (직접 고치지 않는다) */'];
  for (const [key, kit] of Object.entries(KITS)) out.push(...variables(key, kit));
  const plain = plainBoxes(dir);
  const plainRules = (rules, scopeTo) => rules.map(([selectors, body]) => `${selectors.map(one => `:where(${scopeTo}) ${one}`).join(',')}{${body}}`);
  out.push(...plainRules(plain.all, KIT_ALL), ...plainRules(plain.straight, STRAIGHT));
  out.push(...onAccent(dir).map(one => `${KIT_ALL} ${one}{color:var(--t-accInk)!important}`));
  out.push(...accentInk(dir).map(one => `${KIT_ALL} ${one}{color:var(--t-accText)}`));
  out.push(...straighten(dir).map(([one, left]) => `${STRAIGHT} ${one}{transform:${left}!important}`));
  out.push(scope(parts(), KIT_ALL), ...emojiPieces());
  for (const [key, kit] of Object.entries(KITS)) out.push(`/* ${key} */`, scope(MOTIFS[key](color => tone(color, kit.light)), root(key)));
  fs.writeFileSync(path.join(dir, 'css/themes.css'), out.join('\n') + '\n');
  console.log(dir, '→ css/themes.css');
}
(process.argv.slice(2).length ? process.argv.slice(2) : ['.']).forEach(build);
