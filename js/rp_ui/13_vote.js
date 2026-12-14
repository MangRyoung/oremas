  /* ── 조각 13_vote.js — GM 투표 ── */
  /* ----- GM 투표 (10-23 벨벳 참고) -----
    rp.vote = {id,q,opts:[{id,t}],anon,blind,open,at,who?:[좌석],res?:{n:{opt:표},win:[opt],total}}
    표는 각 좌석이 자기 칸 pub/<좌석>/vote = {id,opt,at} 에 넣는다 (좌석이 쓸 수 있는 곳). 같은 단추를 다시 누르면 취소, 다른 단추면 바꾸기.
    GM 이 마감하면 그때 표를 세어 rp.vote.res 에 박고 로그에 결과 한 줄. 「닫기」로 무대에서 내린다. 접기·펴기는 내 화면에서만 */
  const VOTE = { seen: '', hid: '' };
  /* 12-10 망령 「투표 기능 권한자를 따로 정해둘 수 있게 · 이런 건 PC만 투표했으면」: v.who = 투표할 수 있는 자리 목록(없으면 앉은 자리 모두) */
  function voteSeats(v) {
    if (v && Array.isArray(v.who)) return v.who;
    return Object.keys(A().ST.state.seats || {});
  }
  function canVote(v) {
    const ST = A().ST;
    return ST.role === 'seat' && !!ST.seat && voteSeats(v).includes(ST.seat);
  }
  /* 투표 열기 창의 「투표할 사람」 후보: 로스터 트레이너(추가 파티 ~n · 야생 빼고) + 로스터에 없는 앉은 자리. 분류는 시트 탭과 같은 trCls (PC · 객원 · NPC) — 거기서 못 정하면 제작기 종류(NPC 가 아니면 PC) */
  function voterCands() {
    const ST = A().ST;
    const ro = (ST.state.roster || {}).trainers || {};
    const seats = ST.state.seats || {};
    const SH = window.OM_SHEET_UI;
    const c = { r: ST.state.roster || {}, ST, gm: gm() };
    const ids = [...new Set(Object.keys(ro).concat(Object.keys(seats)))].filter(id => !String(id).includes('~') && !(ro[id] || {}).wild);
    const clsOf = id => (ro[id] ? (SH && SH.trCls && SH.trCls(c, id)) || (ro[id].kind === 'npc' ? 'npc' : 'pc') : '');
    return ids.map(id => ({ id, name: seatName(id), cls: clsOf(id), sat: !!seats[id] }));
  }
  function seatName(id) {
    const ST = A().ST;
    const t = ((ST.state.roster || {}).trainers || {})[id] || ((ST.state.battle || {}).trainers || {})[id];
    return (t && t.name) || ((ST.state.seats || {})[id] || {}).name || id;
  }
  function tally(v) {
    const pub = A().ST.state.pub || {};
    const n = {},
      who = {};
    for (const o of v.opts) ((n[o.id] = 0), (who[o.id] = []));
    let total = 0;
    const allow = Array.isArray(v.who) ? new Set(v.who) : null;
    for (const sid in pub) {
      if (allow && !allow.has(sid)) continue;
      const pv = (pub[sid] || {}).vote;
      if (!pv || pv.id !== v.id || !(pv.opt in n)) continue;
      n[pv.opt]++;
      who[pv.opt].push(sid);
      total++;
    }
    return { n, who, total };
  }
  function drawVote(el) {
    const box = $('#voteov', el);
    if (!box) return;
    const v = R().vote;
    if (!v || !v.id) {
      box.innerHTML = '';
      box._h = '';
      return;
    }
    if (VOTE.hid === voteKey(v)) return drawVoteMini(box, v);
    const ST = A().ST;
    const g = gm();
    const t = v.open ? tally(v) : Object.assign({ who: {} }, v.res || { n: {}, total: 0 });
    if (!v.open) {
      const live = tally(v);
      t.who = live.who;
    }
    const mine = ST.role === 'seat' ? ((ST.state.pub || {})[ST.seat] || {}).vote || {} : {};
    const myOpt = mine.id === v.id && canVote(v) ? mine.opt : '';
    const hide = v.open && v.blind && !g;
    const seats = voteSeats(v);
    const mayVote = v.open && canVote(v);
    const win = v.res ? v.res.win || [] : [];
    const opt = o => {
      const c = (t.n || {})[o.id] || 0;
      const pct = hide ? 0 : Math.round((c / Math.max(1, v.open ? Math.max(t.total, 1) : Math.max(t.total, 1))) * 100);
      const ws = (t.who || {})[o.id] || [];
      return `<button class="vo ${myOpt === o.id ? 'mine' : ''} ${win.includes(o.id) ? 'win' : ''}" data-vote="${esc(o.id)}" ${mayVote ? '' : 'disabled'}><span class="vbar" style="width:${pct}%"></span><span class="vt">${win.includes(o.id) ? '👑 ' : ''}${esc(o.t)}</span>${!v.anon && !hide && ws.length ? `<span class="vwho">${ws.map(voterFace).join('')}</span>` : ''}<b class="vc">${hide ? '?' : c}</b></button>`;
    };
    const status = v.open
      ? `${t.total}/${seats.length || '?'}명 투표${v.blind ? ' · 결과는 마감 뒤' : ''}${v.anon ? ' · 익명' : ''}${Array.isArray(v.who) ? ` · ${voterNote(v)}` : ''}`
      : `마감 · ${t.total}표`;
    const h = `<div class="vote ${v.open ? '' : 'done'}"><div class="vhead" data-vhide title="눌러서 작게 접기"><b>🗳 ${v.open ? '투표' : '투표 결과'}</b><span class="vq">${esc(v.q)}</span><span class="vhide">접기 ▴</span></div>
   <div class="vopts">${v.opts.map(opt).join('')}</div><div class="vfoot"><span>${status}</span>${voteHint(v, myOpt)}<span class="sp"></span>${g ? (v.open ? `<button class="btn xs pri" data-vact="close">마감</button><button class="btn xs ghost" data-vact="cancel">취소</button>` : `<button class="btn xs" data-vact="again">다시 열기</button><button class="btn xs ghost" data-vact="dismiss">닫기</button>`) : ''}</div></div>`;
    if (box._h !== h) {
      box.innerHTML = h;
      box._h = h;
    }
    box.querySelectorAll('[data-vote]').forEach(
      b =>
        (b.onclick = async () => {
          const o = b.dataset.vote;
          const cur = ((A().ST.state.pub || {})[A().ST.seat] || {}).vote || {};
          const same = cur.id === v.id && cur.opt === o;
          if (await A().set(['pub', A().ST.seat, 'vote'], same ? null : { id: v.id, opt: o, at: Date.now() }))
            A().toast(same ? '표를 거뒀다' : '투표했다: ' + (v.opts.find(x => x.id === o) || {}).t);
        })
    );
    box.querySelectorAll('[data-vact]').forEach(b => (b.onclick = () => voteAct(b.dataset.vact)));
    box.querySelectorAll('[data-vhide]').forEach(
      b =>
        (b.onclick = () => {
          VOTE.hid = voteKey(v);
          box._h = '';
          drawVote(el);
        })
    );
    votePlace(box, el);
  }
  /* 12-10 망령 「투표 오른쪽 위에 배치해」: 무대 오른쪽 위 — 무대 단추 줄(#rpbtns)이 있으면 그 아래 */
  function votePlace(box, el) {
    const rb = $('#rpbtns', el);
    const below = rb && rb.offsetHeight ? rb.offsetTop + rb.offsetHeight + 6 : 0;
    box.style.top = below ? below + 'px' : '';
  }
  /* 투표한 사람 · 투표할 사람 얼굴: 시트 그림이 있으면 그림, 없으면 이름 두 글자 */
  function voterFace(id) {
    const nm = seatName(id);
    const img = voterImg(id);
    return img ? `<img class="vface" src="${esc(img)}" alt="" title="${esc(nm)}">` : `<i class="vface" title="${esc(nm)}">${esc(nm.slice(0, 2))}</i>`;
  }
  function voterImg(id) {
    const t = ((A().ST.state.roster || {}).trainers || {})[id];
    return t ? A().portraitOf(t.name, t.image) : '';
  }
  /* 12-10 망령 「투표창을 한번 띄워서 본 거 확인했으면 잠깐 숨겨둘 수도」: 숨기면 내 화면에서만 작은 단추로. 새 투표 · 다시 열기 · 마감 결과가 나오면 다시 펼쳐진다 */
  function drawVoteMini(box, v) {
    const t = v.open ? tally(v) : v.res || { total: 0 };
    const mine = canVote(v) && (((A().ST.state.pub || {})[A().ST.seat] || {}).vote || {}).id === v.id;
    const tag = v.open ? `${t.total}/${voteSeats(v).length || '?'}${canVote(v) ? (mine ? ' · 투표함' : ' · 아직') : ''}` : '결과';
    const h = `<div class="vote vmini ${v.open ? '' : 'done'}"><div class="vhead" data-vshow title="${esc(v.q)} — 눌러서 다시 보기"><b>🗳 ${v.open ? '투표' : '결과'}</b><span class="vq">${tag}</span></div></div>`;
    if (box._h !== h) {
      box.innerHTML = h;
      box._h = h;
    }
    box.querySelectorAll('[data-vshow]').forEach(
      b =>
        (b.onclick = () => {
          VOTE.hid = '';
          box._h = '';
          drawVote(box.closest('.rpwrap') || document);
        })
    );
    votePlace(box, box.closest('.rpwrap') || document);
  }
  /* 숨김 표시는 투표 id + 열림/마감 — 마감되어 결과가 나오면 다시 펼쳐진다 */
  function voteKey(v) {
    return v.id + (v.open ? ':o' : ':c');
  }
  function voterNote(v) {
    const cs = voterCands();
    const pcs = cs.filter(c => c.cls === 'pc').map(c => c.id);
    const same = pcs.length && pcs.length === v.who.length && pcs.every(id => v.who.includes(id));
    return same ? 'PC만' : '정한 사람만';
  }
  /* 발밑 안내 한 줄: 투표할 수 있는 사람 · 바꾸기 안내 / 못 하는 사람에게는 왜 못 하는지 */
  function voteHint(v, myOpt) {
    const ST = A().ST;
    if (!v.open) return '';
    if (canVote(v))
      return `<small>${myOpt ? '마감 전까지 바꿀 수 있다 — 다른 걸 누르면 바꾸기 · 같은 걸 다시 누르면 취소' : '골라 줘 (마감 전까지 바꿀 수 있다)'}</small>`;
    if (gm()) return '';
    if (ST.role === 'seat') return '<small>이 투표는 정해진 사람만 고른다</small>';
    return '<small>자리에 앉으면 투표할 수 있다</small>';
  }
  async function voteAct(k) {
    const v = R().vote;
    if (!v) return;
    if (k === 'close') {
      const t = tally(v);
      const top = Math.max(0, ...Object.values(t.n));
      const win = top > 0 ? v.opts.filter(o => t.n[o.id] === top).map(o => o.id) : [];
      await A().set(['rp', 'vote'], Object.assign({}, v, { open: false, res: { n: t.n, win, total: t.total }, end: Date.now() }));
      const line = v.opts.map(o => `${o.t} ${t.n[o.id]}`).join(' · ');
      A().sysLog(
        `🗳 투표 결과 「${v.q}」 — ${line}${win.length ? ` → ${win.map(id => (v.opts.find(o => o.id === id) || {}).t).join(', ')}${win.length > 1 ? ' (동점)' : ''}` : ' (표 없음)'}`
      );
      return;
    }
    if (k === 'cancel') {
      if (!(await askOk('이 투표를 취소할까? 결과를 남기지 않고 내린다.', '취소한다', '그만'))) return;
      await A().set(['rp', 'vote'], null);
      A().sysLog(`🗳 투표 취소 「${v.q}」`);
      return;
    }
    if (k === 'again') {
      await A().set(['rp', 'vote'], Object.assign({}, v, { id: Date.now().toString(36), open: true, res: null, at: Date.now() }));
      A().sysLog(`🗳 다시 투표 「${v.q}」`);
      return;
    }
    if (k === 'dismiss') return A().set(['rp', 'vote'], null);
  }
  /* 새 투표가 열리면 한 번 알림 (내가 연 건 빼고) */
  function voteNotice() {
    const v = R().vote;
    const id = v && v.open ? v.id : '';
    if (id && id !== VOTE.seen) {
      const first = VOTE.seen === '';
      VOTE.seen = id;
      VOTE.hid = '';
      if (!first && !gm() && canVote(v)) {
        A().toast('🗳 GM 이 투표를 열었다 — RP 무대에서 골라 줘');
        try {
          if (window.OM_PREFS) window.OM_PREFS.notify('vote');
        } catch (e) {}
      }
    } else if (!id && VOTE.seen) VOTE.seen = v ? VOTE.seen : '-';
  }
  /* 12-10 망령 「투표 열기 UI 는 저게 최선이야? 투표할 사람은 이미지도 안 보여 주고」: 질문 · 보기 · 투표할 사람(얼굴 타일) · 방식(익명 · 결과는 마감 뒤) 네 칸 */
  function openVote() {
    const v = R().vote;
    if (v && v.open) {
      VOTE.hid = '';
      A().renderScene();
      return A().toast('이미 투표 중 — 무대의 투표 칸에서 마감하거나 취소해 줘');
    }
    const md = A().openModal(`<div class="mhead"><h2>🗳 투표 열기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="vf">
    <section class="vf-s"><h4>질문</h4><input type="text" id="vo_q" class="vf-q" placeholder="예: 담임 선생님은 누구로?" maxlength="80"></section>
    <section class="vf-s"><h4>보기 <small>2 ~ 6개 · Enter 로 다음 보기</small></h4><div class="vf-opts" id="vo_opts"></div><button type="button" class="vf-add" id="vo_add">+ 보기 더하기</button></section>
    <section class="vf-s" id="vo_who"></section>
    <section class="vf-s"><h4>방식</h4><div class="vf-tgs">
     <label class="vf-tg"><input type="checkbox" id="vo_anon"><span><b>익명</b><small>누가 뭘 골랐는지 숨기고 수만 보인다</small></span></label>
     <label class="vf-tg"><input type="checkbox" id="vo_blind"><span><b>결과는 마감 뒤</b><small>마감 전엔 플레이어에게 수가 「?」</small></span></label>
    </div></section>
   </div>
   <div class="vf-foot"><small>마감 전까지 바꿀 수 있다 · 마감하면 결과가 로그에 한 줄 남는다</small><span class="sp"></span><button class="btn pri" id="vo_ok">투표 열기</button></div>`);
    md.classList.add('vfm');
    const getOpts = voteOptsEditor(md);
    const pickWho = voterPick($('#vo_who', md));
    $('#vo_ok', md).onclick = () => voteSubmit(md, getOpts(), pickWho());
    setTimeout(() => {
      const q = $('#vo_q', md);
      if (q) q.focus();
    }, 30);
  }
  /* 보기 칸: 번호 · 글 · 빼기. 마지막 칸에서 Enter 면 새 칸. 돌려주는 함수 = 지금 보기 글 목록 */
  function voteOptsEditor(md) {
    const opts = ['', ''];
    const HINT = ['예: 쿠레나이 아야메', '예: 브라니티 게일', '예: 세바스찬 론도'];
    const add = () => {
      if (opts.length >= 6) return A().toast('보기는 6개까지');
      opts.push('');
      draw();
      const l = md.querySelector(`[data-oi="${opts.length - 1}"]`);
      if (l) l.focus();
    };
    const draw = () => {
      $('#vo_opts', md).innerHTML = opts
        .map(
          (o, i) =>
            `<div class="vf-o"><span class="vf-n">${i + 1}</span><input type="text" data-oi="${i}" value="${esc(o)}" maxlength="40" placeholder="${HINT[i] || ''}">${opts.length > 2 ? `<button type="button" class="vf-x" data-od="${i}" title="빼기">✕</button>` : ''}</div>`
        )
        .join('');
      md.querySelectorAll('[data-oi]').forEach(x => {
        x.oninput = () => (opts[+x.dataset.oi] = x.value);
        x.onkeydown = e => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          const next = md.querySelector(`[data-oi="${+x.dataset.oi + 1}"]`);
          if (next) next.focus();
          else add();
        };
      });
      md.querySelectorAll('[data-od]').forEach(
        x =>
          (x.onclick = () => {
            opts.splice(+x.dataset.od, 1);
            draw();
          })
      );
    };
    draw();
    $('#vo_add', md).onclick = add;
    return () => opts.map(x => x.trim()).filter(Boolean);
  }
  async function voteSubmit(md, os, who) {
    const q = $('#vo_q', md).value.trim();
    if (!q) return A().toast('질문을 적어 줘');
    if (os.length < 2) return A().toast('보기가 둘은 있어야 해');
    if (!who.length) return A().toast('투표할 사람을 한 명은 골라 줘');
    const vote = {
      id: Date.now().toString(36),
      q,
      opts: os.map((t, i) => ({ id: 'o' + i, t })),
      anon: $('#vo_anon', md).checked ? 1 : 0,
      blind: $('#vo_blind', md).checked ? 1 : 0,
      who,
      open: true,
      at: Date.now()
    };
    if (await A().set(['rp', 'vote'], vote)) {
      A().closeModal();
      VOTE.hid = '';
      A().sysLog(`🗳 투표 「${q}」 — ${os.join(' / ')}`);
      A().renderScene();
    }
  }
  /* 투표할 사람: 얼굴 타일을 눌러 넣고 빼기 + 한 번에 고르기(PC만 · 객원 · 앉은 자리 · 모두 · 비우기). 처음엔 PC, 없으면 앉은 자리. 돌려주는 함수 = 자리 목록
     12-10 망령 「PC만은 카렌 배소림 안달루시아 이 세 명 · 그 외 PC 항목은 객원」: PC만 = 분류 PC 만(객원 빼고) */
  function voterPick(box) {
    const cs = voterCands();
    const CLS = { pc: 'PC', guest: '객원', pvp: 'PVP', npc: 'NPC' };
    const SETS = {
      pc: cs.filter(c => c.cls === 'pc').map(c => c.id),
      guest: cs.filter(c => c.cls === 'guest').map(c => c.id),
      pvp: cs.filter(c => c.cls === 'pvp').map(c => c.id),
      sat: cs.filter(c => c.sat).map(c => c.id),
      all: cs.map(c => c.id),
      none: []
    };
    const pick = new Set(SETS.pc.length ? SETS.pc : SETS.sat);
    const same = ids => ids.length === pick.size && ids.every(id => pick.has(id));
    const chip = (k, t) => `<button type="button" class="vf-chip ${k !== 'none' && same(SETS[k]) ? 'on' : ''}" data-vset="${k}">${t}</button>`;
    const tile = c => {
      const img = voterImg(c.id);
      return `<button type="button" class="vf-p ${pick.has(c.id) ? 'on' : ''}" data-vw="${esc(c.id)}" title="${esc(c.name)}"><span class="vf-av">${img ? `<img src="${esc(img)}" alt="">` : esc(c.name.slice(0, 2))}</span><b>${esc(c.name)}</b><small>${CLS[c.cls] || '자리'}${c.sat ? ' · 앉음' : ''}</small></button>`;
    };
    const draw = () => {
      box.innerHTML = `<h4>투표할 사람 <small>${pick.size}명</small><span class="sp"></span>${chip('pc', `PC만 ${SETS.pc.length}`)}${chip('guest', `객원 ${SETS.guest.length}`)}${SETS.pvp.length ? chip('pvp', `PVP ${SETS.pvp.length}`) : ''}${chip('sat', '앉은 자리')}${chip('all', '모두')}${chip('none', '비우기')}</h4>
      <div class="vf-who">${cs.length ? cs.map(tile).join('') : '<div class="small dim">이 방에 불러온 트레이너 · 앉은 자리가 없다</div>'}</div>`;
      box.querySelectorAll('[data-vw]').forEach(
        x =>
          (x.onclick = () => {
            const id = x.dataset.vw;
            if (pick.has(id)) pick.delete(id);
            else pick.add(id);
            draw();
          })
      );
      box.querySelectorAll('[data-vset]').forEach(
        x =>
          (x.onclick = () => {
            pick.clear();
            SETS[x.dataset.vset].forEach(id => pick.add(id));
            draw();
          })
      );
    };
    draw();
    return () => [...pick];
  }
  /* 배틀 상단용 작은 BGM 위젯: 지금 곡 · 내 음량 · (GM) 다른 곡/BGM 창 · (플레이어) 소리 켜기 */
  let bgmOpen = false; /* 10-26 망령: 폰에서는 BGM 위젯을 작게 — ♪ 를 누르면 음량 · ⟳ · ■ 가 펼쳐진다 */
  const bgmNarrow = () => {
    try {
      return matchMedia('(max-width:760px)').matches;
    } catch (e) {
      return false;
    }
  };
  /* 12-12 망령 「나만듣기(미리듣기)는 되는데 전체 듣기로는 안 들린다」: 내 설정 「BGM 정지」(단축키 M)가 켜져 있으면 미리듣기만 소리가 났다 — 정지 중이면 위젯에 보이고, 소리 켜기 단추가 정지도 푼다 */
  function bgmSoundBtn(now) {
    if (!now.src) return '';
    if (bgmOff())
      return '<button class="btn xs pri" data-bw="sound" title="내 설정에서 BGM 이 정지돼 있다 (단축키 M) — 누르면 다시 듣는다">🔇 BGM 정지됨 · 다시 듣기</button>';
    if (!unlocked) return '<button class="btn xs pri" data-bw="sound" title="브라우저가 소리를 막아서 한 번 눌러야 들린다">소리 켜기</button>';
    return '';
  }
  function bgmSoundOn() {
    userMuted = false;
    unlocked = true;
    if (bgmOff() && window.OM_PREFS && window.OM_PREFS.setBgmMute) window.OM_PREFS.setBgmMute(false);
    syncBgm(true);
  }
  function bgmWidgetHtml() {
    const now = R().bgm || {};
    const G = bgmGroups();
    const ok = bgmOk();
    return `<div class="bgmw ${bgmOpen ? 'open' : ''}"><span class="eq ${now.src ? '' : 'off'} ${ok ? 'lk' : ''}" data-bw="${ok ? 'open' : 'fold'}" title="${ok ? 'BGM 고르기 (폰: 음량 펼치기)' : '폰: 음량 펼치기'}">♪</span><span class="bt ${ok ? 'lk' : ''}" ${ok ? 'data-bw="open"' : ''} title="${esc(now.title ? (now.group ? gshort(now.group) + ' - ' : '') + now.title : '재생 중인 곡 없음')}${ok ? ' — 누르면 BGM 고르기' : ''}">${esc(now.title || 'BGM 없음')}</span><input type="range" min="0" max="1" step="0.05" value="${vol}" data-bw="vol" title="내 음량">${bgmSoundBtn(now)}${ok ? `${now.group && G[now.group] ? `<button class="btn xs ghost" data-bw="rand" title="같은 그룹에서 다른 곡">⟳</button>` : ''}${now.q && now.group && G[now.group] ? `<button class="btn xs ghost" data-bw="next" title="이어 재생 — 다음 곡">⏭</button>` : ''}${now.src ? '<button class="btn xs ghost" data-bw="stop" title="모두에게 정지">■</button>' : ''}<button class="btn xs" data-bw="open" title="BGM 고르기 (모두에게)">BGM</button>` : ''}</div>`;
  }
  function psSync(on, html) {
    let sl = document.getElementById('prpslot');
    if (!on) {
      psClear();
      return;
    }
    const pt = document.querySelector('.side .phone .ptitle'),
      pl = pt && pt.querySelector('.plogs');
    if (!pl) return;
    if (!sl) {
      sl = document.createElement('span');
      sl.id = 'prpslot';
      sl.className = 'prpslot';
    }
    if (sl._h !== html) {
      sl.innerHTML = html;
      sl._h = html;
      sl._bound = null;
      bindBgmWidget(sl);
      const mb = sl.querySelector('[data-prpmore]');
      if (mb)
        mb.onclick = e => {
          e.stopPropagation();
          sl.querySelector('.prpmw').classList.toggle('open');
        };
    }
    {
      const gw = document.getElementById('prpgm');
      if (gw) {
        const gb = gw.querySelector('[data-rp="gm"]'),
          pr = sl.querySelector('.prpr');
        if (gb && pr && !sl.querySelector('[data-rp="gm"]')) pr.appendChild(gb);
        gw.remove();
      }
    } /* 재기 전에 GM 콘솔을 제자리로 */
    /* 방 이름 줄 빈 곳(이름과 아이콘 사이)에 들어가면 거기, 모자라면 그 아래 한 줄(.prprow)에 */
    if (sl.nextSibling !== pl) pt.insertBefore(sl, pl);
    const nm = pt.querySelector('.pname');
    const fits = pt.scrollWidth <= pt.clientWidth && (!nm || nm.scrollWidth <= nm.clientWidth);
    let row = document.getElementById('prprow');
    if (!fits) {
      if (!row) {
        row = document.createElement('div');
        row.id = 'prprow';
        row.className = 'prprow';
      }
      if (row.previousSibling !== pt) pt.after(row);
      row.appendChild(sl);
    } else if (row) row.remove();
    /* 11-09 23:07 망령 「GM 콘솔 버튼 위로 올려 BGM 이름이 좀 더 보이게」: 아래 줄로 내려갔을 때 GM 콘솔만 방 이름 줄(아이콘 왼쪽)로 — 거기도 모자라면 제자리 */
    if (!fits) {
      const gb = sl.querySelector('[data-rp="gm"]');
      if (gb) {
        const gw = document.createElement('span');
        gw.id = 'prpgm';
        gw.className = 'prpslot prpgm';
        gw.appendChild(gb);
        pt.insertBefore(gw, pl);
        if (pt.scrollWidth > pt.clientWidth || (nm && nm.scrollWidth > nm.clientWidth)) {
          const pr = sl.querySelector('.prpr');
          if (pr) pr.appendChild(gb);
          gw.remove();
        }
      }
    }
    if (!PSR.t) {
      PSR.t = setTimeout(() => {
        PSR.t = 0;
        const s2 = document.getElementById('prpslot');
        if (s2 && s2.parentNode && s2.parentNode.id !== 'prprow') psSync(true, s2._h);
      }, 400);
    }
  } /* 글꼴이 늦게 들어와 이름이 길어지면 다시 잰다 */
  const PSR = { t: 0 };
  document.addEventListener('click', e => {
    const w = document.querySelector('#prpslot .prpmw.open');
    if (w && !e.target.closest('.prpmw')) w.classList.remove('open');
    else if (w && e.target.closest('.prpmore')) w.classList.remove('open');
  });
  addEventListener('resize', () => {
    const s2 = document.getElementById('prpslot');
    if (s2) {
      const r = document.getElementById('prprow');
      if (r) {
        const pt = r.previousSibling;
        if (pt && pt.classList && pt.classList.contains('ptitle')) {
          pt.insertBefore(s2, pt.querySelector('.plogs'));
          r.remove();
        }
      }
      psSync(true, s2._h);
    }
  });
  /* RP 를 떠나면 채팅창 머리의 BGM · 콘솔 칸도 치운다 */
  /* 12-09 10:05 망령 「BGM은 저기 넣자」(채팅창 머리, 방 이름과 아이콘 사이): 아컴호러 탁자도 RP 처럼 BGM 위젯을 채팅창 머리 칸(psSync)에 둔다.
     넓은 화면에서 넣었으면 true — 좁은 화면은 false 를 돌려 탁자 위 줄(mkh_link bgmBar)을 그대로 쓰게 한다 */
  function bgmSlot() {
    const wide = innerWidth > 760 && !!document.querySelector('.side .phone .ptitle .plogs');
    psSync(wide, `<span class="prpr"><span class="rpbgmw">${bgmWidgetHtml()}</span></span>`);
    return wide;
  }
  function psClear() {
    for (const id of ['prpslot', 'prprow', 'prpgm']) {
      const e = document.getElementById(id);
      if (e) e.remove();
    }
  }
  function bindBgmWidget(root) {
    root.querySelectorAll('[data-bw]').forEach(el => {
      const k = el.dataset.bw;
      if (k === 'vol') {
        el.oninput = () => setVolume('bgm', +el.value);
        return;
      }
      el.onclick = async () => {
        if (k === 'sound') {
          bgmSoundOn();
          return A().renderScene();
        }
        if ((k === 'open' || k === 'fold') && el.classList.contains('eq') && bgmNarrow()) {
          bgmOpen = !bgmOpen;
          root.querySelectorAll('.bgmw').forEach(w => w.classList.toggle('open', bgmOpen));
          return;
        }
        if (k === 'fold') return;
        if (k === 'open') return quickBgm();
        if (k === 'stop') {
          await A().set(['rp', 'bgm'], null);
          return;
        }
        if (k === 'next') {
          const now = R().bgm || {};
          if (!now.q) return;
          const pick = bgmNextPick(now);
          if (pick) {
            pvStop();
            await playAll(now.group, pick, null, now.q);
          }
          return;
        }
        if (k === 'rand') {
          const now = R().bgm || {};
          const G = bgmGroups();
          const ss = Object.keys(G[now.group] || {});
          if (!ss.length) return;
          let pick = ss[Math.floor(Math.random() * ss.length)];
          if (ss.length > 1 && pick === now.title) pick = ss[(ss.indexOf(pick) + 1) % ss.length];
          pvStop();
          await playAll(now.group, pick);
        }
      };
    });
  }
