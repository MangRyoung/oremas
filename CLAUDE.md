# CLAUDE.md — 오레마스(웹툴) 저장소

- **배틀 진행 · RP 를 맡았다면** 먼저 [`ai/README.md`](ai/README.md) 를 읽고 그 순서를 따른다 (배틀 진행 지침 → 진행 기록). 진행 중 새로 알게 된 것은 `ai/battle-log.md` 에 한 줄씩, 지침(`ai/battle-guide.md`)은 GM(망령)이 확인한 것만 고친다.
- **코드 작업**이라면: 시뮬레이터는 `sim/인수인계.md`, 웹툴 전체는 `README.md` 부터.
- 사용자에게는 한국어로 답한다.

## 코드 지침 (2026-11-26 망령 「앞으로 수정할 때 코드가 난잡해지지 않게」)

코드 정리(죽은 것 걷기 → 한 줄 함수 풀기 → 큰 파일 나누기)를 2026-11-26 에 마쳤다. 그 모양을 지키는 약속이다. **고치기 전에 읽고, push 전에 아래 「push 전 점검」을 그대로 한다.**

### 쓰는 모양
1. **한 줄에 한 문장.** 함수 하나를 한 줄에 몰아 쓰지 않는다. 들여쓰기 2칸 · 작은따옴표 · 줄 너비 150 (`.prettierrc.json`). 새로 쓴 코드도 같은 모양으로 쓰고, push 전에 `npx prettier@3.8.1 --check .` 가 통과해야 한다. (12-23: 판을 3.8.1 로 못 박았다 — `prettier@3` 만 쓰면 새 판이 나올 때마다 안 건드린 파일의 줄 바꿈이 달라진다. 판을 올릴 때는 다섯 저장소를 같이 올리고 정렬만 한 커밋을 따로 낸다)
2. **함수는 한 가지 일만.** 화면 두 장(100줄쯤)을 넘기면 이름 붙은 작은 함수로 나눈다. 이미 큰 함수(`openAttack` 등)에 기능을 더할 때는 그 안에 줄을 보태지 말고, 새 함수를 만들어 부른다.
3. **같은 일을 하는 코드는 한 벌만.** 새로 만들기 전에 저장소 전체(다른 도구 저장소도)에서 같은 기능을 검색한다. 글을 읽어 판정하는 것(조건 · 계기 · 분수 · 배율)은 **표 하나 + 판정 함수 하나**로 둔다(본보기: fx 의 `PRE_COND` · `FRAC`, battle_ui 의 `TURN_PRE` · `TURN_DID`). 새 경우가 생기면 표에 줄을 더한다 — 정규식을 함수 안에 또 박지 않는다.
4. **죽은 코드를 남기지 않는다.** 옛 판을 `…Old` 로 바꿔 두거나 주석으로 막아 두지 않는다(git 에 남아 있다). 안 쓰게 된 함수 · 상수 · 인자는 그 커밋에서 지운다. `npx eslint@9 js` 의 「never used」 가 새로 생기면 안 된다.
5. **결정 주석은 함수(또는 표) 위에.** `/* 11-26 망령 「…」: 무엇을 왜 */` 꼴로 한두 줄. 코드 줄 끝에 길게 달지 않는다. 결정 주석은 지우지 않는다(그 코드가 통째로 사라질 때만 같이 사라진다).
6. **이름은 뜻이 보이게.** 맨 위 층 함수 · 상수는 한두 글자 이름을 새로 만들지 않는다. 같은 파일 같은 층에 같은 이름을 두 번 선언하지 않는다(뒤의 것이 앞의 것을 덮는다 — 11-26 `EVM.pot` 사고).
7. **기능 고치기와 정리를 한 커밋에 섞지 않는다.** 정리 커밋은 「동작 그대로」여야 하고, 그렇다고 커밋 글에 적는다.
8. **태그 속 처리기(`onclick=` · `onerror=` …)와 줄 안 `<script>` 를 쓰지 않는다**(12-29 망령 「제작물들 보안조치를 전체적으로 검토하자고」). `js/csp.js` 가 막아서 돌지 않는다 — `data-…` 를 달고 js 에서 addEventListener 로 듣는다. 바깥 주소의 js 를 새로 부르면 `js/csp.js` 의 `FROM` 에 더한다. CSP 를 `index.html` 에 `<meta>` 로 바로 적지 않는다(js 를 미리 못 받아 첫 화면이 몇 배 느려진다).

### 큰 파일은 조각에서 고친다
- 조각으로 나눈 파일은 **조각 폴더에서 고치고** `node tools/parts.js` 로 합친 파일을 다시 만든다. **합친 파일을 직접 고치지 않는다**(다음에 만들 때 사라진다). 첫 줄에 「⚠ 만들어지는 파일」 이라고 적혀 있다.
- 조각은 이름 순서대로 그대로 이어 붙을 뿐이다. 조각 하나는 온전한 js 가 아닐 수 있다(문법 확인은 합친 파일로). 문장 중간에서 조각을 가르지 않는다.
- 조각 첫 줄의 `── 조각 이름.js — 설명 ──` 주석은 지우지 않는다. 새 영역이 생기면 번호 붙은 새 조각을 만든다(한 조각이 4,000줄을 넘기면 가른다).
- 합친 파일을 통째로 정렬했을 때만 `node tools/parts.js --split` 으로 조각에 되돌린다.

### push 전 점검 (차례대로)
1. `node tools/parts.js` (조각이 있는 저장소) → `node tools/parts.js --check`
2. 바뀐 js 마다 `node --check`
3. `npx prettier@3.8.1 --check .` · `npx eslint@9 js` (새 경고 없음)
4. 배틀 · 효과 엔진 · 제작기 fx 를 건드렸으면 시뮬 대조: 고치기 전 · 후를 같은 씨앗으로 돌려 결과가 같은지(정리일 때) 또는 뜻한 대로만 달라졌는지(기능일 때). **시뮬은 저장소 밖에 복사해서 돌린다** — `sim/records` · `sim/report` 가 딸려 올라가지 않게.
5. 바뀐 파일의 판 번호(`?v=`)를 올린다(아래 「판 번호 자리」).
6. push → 라이브에서 데스크톱 · 모바일 둘 다 확인(콘솔 오류 없음 · 고친 화면을 실제로 열어 봄). 새 기능이면 방 시험까지.

### 이 저장소(웹툴 · 시뮬)에서 걸리는 것
- **조각**: `js/battle_ui/` (21 조각 — 공격 창의 「굴리기」 · 「적용」 본체는 `141_attack_roll.js` · `142_attack_apply.js`, 창을 여는 `openAttack` 은 `14_attack.js`) → `js/battle_ui.js`, `js/sg_room/` (21 조각) → `js/sg_room.js`, `js/app/` (12 조각) → `js/app.js`, `js/rp_ui/` (15 조각) → `js/rp_ui.js` (뒤의 둘은 12-14 에 나눔). 다음으로 큰 `skill_ui.js` · `dungeon_ui.js` · `sheet_ui.js` 도 4,000줄을 넘기면 같은 방식으로 나눈다(`tools/parts.js` 의 `TARGETS` 에 한 줄 · `.prettierignore` · `eslint.config.js` 에 조각 폴더).
- **턴 자동 처리**(12-27 · `js/battle_ui/05_owner_auto.js`): 횟수 차감 · 순서 열쇠 · 두 단계 고유 ② · 선행 발동 · 차례 공개는 트레이너마다 「맡는 창 하나」(`autoOwner`)가 한다. `battle.host`(누가 턴을 열었나)로 가르지 않고, 「했다」를 창 안 변수에 적지 않는다(배틀 상태 `pcTurn` · `ok` · `fired` · `pf` · `cmds.mons` 로만 본다). 새 자동 처리는 `AUTO` 표에 줄을 더한다.
- **휴대폰 「내 편성」**(12-31 망령 「폰의 파티 기능에서 능동적으로 파티원의 멤버 구성(2체, 3체, 6체, 또는 0체로 미참여 설정)이 가능하면」 · 「8체까지 되게 해」): 화면은 `js/phone_team.js`(`OM_PHTEAM` · `css/phone_team.css`), 자료는 `roster.trainers.<id>.team`(데려갈 포켓몬 id 목록 — 없으면 전부, `[]` 면 미참여)과 `pickN`(적은 편성일 때 들고 갈 4식 · 6령 — `{2: {o, c}, 3: {o, c}}`, 2체용 · 3체용 따로). 누가 나가는지는 `js/app/07_battle_link.js` 의 `twoPids` · `sitsOut` · `teamPicks` 로만 판정하고 따로 세지 않는다. 시트를 새로 받아 넣는 코드는 `sheet_ui.js` `keepTeam` 처럼 이 둘을 이어 준다. 카드 네 칸은 `sk3_ui.js` `setSlot`(제작기 시트에도 같이 적힌다) 하나로 바꾼다.
- **4식 · 6령이 섞이는 범위**(12-31 망령 「4식 6령 혼합은 던전 탐사/배틀 중인 멤버끼리만」): 누가 나가 있는지는 `js/ppool.js` `outing` · `mixWith` 로만 판정한다(배틀에 올라간 트레이너 → 던전 일행 → 개시 전이라도 배틀에 불러온 사람 → 다 아니면 안 섞음). 한 묶음이 아니면 휴대폰 「파티」에 합계를 내지 않고 사람마다 보여 준다. 여럿의 횟수를 더할 때는 `itemsFor` 로(함께 지시로 합친 트레이너를 두 번 세지 않게). 던전 일행 `dg.list.<id>.pt` 는 들어갈 때마다 GM 이 고른다(`js/dungeon_ui.js` `ptEnter`, 고르는 창은 얼굴 카드 `js/dg_party.js` · `css/dg_party.css` — 이름만 늘어놓은 체크 목록 `ul.pick` 으로 새 창을 만들지 않는다) — 좌석 전원을 일행으로 치던 기본값으로 되돌리지 않는다.
- **배틀맵 말풍선**(12-29): 글은 `js/battle_ui/032_tips.js` 가 만들어 `title`(제목 `data-th` · 갈래 `data-tk`)에 넣고, 꾸며서 띄우는 것과 【태그】 뜻 붙이기는 `js/tip.js`(`OM_TIP`) 한 벌이다. 끄고 켜는 것은 내 설정의 `tip`(`js/prefs_ui.js`, 이 브라우저에만). 새 칩 · 칸을 만들면 `tipAt(제목, 갈래, 글)` 을 붙인다. 말풍선은 마우스에서만 뜨니 휴대폰에서도 꼭 봐야 하는 글은 화면에 줄로 보인다(지시 창 `orderLine` · 발동 창 `.fireff`). 상대가 숨긴 것은 `title` 에도 적지 않는다.
- **판 번호 자리**: `index.html` 의 `<script src="…?v=">` 와 `#omLazy` 표(늦게 부르는 모듈 — `js/boot.js` 가 읽어 `window.OM_LAZY` 로 둔다). 제작기에서 불러오는 fx · potlint 는 `index.html` 의 `mangketmon-maker/js/…?v=` 줄.
- **시뮬이 웹툴 원문에 기대는 곳** — 아래를 건드리면 시뮬도 같이 본다:
  - `sim/lib/webtool.js` `PATCH`: `battle_ui.js` 에 끼워 넣는 자리 다섯(`function askYes(q, yes, no) {` · `function uiCtx(b, self, name, area) {` · `function openAttack(mid, opt) {` · `function attackRoll(AENV) {` · 끝의 `return { illuMask, concealLog,`). 못 찾으면 시뮬이 오류로 멈춘다.
  - `sim/lib/webtool.js` `NAMES`: 시뮬이 이름으로 꺼내 쓰는 battle_ui 안쪽 함수 · 상수. **이름을 바꾸거나 지우기 전에 여기서 검색.** (eslint 가 「안 쓴다」고 해도 여기 있으면 쓰는 것 — 예: `semiOf`)
  - **시뮬은 공격 창 · HP 창을 그대로 돌린다(12-15)**: `sim/lib/fight.js` 가 웹툴 `openAttack` · `openHp` 를 가짜 창(`sim/lib/formdom.js` — 창 글에서 id · data-* 칸만 읽어 값을 든다)으로 열고 「굴리기」(`#aroll`) · 「적용」(`#aapply` · `[data-hp="apply"]`)을 누른다. 그래서 판정 · 적용을 고치면 시뮬은 저절로 따라간다. 대신 **창의 칸 id · 단추 id · `data-t` · `data-crk` · `data-ag` · `data-guard` 이름을 바꾸거나, 굴리기 · 적용에서 새 화면 기능(formdom 에 없는 찾기 꼴 · 요소 기능)을 쓰면 시뮬이 「[시뮬 공격 창] …」 경고를 낸다** — 그때는 `formdom.js` 를 맞춘다. 굴리기가 받는 묶음(`AENV.ALIVE` 의 `RESULT` · `ACCKEEP`)과 결과 칸(`targets[].acc · hits · dmg · hp · sec · _mv · _opt`)은 시뮬 은열쇠 카드(`cardsOnRoll`)가 읽는다. 아직 손으로 옮긴 것은 지시가 보는 기대 대미지 `estimate` · 변화기 고르기 `statusPick` 뿐이다.
  - **공격 창을 정리(동작 그대로)할 때의 대조**: 시뮬이 `openAttack` → 굴리기 → 적용 → HP 적용을 같은 씨앗으로 돌리므로 **시뮬 대조(「push 전 점검」 4)로 본다** — 고치기 전 · 후의 `battle --log` 로그가 글자까지 같아야 한다. 화면에 그려지는 것(창 모양 · 단추 동작)은 시뮬이 못 보니 `tools/atkcheck.js`(브라우저 콘솔 — 감우 것 시험 방)나 방에서 직접 본다.
  - `sim/lib/env.js` `SRC_PATCH`: 제작기 `fx.js` 의 `function stEn(kor)` · `function rmAll()` 과 `const r = rm(key) || …` 줄. 못 찾으면 시뮬이 「[시뮬] … 자리를 못 찾았다」 경고를 낸다(12-22) — 그 줄들을 고쳤으면 시뮬을 한 번 띄워 경고가 없는지 본다.
  - `sim/lib/fetch.js` 는 `js/config.js` 를 글자로 읽는다 → `config.js` 는 정렬하지 않는다(`.prettierignore`).
- **시노비가미 방**(`js/sg_room.js` · 방 설정 `rp.sys = 'sg'`): 특기표 · 목표값 계산은 세션 노트 저장소의 `js/sg_db.js` 를 그대로 불러 쓴다(`index.html` 의 `OM_LAZY.sgdb` — 세션 노트에서 그 파일의 판 번호를 올리면 여기도 올린다). 시노비 테마 `css/shinobi.css` 는 화이트 테마 `css/white.css` 와 함께 `node tools/theme_light.js . ../mangketmon-notes` 가 만드는 파일이라 직접 고치지 않는다(칼데아 테마와는 무관 · 두 테마 모두 `html[data-lt]` 밝기 뒤집기를 같이 켠다).
- **아컴호러 방**(방 설정 `rp.sys = 'mkh'`): 이 저장소에는 연결 줄 `js/mkh_link.js`(`OM_LAZY.mkh`)와 `app.js` 의 룰 시스템 표 `SYS_BATTLE` 뿐이다. 탁자의 화면 · 규칙은 망캄호러 저장소(MangRyoung/mangkham-horror)의 `room/` 에 있고 그쪽 `version.json` 판 번호를 따라간다 — 탁자를 고칠 때는 그 저장소를 고친다. 탁자는 방 상태의 `battle.mkh`(자리에 앉은 PL 도 쓰는 자리), 조사자는 이어 둔 세션 노트의 조사자 시트.
- **드롭박스 업로더와 맞물리는 곳**(12-22): 망령 PC 의 업로더 화면(localhost:5078 · 저장소 밖 `D:\TRPG\망각\06_도구\업로더\드롭박스 업로더\`)이 `inbox.html`(`js/inbox_page.js`)을 작은 창으로 열어 곡을 넘기고, 이 창이 웹툴 로그인으로 방의 `rp.bgmX` 에 넣는다. 주고받는 말의 모양(`js/inbox_page.js` 머리글)을 바꾸면 업로더 화면도 같이 고친다. 방 브금 목록을 읽고 넣는 규칙은 `js/bgmlist.js` 한 벌(웹툴 BGM 창 · 보내기 창이 같이 씀). 거꾸로 웹툴이 업로더 도우미를 부르는 곳은 `js/dbxhelp.js`.
- **포트레이트 따기는 한 벌**(12-22): 화면과 동작은 `js/cut_core.js` · 모양은 `css/cut.css`. 떨어진 조각 찾기 · 인물 외곽선 · 고운 축소의 계산은 `js/cut_tidy.js`(12-28 · 화면을 모르는 순수 계산 — 망령 님의 「에셋 정리 도구」와 결과가 픽셀까지 같아야 한다). 화면은 둘(`#workSeg`): 「자르기 · 모양」 · 「배경 · 조각 지우기」(보기 배율이 따로라 확대해도 구도가 안 바뀐다). 배경 지우기 모델은 `cut_core.js` 의 `MODELS` 표(12-28 「정밀」 ToonOut · 「빠르게」 ISNet · 「사진」 BiRefNet lite, 그래픽카드가 못 돌리면 `alt`). 「정밀」은 허깅페이스 원본 가중치 + 작은 설계도 `dl/toonout-graph.onnx.gz`(`tools/toonout_graph.py` 가 만듦 — 원본 판을 바꾸면 같이 새로). 가장자리에 섞인 바탕 빛깔은 `OM_TIDY.unmix` 가 뺀다. 모델 파일을 받고 보관하는 것은 `js/model_keep.js`(12-28 `OM_MODELKEEP` — 찾는 차례는 브라우저 조각 보관함 → PC 도우미 폴더의 「모델」 → 허깅페이스, 끊기면 이어 받기. 도우미 쪽 `/api/model` 은 `uploader.ps1` 7판과 짝이고 부르는 곳은 `js/dbxhelp.js` `model` · `keepModel`). 사이트의 `cutter/index.html`(다른 도구가 `js/cutter.js` 로 띄움)과 업로더 화면이 같은 것을 쓴다. 고친 뒤 `node tools/uploader_sync.js "<업로더 화면.html>"` 로 업로더 화면 안의 사본을 맞추고(`--check` 는 비교만) 망령 PC 폴더에 넣는다. `js/cutter.js` 의 `CUTTER_URL` 과 `cutter/index.html` 의 판 번호도 올린다.
- **스탠딩 순서 · 복장**(12-27): 제작기 저장소의 `js/stands.js`(`OM_STANDS` · `css/stands.css`) 한 벌을 `index.html` · `inbox.html` 이 불러 쓴다. 스탠딩은 `outfit`(복장) · `no`(안 변하는 번호)를 들고, 채팅 줄의 `sx` 는 자리 번호가 아니라 `no` 다 — 쓸 때는 `sxOf(c)`, 읽을 때는 `sxIdx(c, sx)` · `OM_STANDS.at`. 이름으로 표정을 찾는 것은 `standIdxByLabel` 하나로(지금 복장 먼저).
- **업로더 장**(12-25): `cutter/index.html` 은 그냥 열면 탭 셋(포트레이트 따기 · BGM · 파일 올리기 · 받은 것 — 뒤의 둘은 `js/up_page.js`, 올리기는 `js/dbxhelp.js` 로 PC 도우미를 부름)이고, 세션 노트(`js/up_ui.js`) · 4판 제작기(조각 `10_picin.js` `openUpTab`)의 「업로더」 탭이 `?tool=notes|d4e` 로 이 장을 그대로 띄운다. `?embed=1`(그림 칸의 ✂)은 자르기만. 이 장을 고치면 두 도구의 주소 판 번호(`v=`)도 올린다. 파일 올리기는 이 브라우저에 드롭박스를 연결해 뒀으면 도우미 없이 바로 간다(`js/dbxweb.js` `OM_DBXWEB` — 연결 정보는 그 브라우저의 localStorage `om.dbxweb` 에만, 저장소 · 서버 · 방 상태에 넣지 않는다). 유튜브 받기만은 도우미.
- **내 이미지**(12-30 망령 「이렇게 이미지 관리 시스템 만들어두면」 · 「세션노트 제작기 4판 모두」 · 「철저하게 검토 개선」): 업로더 장의 탭 `?tab=imgBox`(관리자만). 화면 `js/imgbox.js`(`OM_IMGBOX`) · `css/imgbox.css`, 자료 `js/imgbox_data.js`(`OM_IMGDATA`), DB `supabase/patch_2026-12-30_그림정리.sql`(`om_img_*`). 지우기는 휴지통 → 다시 세기(`om_img_ready`) → 영구 삭제 순서뿐이고 쓰는 그림 · 지난 기록 · 하루 안에 올린 그림은 DB 가 막는다. **이미지 주소를 담는 표 · 필드 · 줄인 주소 꼴을 새로 만들거나 코드에 저장소 주소를 박으면 `om_img_refs`(와 `om_img_paths`)에 꼭 더한다** — 빠지면 쓰는 그림이 「안 쓰는 것」 으로 보인다(로그 정리기의 `~폴더/…` 줄인 주소가 그렇게 빠질 뻔했다). 고치면 `cutter/index.html` 의 `?v=` 와 부르는 쪽 셋(노트 `js/up_ui.js` `PAGE` · 제작기 조각 `18_tidy.js` `IMG_PAGE` · 4판 조각 `10_picin.js` `UP_PAGE`)의 판 번호를 같이 올린다.
- **폴더 통째로 배경 지우기**(12-28): 업로더 장의 넷째 탭이자 업로더 화면의 셋째 탭이다(따로 있던 `cutter/batch.html` 은 그 탭으로 보내는 한 줄만 남음). 화면 · 동작은 `js/cut_batch.js`(`OM_CUTBATCH.mount({ box, worker })` — 화면 틀도 이 안에), 검사 계산은 `js/cut_check.js`, 모양은 `css/cut_batch.css`. 포트레이트 따기와 한 장에 같이 뜨므로 **칸 이름은 모두 `cb-` 로 시작하고 모양은 `.cbatch` 안에서만** 먹게 쓴다. 배경은 업로더 자신을 안에 한 번 더 띄워(`?guest=1&auto=1`) 지운다 — 그 일꾼 창은 설정을 창 안에서만 들고 그림을 기억하지 않는다. 원본은 폴더 여러 개 · 낱장 그림을 섞어 넣고(단추 · 끌어 놓기) 읽기만 한다. 세 파일도 `tools/uploader_sync.js` 가 업로더 화면에 넣는다. 도구 안에 띄운 장(`?tool=`)에서는 탭 단추를 감춘다.
- **곡 손질**(12-22): 곡마다의 음량 · 앞뒤 · 되돌아갈 곳은 `rp.bgmX.meta[songKey(주소)]`, 방 효과음은 `rp.seX`. 규칙 · 재생은 `js/bgmlist.js`, 재기는 `js/loud.js`, 고르는 칸은 `js/bgmcue.js`(뒤의 둘은 `OM_LAZY`). BGM audio 의 음량은 `volOf(a)` 로만 정한다(내 음량 × 곡 맞춤).
- **로그인 · 저장 잠금은 한 벌**(12-29 망령 「디코 인증으로 바꿔서 관리하지?」 · 「DB가 관리 더 중요해」): `js/dcauth.js`(`OM_DC`)를 웹툴 · 세션 노트 · 로그 정리기 · 제작기 둘 · AA 열람기 · 망캄호러가 그대로 불러 쓴다 — 고치면 그 도구들 `index.html`(로그 정리기는 `logtool/oremas-addon.html`)의 `dcauth.js?v=` 를 같이 올린다. 디스코드에서 돌아오는 자리는 `login/` 한 장(`js/dclogin_page.js`), 서버 확인은 Edge Function `discord-login`(JWT 확인 끔). 켜고 끄는 것은 표 `om_dc_conf` 한 줄(`client` 앱 번호 · `docs_lock` 제작기 자료 잠금 · `signup_pw` · `login_pw` · `wait_new` 새 계정 승인). 디스코드가 털렸을 때 막는 것(관리자는 비밀번호까지 · 승인 · 기기 내보내기 · 고친 것 되돌리기 `om_docs_undo`)은 관리자 패널과 「내 계정」에. 공유 DB `docs` 에 쓰는 코드는 꼭 `OM_DC.fetch` 를 거친다(로그인 표 `x-om-token` 을 붙이고, 막히면 로그인 띠를 띄운다). 12-30 부터 4판 조우 · 몬스터 · 보상 전용 아르마(kind `dnd4e_enc*` · `dnd4e_mon` · `dnd4e_house`)는 **읽을 때도** 로그인 표를 본다(`dcauth.js` `isGuarded` · `supabase/patch_2026-12-30_4판조우권한.sql` — `docs` 의 네 정책과 `mk_deleted` 를 바꾼다. 이 둘을 고치는 패치를 새로 만들 때 규칙을 덮지 않게).
- `sim/ui/index.html` 안의 스크립트도 같은 모양으로 쓴다. 새 기능은 `sim/ui/*.js` 로(본 스크립트보다 먼저 읽히니 맨 위층엔 함수만). 오래 걸리는 일은 `sim/lib/work.js` 에 넣고 `jobStart` 로 부른다(12-22).
- 웹툴과 세션 노트가 같이 쓰는 기능을 고치면 세션 노트 쪽도 같이 맞춘다. 룰 정정은 시뮬에도 반영한다.
