/* 12-01 망령 「시노비 테마 · 도화지랑 묵화 느낌」 「화이트 테마도 칼데아 파생이 아니라 제대로」 「여전히 자글한 글자가 좀 있는거 같은데 칼데아를 참고하지 말도록 해」
   밝은 테마 둘(시노비 sg · 화이트 wh)의 css 를 만든다:  node tools/theme_light.js . ../mangketmon-notes  →  css/shinobi.css · css/white.css
   칼데아 테마는 쓰지 않는다. 기본 화면(css/app.css)의 색 변수 · 글꼴 변수만 바꾸고, 단추 · 탭 · 창 모양을 얹는다.
   두 테마 모두 html[data-lt](화면 밝기 뒤집기 — css/vtheme.css)를 같이 켠다. 색을 직접 적어 둔 칸까지 한꺼번에 밝아지게 하려는 것이라, 여기 색은 전부 「뒤집히기 전」 값이다:
   P(색상, 채도, 밝기, 투명도) 에 화면에 보일 색을 적으면 뒤집히기 전 값으로 바꿔 준다.
   글자가 자글자글해 보이던 것들(한 굵기뿐인 글꼴을 억지로 굵게 · 기울인 단추 · 글자 그림자 · 화면 전체 줄무늬)은 쓰지 않는다. 만들어진 css 는 직접 고치지 않는다. */
'use strict';
const fs = require('fs');
const path = require('path');
/* 화면 = hue-rotate(180deg)(invert(색)). 보일 색에서 거꾸로 셈한다: 뒤집히기 전 = 1 − M·보일 색 (M = hue-rotate 180° 행렬, 두 번 하면 제자리) */
const HUE180 = [
  [-0.574, 1.43, 0.144],
  [0.426, 0.43, 0.144],
  [0.426, 1.43, -0.856]
];
const before = rgb => HUE180.map(row => Math.round(Math.min(1, Math.max(0, 1 - row.reduce((sum, k, i) => sum + (k * rgb[i]) / 255, 0))) * 255));
function hslRgb(hue, sat, light) {
  const s = sat / 100;
  const l = light / 100;
  const k = n => (n + hue / 30) % 12;
  const f = n => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
}
const P = (hue, sat, light, alpha) => `rgba(${before(hslRgb(hue, sat, light)).join(',')},${alpha == null ? 1 : alpha})`;

const SANS = "'Noto Sans KR','IBM Plex Sans KR',system-ui,sans-serif";
const SERIF = "'Noto Serif KR','Noto Sans KR',serif";
const PRETENDARD = "'Pretendard Variable',Pretendard,'Noto Sans KR',system-ui,sans-serif";
const FONT_NOTO = "@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@500;600;700&display=swap');";
const FONT_PRETENDARD =
  "@import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css');";
/* 테마 하나의 생김새 — 색은 전부 화면에 보일 색으로 적는다.
   12-01 망령 「테마별 글씨체 굵기랑 … 폰트도 좀」: 글꼴과 굵기도 테마마다 따로 — fonts(실어 올 글꼴) · body(본문) · head(제목) · button(단추 · 탭) 글꼴,
   weight = 제목 · 단추 · 꼬리표(.tag · label · th) 굵기. 굵기는 실어 온 굵기 안에서만 고른다(없는 굵기는 가장자리가 자글거린다) */
const THEMES = {
  shinobi: {
    key: 'sg',
    paper: [42, 48, 90],
    paper2: [40, 44, 86],
    card: [42, 50, 94],
    card2: [40, 45, 89],
    ink: [25, 25, 11],
    ink2: [25, 20, 24],
    mute: [28, 14, 40],
    line: [30, 20, 62],
    line2: [28, 20, 40],
    accent: [355, 70, 43],
    accent2: [355, 72, 50],
    fonts: FONT_NOTO,
    body: SANS,
    head: SERIF,
    button: SERIF,
    weight: { head: 700, button: 600, label: 500 },
    radius: 0,
    cut: true
  },
  white: {
    key: 'wh',
    paper: [220, 18, 96],
    paper2: [220, 16, 93],
    card: [0, 0, 100],
    card2: [220, 20, 97],
    ink: [220, 18, 13],
    ink2: [220, 12, 28],
    mute: [220, 8, 44],
    line: [220, 12, 80],
    line2: [220, 10, 58],
    accent: [214, 78, 44],
    accent2: [214, 80, 52],
    fonts: FONT_PRETENDARD,
    body: PRETENDARD,
    head: PRETENDARD,
    button: PRETENDARD,
    weight: { head: 700, button: 600, label: 600 },
    radius: 6,
    cut: false
  }
};
const WAVE_LINE = P(215, 10, 25, 0.1);
const WAVE = `radial-gradient(circle at 50% 100%,transparent 11px,${WAVE_LINE} 11px 12px,transparent 12px 15px,${WAVE_LINE} 15px 16px,transparent 16px 19px,${WAVE_LINE} 19px 20px,transparent 20px)`;
const BLOT = `radial-gradient(ellipse 46% 60% at 50% 50%,${P(25, 20, 8, 0.92)} 0 60%,transparent 62%),radial-gradient(circle at 12% 30%,${P(25, 20, 8, 0.85)} 0 9px,transparent 10px),radial-gradient(circle at 90% 68%,${P(25, 20, 8, 0.85)} 0 12px,transparent 13px),radial-gradient(circle at 80% 14%,${P(25, 20, 8, 0.8)} 0 5px,transparent 6px),radial-gradient(circle at 20% 84%,${P(25, 20, 8, 0.8)} 0 6px,transparent 7px)`;
const MOUNTAIN = (width, height, at, light, alpha) => `radial-gradient(ellipse ${width}% ${height}% at ${at}% 100%,${P(215, 12, light, alpha)} 0 55%,transparent 100%)`;
/* 12-01 망령 「진하게 칠해져있는 글자는 … 너무 진하거나 자글거리잖아」: 밝은 테마에서는 설정의 꾸밈 글꼴(Black Han Sans · Do Hyeon)을 쓰지 않는다 —
   --font · --head · --lab 을 !important 로 덮고(설정은 html 의 style 로 들어오므로), 굵기는 실어 온 굵기(700)까지만. 없는 굵기를 흉내 내면 글자 가장자리가 자글거린다 */
function lightType(S, t) {
  return [
    `${S} *{-webkit-text-stroke:0!important;font-synthesis-weight:none}`,
    `${S} :is(b,strong){font-weight:700!important}`,
    `${S} :is(h1,h2,h3,h4){font-family:${t.head}!important;font-weight:${t.weight.head}!important;letter-spacing:0!important}`,
    `${S} :is(button,.btn){font-family:${t.button}!important;font-weight:${t.weight.button}!important;letter-spacing:0!important}`,
    `${S} :is(.tag,label,summary,th){font-weight:${t.weight.label}!important}`
  ];
}
/* 화자 색을 직접 넣은 말풍선(style 에 background)은 vtheme.css 가 한 번 더 뒤집어 제 색으로 보여 준다 → 테마 색을 덮어쓰면 검은 말풍선이 된다. 그런 말풍선은 건드리지 않는다 */
const PLAIN = ':not([style*="background"])';
/* 12-01 망령 「한장 요약, 화이트 테마, 말풍선 뭐 다 개선」: 채팅 말풍선 — 어두운 테마의 흰 말풍선이 밝기를 뒤집으면 검게 나오던 것을 종이 빛 말풍선으로 */
function lightBubbles(S, c) {
  const paperBubble = `background:${c('card')}!important;color:${c('ink')}!important;border:1px solid ${c('line2')}!important;box-shadow:none!important`;
  return [
    `${S} .msg .bub${PLAIN}{${paperBubble}}`,
    `${S} .msg .bub${PLAIN} .who{color:${c('mute')}!important}`,
    `${S} .msg.me .bub${PLAIN}{background:${c('accent')}!important;color:${P(0, 0, 100)}!important;border-color:${c('accent')}!important}`,
    `${S} .msg.me .bub${PLAIN} .who{color:${P(0, 0, 92)}!important}`,
    `${S} .msg:is(.battle,.dice,.whisper) .bub${PLAIN}{background:${c('card2')}!important;color:${c('ink')}!important;border:1px solid ${c('line')}!important;box-shadow:none!important}`,
    `${S} .msg.sys .bub{background:transparent!important;border:0!important;color:${c('mute')}!important}`,
    `${S} .msg.narr .bub${PLAIN}{color:${c('ink2')}!important}`,
    `${S} .msg.me.narr .bub${PLAIN}{color:${P(0, 0, 96)}!important}`,
    `${S} .inbox input,${S} #chatIn{background:${c('card')}!important;color:${c('ink')}!important;border:1px solid ${c('line2')}!important}`
  ];
}
/* 12-01 망령 「오른쪽 테마 글자 조정」: 강조색 바탕에 흰 글씨(#fff)를 박아 둔 칸(채팅 머리띠 · 고른 탭 · GM 꼬리표 …)은 밝기를 뒤집으면 검은 글씨가 돼 안 읽혔다.
   그런 규칙을 그 폴더의 css 에서 찾아 글씨를 종이 빛으로 돌려놓는다. 단추(.btn) · 말풍선(.bub)은 테마가 따로 칠하므로 뺀다.
   고른 것을 하나씩 따로 적는다 — :is() 로 묶으면 세기가 올라가 vtheme.css 의 html[data-lt] 손질(턴 칸 · 좌측 이름표)을 덮는다 */
const ACCENT_BG = /background(-color)?:\s*var\(--red2?[,)]/;
const WHITE_INK = /(^|[;{\s])color:\s*#fff(fff)?\b/;
const MADE = ['shinobi.css', 'white.css'];
function onAccentSelectors(dir) {
  const cssDir = path.join(dir, 'css');
  const found = new Set();
  for (const file of fs.readdirSync(cssDir).filter(name => name.endsWith('.css') && !MADE.includes(name))) {
    const text = fs.readFileSync(path.join(cssDir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors, body] of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!ACCENT_BG.test(body) || !WHITE_INK.test(body)) continue;
      for (const one of selectors.split(',').map(x => x.trim())) {
        if (one && !/data-vt|\.btn|\.bub|^@|^html|^:root/.test(one)) found.add(one);
      }
    }
  }
  return [...found];
}
function onAccent(S, c, dir) {
  const paper = c('card');
  return [
    ...onAccentSelectors(dir).map(one => `${S} ${one}{color:${paper}!important}`),
    `${S} .btn:is(.on,.arm){background:${c('accent')}!important;color:${paper}!important;border-color:${c('accent')}!important}`,
    `${S} .phone .ptitle .pname{font-weight:700!important}`,
    `${S} .phone .ptitle .btn{background:transparent!important;color:${paper}!important;border-color:${c('card', 0.55)}!important}`,
    `${S} .phone .ptitle .btn:hover{background:${c('card', 0.2)}!important}`
  ];
}
/* 두 테마가 같이 쓰는 규칙.
   12-01 15:48 망령 「방 제목 길어지면 이거 밀리는듯」: 웹툴 방 위 띠(.room .top)의 방 이름은 조금 작게 · 한 줄 말줄임 — 길어도 오른쪽 단추(테마 고르기)를 다음 줄로 밀지 않는다 */
function common(t, dir) {
  const S = `html[data-vt="${t.key}"]`;
  const c = (name, alpha) => P(...t[name], alpha);
  const tab = `${S} #sceneTabs button[data-s],${S} .tabs button[data-tab]`;
  return [
    `${S}{--bg:${c('paper')};--bg2:${c('paper2')};--panel:${c('card')};--panel2:${c('card2')};--line:${c('line')};--line2:${c('line2')};--fg:${c('ink')};--fg2:${c('ink2')};--mute:${c('mute')};--red:${c('accent')};--red2:${c('accent2')};--ok:${P(145, 60, 30)};--yel:${P(35, 88, 36)};--yel2:${P(35, 80, 40)};--blue:${P(214, 70, 42)};--skew:0deg;--font:${t.body}!important;--head:${t.head}!important;--lab:${t.body}!important}`,
    ...lightType(S, t),
    ...lightBubbles(S, c),
    ...onAccent(S, c, dir),
    `${S}[data-lt]{background:${c('paper')}}`,
    `${S} *{text-shadow:none!important}`,
    `${S} .top{background:linear-gradient(${c('card2')},${c('paper2')})!important;border-bottom:${t.cut ? '3px double' : '1px solid'} ${t.cut ? c('accent') : c('line')}!important;box-shadow:0 2px 8px ${c('ink', 0.12)}!important;color:${c('ink')}!important}`,
    `${S} .top .name,${S} .top h1{font-family:${t.head}!important;font-size:24px!important;color:${c('ink')}!important}`,
    `${S} .room .top .name{font-size:20px!important;max-width:min(26vw,340px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
    `${S} .btn{clip-path:none!important;border-radius:${t.radius}px!important;background:${c('card')}!important;color:${c('ink')}!important;border:1px solid ${c('line2')}!important;${t.cut ? `border-left:3px solid ${c('accent')}!important;` : ''}box-shadow:none!important;transform:none!important}`,
    `${S} .btn>*,${S} .tag>*,${S} .badge>*{transform:none!important}`,
    `${S} .tag,${S} .badge{transform:none!important;border-radius:${t.radius}px}`,
    `${S} .btn:hover,${S} .btn.pri{background:${c('accent')}!important;color:${c('card')}!important;border-color:${c('accent')}!important}`,
    `${S} .btn.ghost{background:transparent!important}`,
    `${S} .btn.ghost:hover{background:${c('paper2')}!important;color:${c('ink')}!important;border-color:${c('line2')}!important}`,
    `${S} .modal,${S} .card{border-radius:${t.radius ? t.radius + 2 : 0}px!important;border:1px solid ${c('line')}!important;${t.cut ? `border-top:3px solid ${c('accent')}!important;` : ''}background:${c('card')}!important;color:${c('ink')}!important;box-shadow:0 6px 18px ${c('ink', 0.12)}!important}`,
    `${tab}{background:${c('card')}!important;color:${c('ink')}!important;border:1px solid ${c('line')}!important;border-bottom:3px solid ${c('line2')}!important;border-radius:${t.radius}px ${t.radius}px 0 0!important;clip-path:none!important;transform:none!important;box-shadow:none!important}`,
    `${S} #sceneTabs button[data-s].on,${S} .tabs button[data-tab].on{background:${c('accent')}!important;color:${c('card')}!important;border-color:${c('accent')}!important}`,
    `${tab}::before,${tab}::after{content:none!important}`,
    `${tab}>*{transform:none!important}`,
    `${S} ::selection{background:${c('accent')};color:${c('card')}}`,
    `${S} ::-webkit-scrollbar{width:10px;height:10px}`,
    `${S} ::-webkit-scrollbar-thumb{background:${c('line2')};border:2px solid ${c('paper2')};border-radius:${t.radius}px}`,
    `${S} ::-webkit-scrollbar-track{background:${c('paper2')}}`
  ];
}
/* 시노비만: 한지 바탕 · 먹으로 번진 산 · 붉은 해 · 먹 튀긴 판정 띠 · 물결 무늬 에리어 */
function shinobiOnly(t) {
  const S = `html[data-vt="${t.key}"]`;
  const seal = P(...t.accent);
  return [
    `${S} body{background:radial-gradient(circle at 84% 130px,${seal} 0 66px,transparent 67px),radial-gradient(circle at 84% 130px,${P(355, 70, 50, 0.16)} 0 150px,transparent 151px),${MOUNTAIN(46, 34, 16, 22, 0.42)},${MOUNTAIN(36, 48, 40, 26, 0.28)},${MOUNTAIN(52, 30, 76, 20, 0.36)},${MOUNTAIN(28, 22, 97, 18, 0.4)},linear-gradient(${P(...t.paper)},${P(38, 42, 84)})!important;background-attachment:fixed!important}`,
    `${S} .phov .phin{position:relative;background:none!important;border:0!important;box-shadow:none!important;transform:rotate(-4deg)!important;padding:26px 70px!important;color:${P(42, 50, 95)}!important}`,
    `${S} .phov .phin::before{content:'';position:absolute;inset:-14px -46px;z-index:-1;background:${BLOT}}`,
    `${S} .phov .pht{font-family:${SERIF}!important;font-weight:700!important;font-size:44px!important}`,
    `${S} .phov .phs{color:${P(42, 50, 88)}!important}`,
    `${S} .sgb-area{background:linear-gradient(${P(42, 50, 93, 0.9)},${P(42, 50, 93, 0.9)}),${WAVE} 0 0/40px 20px,${WAVE} 20px 10px/40px 20px!important}`,
    `${S} .sgb-col b,${S} .sgb-round{font-family:${SERIF};font-weight:700}`,
    `${S} .sgb-tk{border-radius:0;clip-path:polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%);border:0}`
  ];
}
/* 화이트만: 무늬 없는 담백한 바탕 */
function whiteOnly(t) {
  return [`html[data-vt="${t.key}"] body{background:${P(...t.paper)}!important}`];
}
function build(dir) {
  const head = (name, t) => `${t.fonts}\n/* ⚠ 만들어지는 파일 — ${name} 테마. 웹툴 저장소의 tools/theme_light.js 가 만든다 (직접 고치지 않는다) */\n`;
  fs.writeFileSync(path.join(dir, 'css/shinobi.css'), head('시노비(sg)', THEMES.shinobi) + common(THEMES.shinobi, dir).concat(shinobiOnly(THEMES.shinobi)).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'css/white.css'), head('화이트(wh)', THEMES.white) + common(THEMES.white, dir).concat(whiteOnly(THEMES.white)).join('\n') + '\n');
  console.log(dir, '→ css/shinobi.css · css/white.css');
}
(process.argv.slice(2).length ? process.argv.slice(2) : ['.']).forEach(build);
