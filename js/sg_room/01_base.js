/* ── 조각 01_base.js — 바탕: 상태 읽기 · 권한 · 자리 ── */
/* ---------- 시노비가미 플롯 배틀 (12-01 망령 「웹툴에선 채팅 기능은 가져오되 배틀에선 시노비 플롯 특유로 UI 를 변경」) ----------
   방 설정 「시노비가미 방」(rp.sys = 'sg')이면 배틀 탭 자리에 이 화면이 뜬다 (늦게 부르는 모듈 OM_LAZY.sg).
   12-01 망령 「체력 칸은 왼쪽에 세로로 · 에리어 칸은 넓직하게 · 플롯 배치하면 토큰이 거기로 이동 · 평소엔 1~6 만, 0 과 7 은 인법 · 오의 · GM 조작으로만」.
   담는 곳 (SQL 을 안 바꾸고 좌석 권한 규칙에 맞춘 자리):
     battle.sg                {round, phase:'plot'|'open', field, hen:[상태이상 표]}   — GM 이 쓴다
     battle.trainers.<id>.sg  {kind, life:{분야:false=잃음}, ex, exLost, hencho:[], pos:0~7|null, out}  — 닌자 한 명. 그 자리 PL 도 쓴다
     ready.<id>               = 플롯을 낸 라운드 (모두에게 보이는 「냈음」 표시)
     비밀(om_secret)          PL = kind 'cmd' · id = 자리 {sg:{r, plot}} / GM = kind 'sgplot' · id 'gm' {r, plots:{id:n}} — 공개 전에는 본인과 GM 만 읽는다
   닌자는 이어 둔 세션 노트 캠페인의 닌자 시트(pc.sg · sgnp · GM 이면 sgn)에서 불러온다. 상태이상 표는 제작기 문서 표의 sgdb/hencho_* . */
'use strict';
window.OM_SG_UI = (() => {
  const A = () => window.OM_APP;
  const S = () => window.OM_STORE;
  const esc = s => A().esc(s);
  const FIELDS = ['기술', '체술', '인술', '모술', '전술', '요술'];
  const BATTLEFIELDS = ['평지', '수중', '고소', '악천후', '혼잡', '위험지대'];
  /* 12-01 망령 「전부 다」(전장 효과): 전장마다의 자동 효과 — evade 회피 판정 보정 · fumble 펌블치 더하기 · fumbleDmg 펌블하면 접근전 대미지 · range 공격 인법 간격 더하기 ·
     roundRoll 라운드 끝에 1D6 이 지난 라운드 수 이하면 모두 접근전 대미지 1. 숫자는 감우 기억값 — 망령 확인 필요 */
  /* 12-01 망령 「필요한 배경 자체는 nai 로 뽑아봐」: 기본 전장 여섯의 플롯 칸 배경(NAI V5 Full 1216×832 · 공유 저장소 oremas/sg/field) */
  const FIELD_ART = 'https://jsnvqcvwspxzfnhdethl.supabase.co/storage/v1/object/public/oremas/sg/field/';
  const FIELD_FX = {
    평지: { bg: FIELD_ART + 'plain_mx4dcaw6.webp', icon: '🌾', note: '효과 없음' },
    수중: { bg: FIELD_ART + 'water_mx4dcaw6.webp', icon: '🌊', evade: -2, note: '회피 판정 −2' },
    고소: { bg: FIELD_ART + 'height_mx4dcaw6.webp', icon: '⛰', fumbleDmg: 1, note: '펌블하면 접근전 대미지 1' },
    악천후: { bg: FIELD_ART + 'storm_mx4dcaw6.webp', icon: '⛈', range: 1, note: '공격 인법 간격 +1' },
    혼잡: { bg: FIELD_ART + 'crowd_mx4dcaw6.webp', icon: '👥', fumble: 1, note: '펌블치 +1' },
    위험지대: { bg: FIELD_ART + 'danger_mx4dcaw6.webp', icon: '☠', roundRoll: true, note: '라운드 끝 1D6 ≤ 지난 라운드 수면 모두 접근전 대미지 1' }
  };
  const MY = { round: -1, plots: {}, extra: {}, loaded: '' }; /* 이번 라운드에 내가 고른 플롯 (공개 전에는 이 브라우저와 비밀 칸에만) */
  const battle = () => A().ST.state.battle || {};
  const meta = () => battle().sg || {};
  const round = () => +meta().round || 1;
  const phase = () => meta().phase || 'plot';
  const isGm = () => A().ST.role === 'gm';
  /* 12-18 망령 「PL에게 숨기기 버튼이 안보여요」: 편(side)은 닌자 칸 맨 위(battle.trainers[id].side)에 있고 sg 안에는 없어서, c.side 를 보는 곳
     (시트 탭 NPC 표시 · 숨기기 단추 · 세션 노트 링크 · 에필로그 PC 목록 · 전투 기록 NPC 표시)이 모두 NPC 를 못 알아봤다 — 여기서 같이 꺼내 준다 */
  const chars = () =>
    Object.entries(battle().trainers || {})
      .filter(([, t]) => t && t.sg)
      .map(([id, t]) => Object.assign({ id, name: t.name || id, image: t.image || '', side: t.side || '' }, t.sg));
  /* 12-19 시노비 피드백 「캐릭터 꺼내기만 해도 전투에 참가 … 전투 참가/전투참가제외는 따로」: bench = 방에는 있지만 전투 밖(탈락과 다름).
     플롯 · 공개 · 속도 칸 토큰 · 인법/오의 상대 · 라운드 끝 처리는 전투에 든 닌자(fighting)만 센다. 드라마 판정 · 감정 · RP 카드는 그대로 */
  const fighting = c => !c.out && !c.bench;
  /* 12-14 전체 검토: 그림 없는 닌자의 머리글자 — 방에 같은 첫 글자가 또 있으면(「시험 갑」 · 「시험 을」) 마지막 글자로 갈라 보인다 */
  function initialOf(c) {
    const name = String((c && c.name) || '').replace(/\s/g, '');
    const first = name.slice(0, 1);
    const clash = chars().some(
      o =>
        o.id !== c.id &&
        String(o.name || '')
          .replace(/\s/g, '')
          .slice(0, 1) === first
    );
    return clash ? name.slice(-1) : first;
  }
  const seated = id => !!(A().ST.state.seats || {})[id];
  const mine = id => A().ST.seat === id;
  const canEdit = id => isGm() || mine(id);
  /* 플롯을 내가 대신 정하는 닌자: PL 은 자기 자리, GM 은 아무도 안 앉은 닌자 */
  const plotter = id => (isGm() ? !seated(id) : mine(id));
  const ready = id => +(A().ST.state.ready || {})[id] === round();
  /* 전투 중(플롯이 공개된 뒤)에만 전장 효과가 든다 */
  /* 12-01 망령 「지형 효과 자체 제작이나 커스텀 기능 있으면 좋을듯」: GM 이 만든 전장은 방(battle.sg.fields 목록)에 두고, 기본 전장 표와 한 표로 읽는다 */
  const customFields = () => (meta().fields || []).filter(f => f && f.n && !FIELD_FX[f.n]);
  const fieldNames = () => BATTLEFIELDS.concat(customFields().map(f => f.n));
  const fieldOf = name => FIELD_FX[name] || customFields().find(f => f.n === name) || FIELD_FX.평지;
  const fieldFx = () => (phase() === 'open' ? fieldOf(meta().field || '평지') : {});
  const henOf = name => (meta().hen || []).find(h => h.n === name) || {};
  const glossOf = (type, name) => ((meta().gloss || []).find(g => g.type === type && g.n === name) || {}).fx || '';
  const path = (id, ...rest) => ['battle', 'trainers', id, 'sg', ...rest];

