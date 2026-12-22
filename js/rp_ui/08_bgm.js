  /* ── 조각 08_bgm.js — BGM 패널 ── */
  /* ----- BGM 패널 (맵툴 Lib:bgm 정리판과 같은 꼴): 홈 = 띠(장면/배틀/분위기)별 그룹 타일 → 그룹 = 곡 줄 · 검색 · ▶ 미리듣기 · 모두에게 재생 · ⟳ 다른 곡 ----- */
  const BG = {
    g: '',
    q: '',
    ed: null,
    pull: null
  }; /* ed = 곡 추가 · 수정 입력 칸 {g, sn0(고치는 곡 · 새 곡이면 ''), t, u} — 11-25 망령 「제목 넣고 링크 긁으러 유튜브 열면 창이 꺼진다」: prompt 두 번 대신 창 안의 칸. 다른 탭에 다녀와도 남는다 */
  const gshort = g => String(g).replace(/^[0-9.]+\s*/, '');
  function bgmMeta(g) {
    const M = (DB().bgm || {}).meta || {};
    return M[g] || { b: '', d: '' };
  }
  /* 11-28 망령 「브금 방마다 꼭 나누기보단 원하면 다른 방에 추가된 곡들 불러와서 통합」: 다른 방의 rp.bgmX.add(그 방에서 더한 곡 · 그룹)를 이 방에 합친다.
    BG.pull = { rows: [{id, name, n(가져올 곡 수), err}] | null(읽는 중) }. 이 기기의 최근 방 목록(om_rooms)에서 고르거나 방 코드 · 링크를 적는다 */
  function bgmPullPlan(other) {
    const G = bgmGroups();
    const del = (R().bgmX || {}).del || {};
    const plan = { add: {}, meta: {}, n: 0, same: 0, cut: 0 };
    const add = (other && other.add) || {};
    for (const g in add) {
      if (del[g]) {
        plan.cut += Object.keys(add[g]).length;
        continue;
      }
      for (const sn in add[g]) {
        if ((G[g] || {})[sn]) plan.same++;
        else if (del[g + '\u0001' + sn]) plan.cut++;
        else {
          (plan.add[g] = plan.add[g] || {})[sn] = add[g][sn];
          const mk = window.OM_BGMLIST.songKey(bgmFull(add[g][sn]));
          if ((other.meta || {})[mk]) plan.meta[mk] = other.meta[mk];
          plan.n++;
        }
      }
      if (!G[g] && !plan.add[g]) plan.add[g] = {};
    }
    return plan;
  }
  const bgmPullId = v => {
    const m = String(v || '').match(/(?:#r=|^)([0-9a-f]{10})\b/);
    return m ? m[1] : '';
  };
  async function bgmPullRead(id) {
    const pick = await window.OM_STORE.roomBgm(id);
    if (!pick) throw new Error('그런 방이 없다');
    return bgmPullPlan(pick.bgmX || {});
  }
  /* 12-01 18:56 망령 「다른 방 곡 가져오기에 몽환 세계는 안 뜨는데」: 이 기기의 최근 방만(그것도 앞 12개만) 보던 것 — 계정의 내 방(acct.me 의 rooms)을 합쳐서 본다.
     최근 방이 앞, 그 뒤에 내 방(같은 방은 한 번만) · BGM_PULL_MAX 까지 */
  const BGM_PULL_MAX = 40;
  async function bgmPullRooms() {
    let recent = [];
    let mine = [];
    try {
      recent = JSON.parse(localStorage.getItem('om_rooms') || '[]');
    } catch (e) {}
    try {
      const acct = A().ACCT.get();
      mine = (acct && acct.token && ((await window.OM_STORE.acct.me(acct.token)) || {}).rooms) || [];
    } catch (e) {}
    const seen = new Set([A().ST.room]);
    return recent
      .concat(mine)
      .filter(x => x && x.id && !seen.has(x.id) && seen.add(x.id))
      .slice(0, BGM_PULL_MAX)
      .map(x => ({ id: x.id, name: x.name || '' }));
  }
  async function bgmPullLoad(re) {
    const rows = await bgmPullRooms();
    await Promise.all(
      rows.map(async x => {
        try {
          x.n = (await bgmPullRead(x.id)).n;
        } catch (e) {
          x.err = 1;
        }
      })
    );
    if (!BG.pull) return;
    BG.pull.rows = rows.filter(x => !x.err).sort((a, b) => b.n - a.n);
    re();
  }
  async function bgmPullRun(id, name, re) {
    let plan;
    try {
      plan = await bgmPullRead(id);
    } catch (e) {
      return A().toast('그 방을 읽지 못했다 — ' + ((e && e.message) || e));
    }
    const skip = [plan.same ? `이미 있는 ${plan.same}곡` : '', plan.cut ? `이 방에서 지운 ${plan.cut}곡` : ''].filter(Boolean).join(' · ');
    if (!plan.n && !Object.keys(plan.add).length) return A().toast(`가져올 새 곡이 없다${skip ? ' (' + skip + '은 건너뜀)' : ''}`);
    const X = bgmX();
    for (const g in plan.add) X.add[g] = Object.assign({}, X.add[g] || {}, plan.add[g]);
    X.meta = Object.assign({}, plan.meta, X.meta);
    await saveBgmX(X);
    BG.pull = null;
    A().toast(`「${name || id}」에서 ${plan.n}곡을 가져왔다${skip ? ' (' + skip + '은 건너뜀)' : ''}`);
    re();
  }
  function bgmPullHtml() {
    const rows = BG.pull.rows;
    const list = !rows
      ? '<span class="small dim">방을 읽는 중…</span>'
      : rows
          .map(
            x =>
              `<button class="btn sm ${x.n ? '' : 'ghost'}" data-bq="pullgo" data-g="${esc(x.id)}" data-s="${esc(x.name || x.id)}" ${x.n ? '' : 'disabled'}>${esc(x.name || x.id)} <b>${x.n}</b>곡</button>`
          )
          .join('') || '<span class="small dim">최근 방 · 내 방이 없다 — 아래에 방 코드를 적는다</span>';
    return `<div class="bgmed" id="bgmpull"><b class="small">다른 방 곡 가져오기</b><span class="sp"></span><button class="btn sm ghost" data-bq="pullx">닫기</button><div class="row bgmedn" style="gap:6px;flex-wrap:wrap">${list}</div><input type="text" id="bgpullc" placeholder="또는 방 코드 · 방 링크" autocomplete="off"><button class="btn sm" data-bq="pullcode">이 방에서 가져오기</button><span class="small dim bgmedn">숫자는 이 방에 없는 곡 수 · 그 방에서 더한 곡과 그룹만 가져온다 · 이미 있는 곡과 이 방에서 지운 곡은 건너뛴다</span></div>`;
  }
  function bgmPanelHtml() {
    const r = R();
    const G = bgmGroups();
    const gs = Object.keys(G).sort();
    if (BG.g && !gs.includes(BG.g)) BG.g = '';
    const now = r.bgm || {};
    const q = BG.q.trim().toLowerCase();
    const bands = ((DB().bgm || {}).bands || ['장면', '배틀', '분위기']).concat(['']);
    const row = (g, sn, withGroup) => {
      const on = now.title === sn && now.group === g;
      const url = bgmFull((G[g] || {})[sn]);
      const bad = BGMBAD[url];
      const ck = BGCK.res[url];
      return `<div class="song ${on ? 'cur' : ''} ${bad ? 'bad' : ''}"><button class="pv ${PV.g === g && PV.s === sn ? 'on' : ''}" data-bq="pv" data-g="${esc(g)}" data-s="${esc(sn)}" title="나만 미리듣기">▶</button><span class="sn" data-bq="play" data-g="${esc(g)}" data-s="${esc(sn)}">${bad ? `<i class="bgmbad" title="재생 실패: ${esc(bad.m)}">⚠</i>` : ck === 'ok' ? '<i class="bgmok" title="링크 확인됨">✓</i>' : ck === '?' ? '<i class="bgmbad dim" title="응답이 없다 (시간 초과)">?</i>' : ''}<b>${esc(sn)}</b>${cueTag(url)}${withGroup ? `<small class="dim"> ${esc(gshort(g))}</small>` : ''}${on ? '<em class="nowtag">재생 중</em>' : ''}</span><span class="sp"></span><button class="btn xs pri" data-bq="play" data-g="${esc(g)}" data-s="${esc(sn)}">모두에게 재생</button>${withGroup ? '' : `<button class="btn xs ghost" data-bq="sedit" data-g="${esc(g)}" data-s="${esc(sn)}" title="곡 수정">✎</button><button class="btn xs ghost danger" data-bq="sdel" data-g="${esc(g)}" data-s="${esc(sn)}" title="곡 삭제">✕</button>`}</div>`;
    };
    let head = '',
      list = '';
    const bar = `<div class="np"><div class="eq ${now.src ? '' : 'off'}">♪</div><div style="flex:1;min-width:0"><small class="dim">지금 재생 (모두에게)</small><br><b>${esc(now.title ? (now.group ? gshort(now.group) + ' - ' : '') + now.title : '재생 중인 곡 없음')}</b>${PV.title ? `<br><small style="color:var(--yel2)">미리듣기: ${esc(PV.title)}</small>` : ''}</div><label class="small">내 음량 <input type="range" min="0" max="1" step="0.05" value="${vol}" id="gvol"></label>${now.group && G[now.group] ? `<button class="btn sm" data-bq="rand" data-g="${esc(now.group)}" title="같은 그룹에서 다른 곡">⟳ 다른 곡</button>` : ''}${now.q && now.group && G[now.group] ? `<button class="btn sm" data-bq="next" title="이어 재생 — 다음 곡으로">⏭ 다음</button>` : ''}${PV.audio ? '<button class="btn sm ghost" data-bq="pvstop">미리듣기 정지</button>' : ''}<button class="btn sm ghost danger" data-bq="stop">■ 정지</button></div>
  ${
    gm()
      ? `<div class="row bgmmode"><span class="small dim">재생 방식</span><select id="gbmode" title="곡이 끝났을 때">${[
          ['', '한 곡 반복'],
          ['seq', '그룹 이어 재생 (순서)'],
          ['shuf', '그룹 이어 재생 (섞기)']
        ]
          .map(([v, l]) => `<option value="${v}" ${bgmMode() === v ? 'selected' : ''}>${l}</option>`)
          .join(
            ''
          )}</select><span class="small dim">${now.q ? `이어 재생 중 (${now.q === 'shuf' ? '섞기' : '순서'}) — 곡이 끝나면 GM 화면이 다음 곡을 모두에게 건다` : '곡 하나를 반복한다'}</span><label class="small" title="큰 곡을 줄여 곡마다 크기가 비슷하게 들리게 한다. 처음 트는 곡은 GM 화면이 몇 초 동안 재서 기억한다"><input type="checkbox" id="gbeven" ${window.OM_BGMLIST.evenOn(r) ? 'checked' : ''}> 곡 음량 맞추기</label>${Object.keys(BGMBAD).length ? `<span class="sp"></span><span class="small" style="color:var(--yel2)">⚠ 실패한 곡 ${Object.keys(BGMBAD).length}</span><button class="btn xs ghost" data-bq="badclr" title="⚠ 표시를 모두 지운다">표시 지우기</button>` : ''}</div>`
      : ''
  }`;
    if (!BG.g) {
      const tot = gs.reduce((a, g) => a + Object.keys(G[g]).length, 0);
      head = `<div class="sec"><b>그룹 ${gs.length}개 · ${tot}곡</b><span class="note">▶ 랜덤은 그 그룹에서 아무 곡이나 모두에게</span><span class="sp"></span>${Object.keys((r.bgmX || {}).del || {}).length ? '<button class="btn xs ghost" data-bq="undel">지운 것 되살리기</button>' : ''}<button class="btn xs" data-bq="gadd">＋ 그룹 추가</button>${gm() ? '<button class="btn xs" data-bq="pull" title="다른 방에서 더해 둔 곡을 이 방 목록에 합친다 (이미 있는 곡 · 이 방에서 지운 곡은 건너뛴다)">⇣ 다른 방 곡 가져오기</button>' : ''}</div>${gm() && BG.pull ? bgmPullHtml() : ''}<div class="row" style="margin-bottom:6px"><input type="text" id="bgq" placeholder="전체 곡 검색 (곡 이름 일부나 그룹 이름)" value="${esc(BG.q)}" style="flex:1"></div>`;
      if (q) {
        let n = 0;
        for (const g of gs) {
          const gm = gshort(g).toLowerCase().includes(q);
          for (const sn of Object.keys(G[g]).sort()) {
            if (n >= 150) break;
            if (gm || sn.toLowerCase().includes(q)) {
              list += row(g, sn, true);
              n++;
            }
          }
        }
        list = `<div class="songlist" style="max-height:56vh">${list || '<div class="empty small">찾는 곡이 없다</div>'}${n >= 150 ? '<div class="small dim">150곡까지만 — 검색어를 더 적어 줘</div>' : ''}</div>`;
      } else {
        for (const b of bands) {
          const tiles = gs
            .filter(g => bgmMeta(g).b === b)
            .map(g => {
              const m = bgmMeta(g);
              const on = now.group === g;
              return `<div class="btile ${on ? 'on' : ''}"><a class="tn" data-bq="open" data-g="${esc(g)}">${esc(gshort(g))}</a><div class="td">${esc(m.d || '')}</div><div class="ta"><button class="btn xs pri" data-bq="rand" data-g="${esc(g)}">▶ 랜덤 재생</button><a class="tc" data-bq="open" data-g="${esc(g)}">${Object.keys(G[g]).length}곡 ▸</a><span class="sp"></span><button class="btn xs ghost" data-bq="gren" data-g="${esc(g)}" title="그룹 이름 변경">✎</button><button class="btn xs ghost danger" data-bq="gdel" data-g="${esc(g)}" title="그룹 삭제">✕</button></div></div>`;
            })
            .join('');
          if (tiles)
            list += `<div class="band b_${{ 장면: 'scene', 배틀: 'battle', 분위기: 'mood' }[b] || 'etc'}"><h4>${esc(b || '그 밖의 그룹')}</h4><div class="bgrid">${tiles}</div></div>`;
        }
        if (!gs.length) list = '<div class="empty">아직 그룹이 없다 — ＋ 그룹 추가</div>';
      }
    } else {
      const g = BG.g;
      const S = Object.keys(G[g] || {}).sort();
      const m = bgmMeta(g);
      head = `<div class="sec gh"><a class="back" data-bq="home">◂ 그룹 목록</a><div style="flex:1;min-width:0"><b>${esc(gshort(g))} <span class="small dim">${S.length}곡</span></b><div class="small dim">${esc(m.d || '')}</div></div><button class="btn sm pri" data-bq="rand" data-g="${esc(g)}">▶ 랜덤 재생</button>${gm() ? `<button class="btn sm" data-bq="sadd" data-g="${esc(g)}">＋ 곡 추가</button><button class="btn sm ghost" data-bq="check" data-g="${esc(g)}" title="그룹의 곡을 차례로 불러 보며 죽은 링크를 찾는다 (재생은 안 한다)">${BGCK.g === g && BGCK.busy ? '■ 점검 중단' : '🔗 링크 점검'}</button>` : ''}</div>${BGCK.g === g && (BGCK.busy || BGCK.msg) ? `<div class="small bgck">${esc(BGCK.msg)}</div>` : ''}<div class="row" style="margin-bottom:6px"><input type="text" id="bgq" placeholder="이 그룹에서 곡 검색" value="${esc(BG.q)}" style="flex:1"></div>${gm() && BG.ed && BG.ed.g === g ? `<div class="bgmed" id="bgmed"><b class="small">${BG.ed.sn0 ? '곡 수정' : '곡 추가'}</b><input type="text" id="bgedt" placeholder="곡 제목" value="${esc(BG.ed.t || '')}" autocomplete="off"><input type="text" id="bgedu" placeholder="주소 (Dropbox 공유 링크도 됨)" value="${esc(BG.ed.u || '')}" autocomplete="off"><button class="btn sm pri" data-bq="edok">${BG.ed.sn0 ? '저장' : '추가'}</button>${BG.ed.sn0 ? '' : '<button class="btn sm" data-bq="edmore" title="넣고 칸을 비워 다음 곡을 이어서 적는다">추가하고 계속</button>'}<button class="btn sm ghost" data-bq="edx">취소</button><span class="small dim bgmedn">적어 둔 것은 다른 탭에 다녀와도 그대로 남는다 · Enter 저장 · Esc 취소</span><span class="bgmedn bgmin" id="bgedin"></span>${BG.ed.sn0 ? '<div class="bgmedn" id="bgedcue"></div>' : ''}<span class="small bgmedn bgmeds" id="bgeds">${esc(BG.ed.st || '유튜브 주소를 넣거나 음악 파일을 이 칸에 끌어 놓으면 PC 의 「드롭박스 업로더」가 받아 올린다 (업로더가 켜져 있을 때)')}</span></div>` : ''}`;
      const rows = S.filter(sn => !q || sn.toLowerCase().includes(q))
        .map(sn => row(g, sn, false))
        .join('');
      list = `<div class="songlist" style="max-height:56vh">${rows || '<div class="empty small">' + (S.length ? '찾는 곡이 없다' : '이 그룹엔 아직 곡이 없다') + '</div>'}</div>`;
    }
    if (!gm())
      return `<div class="bgmro">${bar + head}<div id="bglist">${list}</div></div><div class="small dim" style="margin-top:6px">${window.OM_CTIMER && OM_CTIMER.plOwn && OM_CTIMER.plOwn() ? '지금 열린 씬의 BGM — 모두에게 들린다. 씬 종료를 누르면 꺼진다.' : '방 설정 「플레이어도 배틀 진행」이라 플레이어도 BGM 을 고를 수 있다 (모두에게).'} 목록 고치기는 GM 만.</div>`;
    return (
      bar +
      head +
      '<div id="bglist">' +
      list +
      '</div>' +
      `<div class="small dim" style="margin-top:6px">플레이어 화면에서는 「소리 켜기」를 한 번 눌러야 들린다. 음량은 각자. 기본 목록은 파일에 있고 여기서 더하거나 지운 것만 방에 저장된다.</div>`
    );
  }
  function bindBgmPanel(md, re) {
    const G = bgmGroups();
    const vr = $('#gvol', md);
    if (vr)
      vr.oninput = () => {
        vol = +vr.value;
        try {
          localStorage.setItem('om_vol', vol);
        } catch (e) {}
        if (audio) audio.volume = volOf(audio);
        if (PV.audio) PV.audio.volume = volOf(PV.audio);
      };
    const ev = $('#gbeven', md);
    if (ev)
      ev.onchange = async () => {
        await A().set(['rp', 'bgmEven'], ev.checked ? null : 0);
        syncBgm();
        re();
      };
    const mo = $('#gbmode', md);
    if (mo)
      mo.onchange = async () => {
        const m = mo.value || null;
        await A().set(['rp', 'bgmMode'], m);
        const now = R().bgm;
        if (now && now.src) {
          await A().set(['rp', 'bgm'], Object.assign({}, now, m ? { q: m } : { q: undefined }));
        }
        A().toast(m ? '이어 재생 — 지금 곡이 끝나면 다음 곡으로' : '한 곡 반복');
        re();
      };
    /* 11-22 망령 「검색 기능 이상」(「ㅈㅜㄱ」): 글자 하나마다 창 전체를 다시 그려 입력칸이 바뀌는 바람에 한글 조합이 끊겼다 — 입력칸은 두고 아래 목록(#bglist)만 바꾼다 */
    const qi = $('#bgq', md);
    if (qi)
      qi.oninput = () => {
        BG.q = qi.value;
        const box = qi.closest('#bgmpanel') || md;
        const ol = box.querySelector('#bglist');
        const tmp = document.createElement('div');
        tmp.innerHTML = bgmPanelHtml();
        const nl = tmp.querySelector('#bglist');
        if (ol && nl) {
          ol.replaceWith(nl);
          bindBgmPanel(md, re);
        } else {
          const pos = qi.selectionStart;
          re();
          const n = $('#bgq');
          if (n) {
            n.focus();
            n.setSelectionRange(pos, pos);
          }
        }
      };
    /* 11-28 망령 「드롭박스 업로더 … 곧바로 연계」: 곡 추가 칸에서 유튜브 주소 · 음악 파일을 PC 의 드롭박스 업로더(OM_DBXHELP)로 받아 주소 칸을 채운다.
      제목이 이미 적혀 있었으면 바로 넣고, 비어 있었으면 파일 이름을 제목 칸에 넣어 두고 기다린다 */
    const edState = msg => {
      if (BG.ed) BG.ed.st = msg;
      const n = $('#bgeds');
      if (n) n.textContent = msg;
    };
    const edFetch = async (job, more) => {
      const E = BG.ed;
      if (!E || E.busy) return;
      E.busy = true;
      edState('드롭박스 업로더를 부르는 중…');
      try {
        const r = await job(window.OM_DBXHELP);
        if (BG.ed !== E) return;
        E.u = r.url;
        const had = !!String(E.t || '').trim();
        if (!had) E.t = window.OM_DBXHELP.titleOf(r.name);
        E.st = `「${r.name}」 드롭박스에 올렸다${had ? '' : ' — 제목을 확인하고 「추가」'}`;
        E.busy = false;
        if (had) return edSave(more);
        re();
        const f = $('#bgedt');
        if (f) f.select();
      } catch (e) {
        E.busy = false;
        edState('✕ ' + ((e && e.message) || e));
      }
    };
    edInbox($('#bgedin', md), re);
    edCue($('#bgedcue', md));
    const edZone = $('#bgmed', md);
    if (edZone) {
      edZone.ondragover = e => e.preventDefault();
      edZone.ondrop = e => {
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (!f) return;
        e.preventDefault();
        e.stopPropagation();
        edFetch(h => h.fromFile(f, edState), false);
      };
    }
    const edSave = async more => {
      const E = BG.ed;
      if (!E) return;
      const t = String(E.t || '').trim(),
        u = String(E.u || '').trim();
      if (window.OM_DBXHELP.isYoutube(u)) return edFetch(h => h.fromUrl(u, edState), more);
      if (!t) {
        A().toast('곡 제목을 적어 줘');
        const f = $('#bgedt');
        if (f) f.focus();
        return;
      }
      if (!u) {
        A().toast('주소를 적어 줘');
        const f = $('#bgedu');
        if (f) f.focus();
        return;
      }
      const g = E.g,
        X = bgmX(),
        same = E.sn0 === t && direct(u) === bgmUrl(g, t); /* 앞뒤만 고쳤을 때는 곡 칸을 건드리지 않는다 */
      if (E.sn0 && !same) {
        if (X.add[g] && X.add[g][E.sn0]) delete X.add[g][E.sn0];
        else X.del[g + '\u0001' + E.sn0] = 1;
      }
      if (!same) {
        X.add[g] = X.add[g] || {};
        X.add[g][t] = direct(u);
        delete X.del[g + '\u0001' + t];
      }
      cueKeep(X, direct(u), E);
      BG.ed = more ? { g, sn0: '', t: '', u: '' } : null;
      await saveBgmX(X);
      syncBgm();
      A().toast(`「${t}」 ${E.sn0 ? '고쳤다' : '넣었다'}`);
      re();
      if (more) {
        const f = $('#bgedt');
        if (f) f.focus();
      }
    };
    [
      ['#bgedt', 't'],
      ['#bgedu', 'u']
    ].forEach(([q, key]) => {
      const f = $(q, md);
      if (!f) return;
      f.oninput = () => {
        if (BG.ed) BG.ed[key] = f.value;
      };
      f.onkeydown = e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          if (key === 't' && !String((BG.ed || {}).u || '').trim()) {
            const n = $('#bgedu', md);
            if (n) n.focus();
            return;
          }
          edSave(false);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          BG.ed = null;
          re();
        }
      };
    });
    md.querySelectorAll('[data-bq]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.bq;
          const g = b.dataset.g,
            sn = b.dataset.s;
          if (k === 'home') {
            BG.g = '';
            BG.q = '';
            BG.ed = null;
            return re();
          }
          if (k === 'open') {
            BG.g = g;
            BG.q = '';
            return re();
          }
          if (k === 'play') {
            pvStop();
            await playAll(g, sn);
            return re();
          }
          if (k === 'rand') {
            const ss = Object.keys(G[g] || {});
            if (!ss.length) return;
            const now = R().bgm || {};
            let pick = ss[Math.floor(Math.random() * ss.length)];
            if (ss.length > 1 && pick === now.title) pick = ss[(ss.indexOf(pick) + 1) % ss.length];
            pvStop();
            await playAll(g, pick);
            return re();
          }
          if (k === 'pv') {
            if (PV.g === g && PV.s === sn) {
              pvStop();
              syncBgm(true);
              return re();
            }
            pvStop();
            const u = bgmUrl(g, sn);
            if (!u) return;
            PV.audio = new Audio(u);
            setGain(PV.audio, u);
            window.OM_BGMLIST.cue(PV.audio, window.OM_BGMLIST.metaOf(R().bgmX, u));
            PV.audio.volume = volOf(PV.audio);
            PV.audio.play().catch(() => A().toast('재생하지 못했다'));
            PV.g = g;
            PV.s = sn;
            PV.title = sn;
            if (audio) audio.pause();
            return re();
          }
          if (k === 'pvstop') {
            pvStop();
            syncBgm(true);
            return re();
          }
          if (k === 'stop') {
            pvStop();
            await A().set(['rp', 'bgm'], null);
            return re();
          }
          if (k === 'next') {
            const now = R().bgm || {};
            if (!now.q) return;
            BGQ.busy = false;
            const pick = bgmNextPick(now);
            if (pick) {
              pvStop();
              await playAll(now.group, pick, null, now.q);
            }
            return re();
          }
          if (k === 'badclr') {
            for (const u of Object.keys(BGMBAD)) bgmBadSet(u, null);
            return re();
          }
          if (k === 'check') {
            if (BGCK.busy && BGCK.g === g) {
              BGCK.stop = true;
              return;
            }
            bgmCheck(g, re);
            return re();
          }
          if (k === 'sadd') {
            BG.ed = { g, sn0: '', t: '', u: '' };
            re();
            const f = $('#bgedt');
            if (f) f.focus();
            return;
          }
          if (k === 'sedit') {
            BG.ed = { g, sn0: sn, t: sn, u: bgmUrl(g, sn) };
            re();
            const f = $('#bgedt');
            if (f) {
              f.focus();
              f.select();
            }
            return;
          }
          if (k === 'edx') {
            BG.ed = null;
            return re();
          }
          if (k === 'edok' || k === 'edmore') return edSave(k === 'edmore');
          if (k === 'sdel') {
            if (!confirm(`「${sn}」 곡을 지울까?`)) return;
            const X = bgmX();
            if (X.add[g] && X.add[g][sn]) delete X.add[g][sn];
            else X.del[g + '\u0001' + sn] = 1;
            await saveBgmX(X);
            return re();
          }
          if (k === 'pull') {
            BG.pull = BG.pull ? null : { rows: null };
            re();
            if (BG.pull) bgmPullLoad(re);
            return;
          }
          if (k === 'pullx') {
            BG.pull = null;
            return re();
          }
          if (k === 'pullgo') return bgmPullRun(g, sn, re);
          if (k === 'pullcode') {
            const id = bgmPullId(($('#bgpullc', md) || {}).value);
            if (!id) return A().toast('방 코드(10글자)나 방 링크를 적어 줘');
            if (id === A().ST.room) return A().toast('지금 이 방이다');
            return bgmPullRun(id, '', re);
          }
          if (k === 'gadd') {
            const n = prompt('새 그룹 이름 (예: 20. 무진 · 항구)');
            if (!n || !n.trim()) return;
            const X = bgmX();
            X.add[n.trim()] = X.add[n.trim()] || {};
            delete X.del[n.trim()];
            await saveBgmX(X);
            return re();
          }
          if (k === 'gren') {
            const n = prompt('그룹 이름', g);
            if (!n || !n.trim() || n.trim() === g) return;
            const X = bgmX();
            X.add[n.trim()] = Object.assign({}, X.add[n.trim()] || {}, G[g]);
            X.del[g] = 1;
            await saveBgmX(X);
            return re();
          }
          if (k === 'gdel') {
            if (!confirm(`「${gshort(g)}」 그룹(${Object.keys(G[g] || {}).length}곡)을 목록에서 지울까?`)) return;
            const X = bgmX();
            X.del[g] = 1;
            delete X.add[g];
            if (BG.g === g) BG.g = '';
            await saveBgmX(X);
            return re();
          }
          if (k === 'undel') {
            const X = bgmX();
            X.del = {};
            await saveBgmX(X);
            return re();
          }
        })
    );
  }
  /* 11-03: 링크 점검 — 그룹의 곡을 하나씩 audio 요소로 메타데이터만 받아 본다 (HEAD 는 CORS 에 막히니 audio 의 error 이벤트로). 10초 넘으면 ? */
  const BGCK = { g: '', busy: false, stop: false, msg: '', res: {} };
  function bgmProbe(u) {
    return new Promise(res => {
      const a = new Audio();
      a.preload = 'metadata';
      a.muted = true;
      let done = false;
      const fin = v => {
        if (done) return;
        done = true;
        clearTimeout(tm);
        try {
          a.src = '';
          a.load();
        } catch (e) {}
        res(v);
      };
      const tm = setTimeout(() => fin({ r: '?' }), 10000);
      a.onloadedmetadata = () => fin({ r: 'ok' });
      a.oncanplay = () => fin({ r: 'ok' });
      a.onerror = () => fin({ r: 'bad', m: bgmErrMsg(a) });
      a.src = u;
      try {
        a.load();
      } catch (e) {
        fin({ r: 'bad', m: '불러오지 못함' });
      }
    });
  }
  async function bgmCheck(g, re) {
    if (BGCK.busy) return;
    const G = bgmGroups();
    const S = Object.keys(G[g] || {}).sort();
    if (!S.length) return;
    BGCK.g = g;
    BGCK.busy = true;
    BGCK.stop = false;
    let bad = 0,
      unk = 0;
    for (let i = 0; i < S.length; i++) {
      if (BGCK.stop) break;
      const sn = S[i];
      const u = bgmUrl(g, sn);
      BGCK.msg = `점검 중 ${i + 1}/${S.length} — ${sn}`;
      if (re) re();
      const r = u ? await bgmProbe(u) : { r: 'bad', m: '주소가 없다' };
      BGCK.res[u] = r.r;
      if (r.r === 'bad') {
        bad++;
        bgmBadSet(u, r.m);
      } else if (r.r === '?') unk++;
      else bgmBadSet(u, null);
    }
    BGCK.busy = false;
    BGCK.msg = BGCK.stop ? '점검을 멈췄다' : `점검 끝 — ${S.length}곡 중 실패 ${bad}${unk ? ' · 응답 없음 ' + unk : ''}`;
    if (re) re();
    if (bad) A().toast(`⚠ 「${gshort(g)}」 에 재생 못 하는 곡 ${bad}개`);
  }
  /* 브금 미리듣기(나만) · 모두에게 재생 · 방 차이 저장 */
  const PV = { audio: null, g: '', s: '', title: '' };
  function pvStop() {
    if (PV.audio) {
      PV.audio.pause();
      PV.audio = null;
    }
    PV.g = '';
    PV.s = '';
    PV.title = '';
  }
  /* 12-14 망령 「supa 사용량도 체크나 개선하고」: 방에서 더한 브금 목록(rp.bgmX)을 곡 하나 고칠 때마다 통째로(평균 6KB) 쓰고 모두에게 보내던 것 → 바뀐 곡 칸만. 칸이 아직 없으면 그 칸을 통째로(diffOps 가 그렇게 한다) */
  function saveBgmX(next) {
    return A().setDiff(['rp', 'bgmX'], R().bgmX, next, 3);
  }
  function bgmX() {
    const X = JSON.parse(JSON.stringify(R().bgmX || {}));
    X.add = X.add || {};
    X.del = X.del || {};
    return X;
  }
  const direct = u => window.OM_BGMLIST.direct(u);
  /* 12-22 망령 「3묶음도 해둬」: 곡 고치기 칸의 「앞뒤 자르기 · 반복 구간」 (js/bgmcue.js). 고른 것은 BG.ed.cue 에 두었다가 저장할 때 rp.bgmX.meta 로 */
  async function edCue(box) {
    if (!box || !BG.ed) return;
    const E = BG.ed;
    const now = window.OM_BGMLIST.metaOf(R().bgmX, E.u);
    await Promise.all(['loud', 'bgmcue'].map(A().ensure));
    if (!box.isConnected || BG.ed !== E || !/^https?:/.test(E.u)) return;
    pvStop();
    window.OM_BGMCUE.mount(box, {
      url: direct(E.u),
      meta: E.cue || now,
      vol,
      change: m => {
        E.cue = m;
      }
    });
    /* 업로더에서 「파일 교체」한 곡은 주소가 같아 옛 크기가 남는다 — 고치기를 열 때 다시 잰 값도 저장할 때 같이 */
    const got = await window.OM_LOUD.read(direct(E.u)).catch(() => null);
    if (got && got.l != null && got.l !== now.l) E.loud = got.l;
  }
  function cueKeep(X, url, E) {
    if (!E.cue && E.loud == null) return;
    const k = window.OM_BGMLIST.songKey(url);
    const m = Object.assign({}, (X.meta || {})[k], E.cue, E.loud == null ? {} : { l: E.loud });
    for (const f in m) if (m[f] == null) delete m[f];
    X.meta = Object.assign({}, X.meta, { [k]: m });
  }
  const cueTag = url => {
    const m = window.OM_BGMLIST.metaOf(R().bgmX, url);
    return m.a || m.b || m.r != null ? '<i class="bgmcut" title="앞뒤를 자르거나 반복 구간을 정한 곡">✂</i>' : '';
  };
  const bgmMode = () => window.OM_BGMLIST.modeOf(R());
  /* 12-16 망령 「로그에 bgm 첨부는 어디갔어?」 → 「넣어. 채팅창에도 보이게」: 모두에게 곡을 걸 때마다 로그에 「♪ 곡」 줄(data.bgm)을 남긴다.
    채팅창 · 로그 저장(곡 링크) · 로그 정리기(BGM 줄)가 이 줄을 읽는다 */
  async function bgmLogLine(v) {
    if (!v || !v.src) return;
    try {
      const line = window.OM_BGMLIST.logLine(v);
      await A().sysLog(line.text, 'sys', line.data);
    } catch (e) {
      console.warn('BGM 로그 줄', e);
    }
  }
  async function playAll(g, s, re, q) {
    const u = bgmUrl(g, s);
    if (!u) return A().toast('주소가 없다');
    unlocked = true;
    const v = window.OM_BGMLIST.playValue(g, s, u, q === undefined ? bgmMode() : q);
    await A().set(['rp', 'bgm'], v);
    await bgmLogLine(v);
    await A().set(['rp', 'recentBgm'], window.OM_BGMLIST.recentWith(R().recentBgm, g, s));
    syncBgm(true);
    if (re) re();
  }
  /* 공지 효과음: 공지마다 고른 것(se) 이 없으면 이름으로 — 배틀 → Draw, 경고 · 출석 → Ping, 그 밖(씬 오픈 · 전환 · 종료) → Ping2 (모두 기존 효과음 재사용). 'none' 은 소리 없음 */
  function noticeSe(n) {
    if (n.se) return n.se;
    const t = String(n.name || '') + ' ' + String(n.title || '');
    return /배틀/.test(t) ? 'Draw' : /경고|출석|주의/.test(t) ? 'Ping' : 'Ping2';
  }
  async function fireNotice(n, sub) {
    const ment = sub || n.ment || '';
    await A().set(['rp', 'banner'], { title: n.title || n.name, text: ment, color: n.color || '#d9243f', se: noticeSe(n), at: Date.now() });
    if (n.id) {
      const rec = [n.id, ...(R().recentNt || []).filter(x => x !== n.id)].slice(0, 4);
      try {
        await A().set(['rp', 'recentNt'], rec);
      } catch (e) {}
    }
    /* 11-03: 콘솔 「최근」 띠 */ await A().sysLog(`[${n.title || n.name}]${ment ? ' ' + ment.replace(/\n/g, ' ') : ''}`);
    if (n.bgm === 'stop') await A().set(['rp', 'bgm'], null);
  }

