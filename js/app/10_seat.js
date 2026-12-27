  /* ── 조각 10_seat.js — 좌석 · 파티 불러오기 ── */
  /* ---------- 좌석 ---------- */
  /* 관전자도 이름을 정해 접속자 칸에 보이게 */
  function openNick() {
    const isG = ST.role === 'gm';
    const m = openModal(
      `<div class="mhead"><h2>${isG ? 'GM 닉네임' : '내 이름'}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><p class="small muted">${isG ? 'GM 이 여럿일 때 접속자 칸 · 입력 중 표시 · 채팅에 「GM · 닉」으로 보인다.' : '접속자 칸과 입력 중 표시에 이 이름이 보인다. 자리에 앉으면 그 자리 이름을 따른다.'}</p><div class="row"><input type="text" id="nickIn" value="${esc(isG ? ST.gmNick || '' : ST.name || '')}" placeholder="닉네임" style="flex:1"><button class="btn pri" id="nickOk">저장</button></div>${!ST.role ? '<div class="row" style="margin-top:8px"><button class="btn sm" id="nickSeat">자리에 앉기</button></div>' : ST.role === 'seat' && !ST.asPlGm ? '<div class="row" style="margin-top:8px"><button class="btn sm" id="nickSeat">자리 옮기기</button></div>' : ''}`
    );
    const ok = async () => {
      const n = $('#nickIn', m).value.trim();
      if (isG) {
        ST.gmNick = n;
        LS.set('om_gmnick_' + ST.room, n);
        closeModal();
        presTrack();
        drawPresence();
        return toast(n ? `이제 「GM · ${n}」로 보인다` : 'GM 닉을 비웠다');
      }
      if (!n) return toast('이름을 적어 줘');
      ST.name = n;
      LS.set('om_name_' + ST.room, n);
      if (ST.role === 'seat') {
        const info = LS.get('om_seat_' + ST.room, null);
        if (String(ST.secret).startsWith('u:')) {
          try {
            await DBS().claimSeat(ST.room, ST.seat, ST.secret, n);
          } catch (e) {}
        } else if (info) {
          info.name = n;
          LS.set('om_seat_' + ST.room, info);
          try {
            await DBS().claimSeat(ST.room, ST.seat, ST.secret, n);
          } catch (e) {}
        }
      }
      closeModal();
      presTrack();
      drawPresence();
      renderRoom();
      toast(`이제 「${n}」로 보인다`);
    };
    $('#nickOk', m).onclick = ok;
    $('#nickIn', m).onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) ok();
    };
    const ns = $('#nickSeat', m);
    if (ns)
      ns.onclick = () => {
        closeModal();
        openSeatPicker();
      };
  }
  /* 로그 저장: 방의 전체 로그를 HTML(아바타 · 그림 · 배틀 카드 · 날짜 구분) 또는 TXT 로. 설정은 om_logsave 에 기억 */
  async function fetchAllLog() {
    const out = [];
    let after = 0;
    for (let i = 0; i < 200; i++) {
      const rows = await DBS().getLog(ST.room, after, 1000);
      if (!rows || !rows.length) break;
      out.push(...rows);
      after = rows[rows.length - 1].id;
      if (rows.length < 1000) break;
    }
    return logEditsIn(out);
  }
  function logKind(r) {
    const d = r.data || {};
    if (r.kind === 'chat' && d.bat) return d.bat === 'battle' ? 'battle' : 'sys';
    if (r.kind === 'chat' && d.sms) return 'sms';
    if (r.kind === 'whisper') return 'whisper';
    if (r.kind === 'dice') return 'dice';
    if (r.kind === 'chat') return 'chat';
    if (r.kind === 'battle') return 'battle';
    return 'sys';
  }
  const LOGSAVE_KEY = 'om_logsave';
  /* 12-05 망령 「디코에 올라오는 로그를 정리기로」 → 2번 「웹툴에서 바로 정리기로」: 저장한 HTML 을 docs 'mtloginbox' 에 올려 두면
   * 정리기의 「웹툴에서 온 로그」 목록에 뜬다 (정리기가 불러올 때 자기 해석기로 읽는다 — 웹툴은 HTML 만 넘김) */
  /* 12-06 이 방과 이어진 세션 노트 캠페인 {camp, name} (없으면 빈 칸) — 로그 정리기는 캠페인마다 보관소가 따로라 같이 넘긴다 */
  async function notesCampOf() {
    try {
      const c = window.OM_NOTES && window.OM_NOTES.linked ? await window.OM_NOTES.linked() : null;
      return c ? { camp: c.id, name: c.name || '' } : { camp: '', name: '' };
    } catch (e) {
      return { camp: '', name: '' };
    }
  }
  /* 로그 저장 창의 「로그 정리기로 ↗」: 이어진 캠페인을 알면 &camp= · &cn= 를 붙여 그 캠페인 보관소로 연다 */
  function orgCampHref(m) {
    const a = m.querySelector('#lg_org');
    if (!a) return;
    notesCampOf().then(nt => {
      if (nt.camp) a.href += '&camp=' + encodeURIComponent(nt.camp) + '&cn=' + encodeURIComponent(nt.name);
    });
  }
  /* 12-07 망령 「PL 들은 정리기 따로 가지 말고 로그 저장이나 보내기 할 때 내 쪽으로 와야지」: 받은편지함(mtloginbox)에 둔 뒤 숨은 창으로 정리기를 열어
    (?inbox=…&auto=1) 그 한 건을 바로 GM 보관소(= 세션 노트 「로그」 탭)에 올린다. 안 되면(캠페인을 모름 · 시간 초과) 받은편지함에 남아 GM 이 받는다 */
  function inboxAutoImport(id, nt) {
    return new Promise(res => {
      const base = (window.OM_CONFIG || {}).organizerUrl;
      if (!base || !nt.camp) return res({ ok: false, msg: '방이 세션 노트 캠페인과 이어져 있지 않아서' });
      const f = document.createElement('iframe');
      f.title = '로그 보관소로 보내는 중';
      f.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;border:0;opacity:0;pointer-events:none';
      f.src = `${base}${base.includes('?') ? '&' : '?'}inbox=${encodeURIComponent(id)}&auto=1&camp=${encodeURIComponent(nt.camp)}&cn=${encodeURIComponent(nt.name || '')}`;
      let timer = 0;
      const done = r => {
        clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        f.remove();
        res(r);
      };
      const onMsg = ev => {
        const d = ev.data || {};
        if (ev.origin === new URL(base, location.href).origin && d.mtlInbox === id) done({ ok: !!d.ok, msg: d.msg || '' });
      };
      timer = setTimeout(() => done({ ok: false, msg: '시간 초과' }), 60000);
      window.addEventListener('message', onMsg);
      document.body.appendChild(f);
    });
  }
  /* 12-08 망령 「세션 노트에서 자체적으로 도달하거나 알람은 안 오네」: 자동으로 못 올려 받은편지함에 남으면 그 캠페인 노트(실시간 채널 nt:<캠페인>)에 알린다 —
    노트 app.js onPing 의 t:'mtinbox' (GM 에게 🔔). 보관소에 바로 올라간 것은 정리기가 t:'mtlog' 로 알린다 */
  function pingNotesInbox(camp, payload) {
    const C = window.OM_CONFIG || {};
    if (!camp || !C.supabaseUrl) return;
    fetch(`${C.supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: C.supabaseKey, Authorization: 'Bearer ' + C.supabaseKey },
      body: JSON.stringify({ messages: [{ topic: 'nt:' + camp, event: 'nt', payload }] })
    }).catch(() => {});
  }
  /* 12-09 망령 「할거 해」(타임라인 검토 3): 로그 저장 창에 적은 「캠페인 안 날짜」 — 받은편지함 문서의 cdate 로 실려 가 정리기가 로그 meta.cdate 에 적고,
    세션 노트 타임라인의 「아직 타임라인에 없는 로그」에서 그 날짜로 바로 더한다 */
  let logCdate = '';
  async function sendLogToOrganizer(html, title) {
    const roomName = (ST.roomRow && ST.roomRow.name) || ST.room;
    const id = `${ST.room}-${Date.now().toString(36)}`;
    const nt = await notesCampOf();
    const data = {
      v: 1,
      title,
      room: roomName,
      roomId: ST.room,
      camp: nt.camp,
      by: ST.name || '',
      at: Date.now(),
      size: html.length,
      cdate: logCdate,
      html
    };
    try {
      await DBS().makerPut('mtloginbox', id, data);
    } catch (e) {
      return toast('GM 보관소로 보내지 못했다: ' + e.message);
    }
    toast('GM 보관소로 보내는 중…');
    const r = await inboxAutoImport(id, nt);
    if (!r.ok) pingNotesInbox(nt.camp, { t: 'mtinbox', id, title, by: ST.name || '' });
    toast(
      r.ok ? `GM 보관소에 올렸다 — ${nt.name || '세션 노트'} 「로그」 탭에 떴다` : `GM 받은편지함에 남겼다 (${r.msg}) — GM 이 받으면 노트에 올라간다`
    );
  }
  function logSaveCfg() {
    const d = {
      chat: 1,
      dice: 1,
      battle: 1,
      sms: 0,
      whisper: 0,
      ooc: 0,
      av: 1,
      img: 1,
      days: 1,
      theme: 'dark',
      size: 15,
      narr: 1,
      fx: 1,
      bgm: 1,
      pav: 36,
      pshape: 'round',
      pside: 'left',
      orgup: ST.role === 'seat' ? 1 : 0
    };
    let c = d;
    try {
      c = Object.assign(d, JSON.parse(localStorage.getItem(LOGSAVE_KEY) || '{}'));
    } catch (e) {}
    if (!['off', 'with', 'only'].includes(c.oocm)) c.oocm = c.ooc ? 'with' : 'off';
    return c;
  }
  /* 12-04 망령 「로그 뽑을 때 표정 변경이랑 감정 연출 눌렀던 정보도 단어로나마」: 줄마다 「표정: 웃음 · 감정: 놀람」 낱말.
     표정은 그 화자의 표정이 바뀐 줄에만(처음 나온 줄은 기본(0번)이 아닐 때만), 감정 연출은 쓸 때마다.
     대사 없이 바꾼 것은 rp_ui markRp 가 남긴 글 없는 줄(data.mk). 표정 이름은 줄의 sx 번호를 지금 인물의 스탠딩 이름으로 읽는다 */
  function standLabelOf(d) {
    const U = window.OM_RP_UI;
    if (!d || d.sx == null || !d.k || !U || !U.charOf) return '';
    if (+d.sx === -1) return '초상'; /* 12-07 rp_ui PORT_IDX: 스탠딩 대신 초상 칸 */
    const c = U.charOf(d.k);
    const st = c && (c.stands || [])[window.OM_STANDS.at(c.stands, d.sx)];
    return st ? (st.label ? window.OM_STANDS.nameOf(st) : `표정 ${+d.sx + 1}`) : '';
  }
  /* 12-10 망령 「로그도 웹툴 대사창 · 스탠딩 느낌으로」: 그 줄을 말할 때 서 있던 스탠딩 그림 주소 — 로그 파일(pack)에 su 로 실어 정리기 「무대 판」이 쓴다.
    표정 번호가 없는 줄(스탠딩 한 장뿐인 인물)은 지금 서 있는 칸. 초상으로 말한 줄(-1)은 없음 */
  function standSrcOf(d) {
    const U = window.OM_RP_UI;
    if (!d || !d.k || !U || !U.charOf || +d.sx === -1) return '';
    const c = U.charOf(d.k);
    const st = c && (c.stands || [])[d.sx != null ? window.OM_STANDS.at(c.stands, d.sx) : +c.active || 0];
    /* 12-13: 아컴호러 적의 카드 그림 스탠딩은 그 화면에서만 만든 blob 주소라 로그에 싣지 않는다(정리기는 초상 · 이름으로) */
    return st && st.src && !String(st.src).startsWith('blob:') ? absImg(st.src) : '';
  }
  function logFx() {
    const last = {};
    const EMO = window.OM_EMO;
    const emName = k => (EMO && EMO.E && EMO.E[k] && EMO.E[k].ko) || k;
    return r => {
      const d = r.data || {};
      if (r.kind !== 'chat' || d.bat || d.sms || isOoc(r)) return [];
      const key = d.k || d.as || r.who;
      const w = [];
      if (d.mk) {
        if (d.mk.lab) {
          w.push('표정: ' + d.mk.lab);
          last[key] = d.mk.lab;
        }
        if (d.mk.em) w.push('감정: ' + emName(d.mk.em));
        return w;
      }
      const lab = standLabelOf(d);
      if (lab) {
        if (last[key] === undefined ? +d.sx !== 0 : last[key] !== lab) w.push('표정: ' + lab);
        last[key] = lab;
      }
      if (d.em) w.push('감정: ' + emName(d.em));
      return w;
    };
  }
  /* 12-06 망령 「로그 추출할 때 연속 묘사는 중간에 캐릭터명 다 빼고 붙여버리는 것도 — 내보낼 때 설정으로도」: 같은 화자가 잇달아 쓴 대화 줄(지문은 지문끼리 · 대사는 대사끼리)을
    한 줄로 합친다. how 'name' = 줄바꿈으로(말풍선 하나 · 이름 한 번), 'join' = 띄어쓰기로 한 문단. 그림 · 표정 연출 · 잡담 경계가 있는 줄은 합치지 않는다 */
  function mergeLogRows(rows, how) {
    if (!how) return rows;
    const FX = logFx();
    const sep = how === 'join' ? ' ' : '\n';
    const canJoin = (a, b) => {
      const da = a.data || {},
        db = b.data || {};
      if (logKind(a) !== 'chat' || logKind(b) !== 'chat') return false;
      if (!da.t || !db.t || da.img || db.img || da.clear || db.clear || da.mk || db.mk) return false;
      if (isOoc(a) !== isOoc(b) || chatName(a) !== chatName(b) || FX(b).length) return false;
      return lineFmt(da).narr === lineFmt(db).narr;
    };
    const out = [];
    for (const r of rows) {
      const last = out[out.length - 1];
      if (!last || !canJoin(last, r)) {
        out.push(r);
        continue;
      }
      const a = lineFmt(last.data),
        b = lineFmt(r.data);
      const t = a.narr ? `*${String(a.text).trim()}${sep}${String(b.text).trim()}*` : `${String(last.data.t).trim()}${sep}${String(r.data.t).trim()}`;
      out[out.length - 1] = Object.assign({}, last, { data: Object.assign({}, last.data, { t }) });
    }
    return out;
  }
  /* 11-29 망령 「로그 내보내기 할 때 로그 제목 지정하는 기능 없어?」: 「로그 제목」 칸(lg_fn)에 적은 글 = 파일 이름이자 HTML 안의 제목(o.title). 비우면 방 이름 */
  function buildLogHtml(rows, o) {
    const esc2 = x =>
      String(x ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const name = String(o.title || '').trim() || (ST.roomRow && ST.roomRow.name) || ST.room;
    const stamp = new Date().toISOString().slice(0, 10);
    const dark = o.theme !== 'light';
    const C = dark
      ? { bg: '#101114', card: '#17181d', line: '#2a2b31', fg: '#ececec', mute: '#8a8f99', me: '#2a1d1f', sys: '#1c1d22' }
      : { bg: '#f6f3ec', card: '#ffffff', line: '#d9d4c8', fg: '#1a1a1f', mute: '#6a7179', me: '#fff1f1', sys: '#efece4' };
    const css = `body{background:${C.bg};color:${C.fg};font-family:"Noto Sans KR","Malgun Gothic",sans-serif;font-size:${+o.size || 15}px;margin:0;padding:24px 16px 60px}
 .wrap{max-width:860px;margin:auto}h1{font-size:22px;margin:0 0 4px;border-bottom:3px solid #d9243f;padding-bottom:8px}h1 small{font-size:12px;color:${C.mute};font-weight:400;margin-left:8px}
 .day{text-align:center;margin:22px 0 10px;color:${C.mute};font-size:12px;letter-spacing:.08em}.day span{background:${C.card};border:1px solid ${C.line};padding:3px 12px;border-radius:999px}
 .m{display:flex;gap:10px;align-items:flex-start;margin:8px 0}.m.me{flex-direction:row-reverse}.av{width:${+o.pav || 36}px;height:${+o.pav || 36}px;border-radius:${o.pshape === 'square' ? '6px' : '50%'};flex:none;background:${C.line} center/cover no-repeat;border:2px solid ${C.line}}.av.none{${o.pav > 0 ? 'visibility:hidden' : 'display:none'}}${o.pside === 'none' ? '.av{display:none}' : ''}
 .bub{background:${C.card};border:1px solid ${C.line};padding:8px 12px;border-radius:4px 14px 14px 14px;max-width:78%;white-space:pre-wrap;line-height:1.55}.me .bub{border-radius:14px 4px 14px 14px;background:${C.me}}
 .who{display:block;font-size:12px;color:#f5d000;font-weight:700;margin-bottom:2px}.tm{font-size:11px;color:${C.mute};align-self:flex-end;white-space:nowrap}
 .bub img{display:block;max-width:360px;max-height:360px;border-radius:8px;margin:4px 0}
 .narr .bub{font-style:italic;color:${C.mute};background:transparent;border-style:dashed}
 .narr .nq{font-style:normal;font-weight:700;color:${C.fg}}
 .sys{justify-content:center}.sys .bub{font-size:12px;color:${C.mute};background:${C.sys};border-radius:999px;padding:3px 12px}.bgm .bub a{color:#4aa3ff;font-weight:600;text-decoration:none}
 .fx{display:block;width:fit-content;font-size:11px;color:${C.mute};border:1px solid ${C.line};border-radius:999px;padding:0 8px;margin:0 0 4px}
 .fxo{margin:2px 0}.fxo .bub{background:transparent;border:0;padding:0 4px;font-size:12px;color:${C.mute};max-width:none}.fxo .who{display:inline;color:${C.mute};margin-right:6px}
 .ooc .bub{opacity:.75;border-style:dashed}.ooc .who::after{content:" · 잡담";font-weight:400;color:${C.mute}}.dice .bub{border-left:4px solid #3b8bd6}.whisper .bub{border-left:4px solid #9b6bd6;opacity:.9}.sms .bub{border-left:4px solid #2f8f5b}.sms .who::before{content:"📱 "}
 .card{border:1px solid ${C.line};border-left:5px solid var(--tc);background:${C.card};padding:8px 12px;border-radius:6px;max-width:78%;line-height:1.5}.card .tag{display:inline-block;font-size:11px;background:var(--tc);color:#fff;padding:1px 7px;border-radius:3px;margin-right:6px}.card b{font-size:14px}.card .eff{color:${C.mute};font-size:12px;margin-top:4px;white-space:pre-wrap}.card .bl{font-size:13px}.card .bl.pos{color:#3aa65d}.card .bl.neg{color:#d9243f}`;
    let lastDay = '';
    const out = [];
    const FX = logFx();
    for (const r of rows) {
      const d = r.data || {};
      const k = logKind(r);
      const at = new Date(r.at);
      const dayKey = isNaN(at) ? '' : `${at.getFullYear()}.${String(at.getMonth() + 1).padStart(2, '0')}.${String(at.getDate()).padStart(2, '0')}`;
      const hm = isNaN(at) ? '' : `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
      if (o.days && dayKey && dayKey !== lastDay) {
        lastDay = dayKey;
        out.push(`<div class="day"><span>${dayKey}</span></div>`);
      }
      if (isBgmRow(r)) {
        out.push(bgmLogHtml(d.bgm, esc2));
        continue;
      }
      if (k === 'sys' || (k === 'chat' && d.clear)) {
        out.push(`<div class="m sys"><div class="bub">${esc2(d.clear ? '무대를 비웠다' : d.t)}</div></div>`);
        continue;
      }
      if (k === 'battle') {
        const t = String(d.t || '');
        const m = t.match(/^【([^】]+)】\s*([^\n]*)\n?([\s\S]*)$/);
        if (m) {
          const fx0 = d.fc || d.sc;
          const col = (fx0 && /^#[0-9a-f]{3,8}$/i.test(String(fx0.col || '')) && fx0.col) || TAGCOL[m[1]] || '#555';
          const lines = m[3]
            .trim()
            .split('\n')
            .filter(Boolean)
            .map(
              l =>
                `<div class="bl ${d.fc || d.sc ? '' : /실패|차단|없|않/.test(l) ? 'neg' : /\+\d|회복|성공|→/.test(l) ? 'pos' : ''}">${esc2(l)}</div>`
            )
            .join('');
          out.push(
            `<div class="m"><div class="av ${+o.pav > 0 && d.img ? '' : 'none'}" style="${+o.pav > 0 && d.img ? `background-image:url('${cssu(d.img)}')` : ''}"></div><div class="card" style="--tc:${col}"><span class="tag">${esc2(m[1])}</span><b>${esc2(m[2])}</b>${d.eff ? `<div class="eff">${esc2(d.eff)}</div>` : ''}${lines}</div><span class="tm">${hm}</span></div>`
          );
          continue;
        }
        out.push(`<div class="m sys"><div class="bub">${esc2(t)}</div></div>`);
        continue;
      }
      const fxw = o.fx && k === 'chat' ? FX(r) : [];
      if (d.mk) {
        if (fxw.length)
          out.push(
            `<div class="m fxo"><div class="bub"><span class="who">${esc2(chatName(r))}</span>${esc2(fxw.join(' · '))}</div><span class="tm">${hm}</span></div>`
          );
        continue;
      }
      if (!d.t && !d.img) continue;
      const lf = k === 'chat' && !isOoc(r) ? lineFmt(d) : { narr: false, text: String(d.t || '') };
      const narr = o.narr && lf.narr;
      const text = lf.narr ? lf.text : String(d.t || '');
      const who = k === 'whisper' ? `${r.who} → ${d.toName || d.to || ''}` : chatName(r);
      const av = +o.pav > 0 ? avatarOf(r) : '';
      out.push(
        `<div class="m ${k} ${narr ? 'narr' : ''} ${isOoc(r) && o.oocm !== 'only' ? 'ooc' : ''}"><div class="av ${av ? '' : 'none'}" style="${av ? `background-image:url('${cssu(av)}')` : ''}"></div><div class="bub"><span class="who">${esc2(who)}</span>${fxw.length ? `<span class="fx">${esc2(fxw.join(' · '))}</span>` : ''}${o.img && d.img ? `<a href="${esc2(d.img)}" target="_blank"><img src="${esc2(d.img)}" alt=""></a>` : ''}${narr ? narrQ(text, esc2) : esc2(text)}</div><span class="tm">${hm}</span></div>`
      );
    }
    /* 다른 도구(맵툴 로그 정리기)가 그대로 읽을 수 있게 원본 줄 · 초상 · 트레이너 이름을 JSON 으로 함께 넣는다 */
    const por = {};
    for (const r of rows) {
      const nm = String(chatName(r)).trim();
      if (nm && por[nm] === undefined) {
        const u = avatarOf(r);
        por[nm] = u || '';
      }
    }
    const tn = {};
    for (const t of Object.values((ST.state.roster || {}).trainers || {})) if (t && t.id) tn[t.id] = t.name;
    const pack = JSON.stringify({
      v: 1,
      room: ST.room,
      name,
      exported: new Date().toISOString(),
      por,
      trainers: tn,
      rows: rows.map(r => {
        let data = r.data;
        if (r.kind === 'chat' && data && !data.as && !isOoc(r)) {
          const cn = chatName(r);
          if (cn && cn !== r.who) data = Object.assign({}, data, { as: cn });
        }
        if (r.kind === 'chat' && data && data.sx != null && !data.lab) {
          const lab = standLabelOf(data);
          if (lab) data = Object.assign({}, data, { lab });
        }
        if (r.kind === 'chat' && data && !data.su && !data.sms && !isOoc(r)) {
          const su = standSrcOf(data);
          if (su) data = Object.assign({}, data, { su });
        }
        if (r.kind === 'chat' && data && data.nf && data.t && !isOoc(r)) {
          const f = lineFmt(data);
          if (f.narr && !/^\*.+\*$/s.test(String(data.t).trim())) data = Object.assign({}, data, { t: '*' + String(data.t).trim() + '*' });
        }
        return { id: r.id, at: r.at, kind: r.kind, who: r.who, data };
      })
    }).replace(/</g, '\\u003c');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="generator" content="oremas"><title>${esc2(name)} 로그</title><style>${css}</style></head><body><div class="wrap"><h1>${esc2(name)}${o.oocm === 'only' ? ' · 잡담' : ''}<small>${stamp} · ${rows.length}줄${(o.rng === 'real' || o.rng === 'game') && o.rf ? ` · ${o.rng === 'game' ? '게임 속 ' : ''}${esc2(o.rf)}${o.rt && o.rt !== o.rf ? ' ~ ' + esc2(o.rt) : ''}` : ''} · 오레마스</small></h1>${out.join('\n')}</div><script type="application/json" id="oremas-log">${pack}</script></body></html>`;
  }
  /* 10-24 벨벳 참고: 로그 저장 범위 — 보낸 날짜(실제) 또는 게임 속 날짜(캘린더의 「날짜: YYYY-MM-DD」 줄 기준, 4차 활동 점과 같은 셈) */
  const p2 = n => String(n).padStart(2, '0');
  const realDay = r => {
    const d = new Date(r.at);
    return isNaN(d) ? '' : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  };
  function gameDays(rows) {
    const has = rows.some(r => r.kind === 'sys' && /^날짜: \d{4}-\d{2}-\d{2}/.test((r.data || {}).t || ''));
    let cur = has ? null : (ST.state.calendar || {}).today || null;
    const m = new Map();
    for (const r of rows) {
      if (r.kind === 'sys') {
        const x = String((r.data || {}).t || '').match(/^날짜: (\d{4}-\d{2}-\d{2})/);
        if (x) cur = x[1];
      }
      m.set(r.id, cur);
    }
    return m;
  }
  function logDayFn(rows, mode) {
    if (mode === 'game') {
      const g = gameDays(rows);
      return r => g.get(r.id) || '';
    }
    return realDay;
  }
  function inLogRange(rows, c) {
    if (!c.rng || c.rng === 'all') return rows;
    if (c.rng === 'sec') {
      const R = (c.secs || [])
        .map(k => {
          const [a, z] = String(k).split('-');
          return [+a, z ? +z : Infinity];
        })
        .filter(x => x[0] > 0);
      return rows.filter(r => R.some(([a, z]) => r.id >= a && r.id <= z));
    }
    const f = c.rf || '0000-00-00',
      t = c.rt || '9999-99-99';
    const day = logDayFn(rows, c.rng);
    return rows.filter(r => {
      const k = day(r);
      return !!k && k >= f && k <= t;
    });
  }
  /* 12-16 망령 「로그에 bgm 첨부」: rp_ui bgmLogLine 이 남긴 「♪ 곡」 줄 — 「넣을 것」의 BGM 칸을 따르고, HTML 은 곡 링크 · TXT 는 주소를 붙인다 */
  function isBgmRow(r) {
    const d = r.data || {};
    return logKind(r) === 'sys' && !!(d.bgm && d.bgm.src);
  }
  /* 로그 HTML 의 「♪ 곡」 줄 — data-src · data-title 과 곡 링크(정리기가 BGM 줄로 읽는다). 주소는 http(s) 만 */
  function bgmLogHtml(b, esc2) {
    const src = /^https?:\/\//i.test(String(b.src || '')) ? b.src : '';
    const title = b.title || 'BGM';
    const link = src ? `<a href="${esc2(src)}" target="_blank" rel="noopener">${esc2(title)}</a>` : esc2(title);
    return `<div class="m sys bgm" data-src="${esc2(src)}" data-title="${esc2(title)}"><div class="bub">♪ ${link}</div></div>`;
  }
  function keepLog(rows, c) {
    return inLogRange(rows, c).filter(r => {
      const k = logKind(r);
      if (c.oocm === 'only') return isOoc(r);
      if (isOoc(r)) return c.oocm === 'with';
      if (isBgmRow(r)) return c.bgm;
      if (k === 'chat') return c.chat;
      if (k === 'dice') return c.dice;
      if (k === 'sms') return c.sms;
      if (k === 'whisper') return c.whisper;
      return c.battle;
    });
  }
  function openSaveLog() {
    const o = logSaveCfg();
    const ck = (id, l, on) =>
      `<label class="small" style="display:inline-flex;align-items:center;gap:5px"><input type="checkbox" data-ls="${id}" ${on ? 'checked' : ''}> ${l}</label>`;
    const m = openModal(`<div class="mhead"><h2>로그 저장</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <style>.lgsv{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:12px;margin-top:6px}.lgsv .lgc{border:1px solid var(--line,#3a3330);border-radius:10px;padding:10px 12px;background:rgba(255,255,255,.02)}.lgsv .lgc>h4{margin:0 0 8px;font-size:13px;color:var(--yel,#f1c75b);display:flex;align-items:center;gap:6px}.lgsv .lgc>h4 small{font-weight:400;color:var(--muted,#999)}.lgsv .lgc+.lgc{margin-top:10px}.lgsv .ckr{display:flex;flex-wrap:wrap;gap:6px 12px}.lgsv .ckr label{display:inline-flex;align-items:center;gap:5px}
 .lgsecs{max-height:180px;overflow:auto;border:1px solid var(--line,#3a3330);border-radius:8px;padding:4px 6px;margin-top:6px}.lgsecs label{display:flex;align-items:center;gap:6px;padding:3px 2px;font-size:12.5px;border-bottom:1px dashed rgba(255,255,255,.06)}.lgsecs label:last-child{border:0}.lgsecs .badge{font-size:10.5px}.lgsecs b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lgsecs small{color:var(--muted,#999);white-space:nowrap}
 .lgft{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid var(--line,#3a3330)}.lgft .lgfn{display:flex;align-items:center;gap:6px;flex:1 1 260px;min-width:0}.lgft .lgfn input{flex:1;min-width:0}.lgcnt{margin:6px 0 0}.lgseg{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}.lgseg button{font:inherit;font-size:12.5px;padding:5px 10px;border-radius:999px;border:1px solid var(--line,#3a3330);background:transparent;color:inherit;cursor:pointer}.lgseg button.on{background:var(--red,#b3122e);border-color:var(--red,#b3122e);color:#fff;font-weight:700}
 @media (max-width:720px){.lgsv{grid-template-columns:1fr}}</style>
 <p class="small muted" style="margin:0">방의 로그를 파일로 내려받는다. 설정은 이 브라우저에 기억된다.</p>
 <div class="lgsv"><div>
  <section class="lgc"><h4>📅 범위</h4>
   <div class="lgseg" id="lg_seg">${[
     ['all', '전체'],
     ['sec', '🎬 씬 · 배틀별'],
     ['real', '📆 보낸 날짜'],
     ['game', '🗓 게임 속 날짜']
   ]
     .map(
       ([v, l]) =>
         `<button type="button" data-lrs="${v}" class="${(['real', 'game', 'sec'].includes(o.rng) ? o.rng : 'all') === v ? 'on' : ''}">${l}</button>`
     )
     .join('')}</div>
   <div class="row lgrange" style="flex-wrap:wrap;gap:8px"><select data-lsv="rng" id="lg_rng" style="display:none"><option value="all" ${!['real', 'game', 'sec'].includes(o.rng) ? 'selected' : ''}>전체</option><option value="sec" ${o.rng === 'sec' ? 'selected' : ''}>씬 · 배틀 구역</option><option value="real" ${o.rng === 'real' ? 'selected' : ''}>보낸 날짜 (실제)</option><option value="game" ${o.rng === 'game' ? 'selected' : ''}>게임 속 날짜 (캘린더)</option></select>
    <span class="lgr" id="lg_rr"><input type="date" id="lg_rf"><span class="dim">~</span><input type="date" id="lg_rt"></span><span class="lgq" id="lg_rq"><button class="btn xs ghost" data-lq="last">마지막 날</button><button class="btn xs ghost" data-lq="7">최근 7일</button><button class="btn xs ghost" data-lq="min">처음부터</button></span></div>
   <div id="lg_sw" style="display:none"><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn xs ghost" data-lsq="scene">씬만</button><button class="btn xs ghost" data-lsq="battle">배틀만</button><button class="btn xs ghost" data-lsq="all">모두</button><button class="btn xs ghost" data-lsq="none">비우기</button><button class="btn xs ghost" data-lsq="last">마지막 하나</button></div><div class="lgsecs" id="lg_secs"><span class="small dim">구역을 읽는 중…</span></div>
    <p class="small muted" style="margin:4px 0 0">씬 오픈 ~ 씬 종료(플레이어 씬 · 장면 타이머 시작 ~ 종료 포함) · 배틀 시작 ~ 끝. 「씬마다 따로」를 누르면 고른 구역을 하나씩 파일로 받는다.</p></div>
   <p class="small lgcnt" id="lg_cnt">로그를 세는 중…</p></section>
  <section class="lgc"><h4>🗂 넣을 것</h4><div class="ckr">${ck('chat', '대화', o.chat)}${ck('dice', '주사위', o.dice)}${ck('battle', '배틀 · 시스템', o.battle)}${ck('sms', '문자', o.sms)}${ck('whisper', '귓속말 (내 것만)', o.whisper)}${ck('fx', '표정 · 감정 연출', o.fx)}${ck('bgm', 'BGM (곡 링크)', o.bgm)}</div></section>
  <section class="lgc"><h4>💬 잡담 탭</h4><div class="ckr">${[
    ['off', '넣지 않기 (세션만)'],
    ['with', '함께 넣기'],
    ['only', '잡담만 따로']
  ]
    .map(([v, l]) => `<label class="small"><input type="radio" name="lg_oocm" value="${v}" ${o.oocm === v ? 'checked' : ''}> ${l}</label>`)
    .join('')}</div>
   <p class="small muted" style="margin:6px 0 0">「함께 넣기」는 잡담 줄을 점선 말풍선 · [잡담] 표시로. 「잡담만 따로」는 위 「넣을 것」과 상관없이 잡담 탭 줄만.</p>
   <div class="ckr" style="margin-top:8px"><label class="small" title="같은 화자가 잇달아 쓴 지문 · 대사를 한 말풍선으로 (HTML · TXT 둘 다)">연속 줄 붙이기 <select data-lsv="merge">${[
     ['', '끔'],
     ['name', '이름 한 번 (줄은 나눠서)'],
     ['join', '한 문단으로 이어 붙이기']
   ]
     .map(([v, l]) => `<option value="${v}" ${(o.merge || '') === v ? 'selected' : ''}>${l}</option>`)
     .join('')}</select></label></div></section>
 </div><div>
  <section class="lgc"><h4>🎨 보기 <small>HTML 만</small></h4><div class="ckr">${ck('img', '올린 그림', o.img)}${ck('days', '날짜 구분선', o.days)}${ck('narr', '지문은 기울임', o.narr)}</div>
   <div class="ckr" style="margin-top:8px"><label class="small">포트레이트 <select data-lsv="pav"><option value="0" ${+o.pav === 0 ? 'selected' : ''}>없음</option><option value="28" ${+o.pav === 28 ? 'selected' : ''}>작게</option><option value="36" ${+o.pav === 36 ? 'selected' : ''}>보통</option><option value="52" ${+o.pav === 52 ? 'selected' : ''}>크게</option><option value="72" ${+o.pav === 72 ? 'selected' : ''}>아주 크게</option></select></label><label class="small">모양 <select data-lsv="pshape"><option value="round" ${o.pshape !== 'square' ? 'selected' : ''}>둥글게</option><option value="square" ${o.pshape === 'square' ? 'selected' : ''}>네모</option></select></label></div>
   <div class="ckr" style="margin-top:8px"><label class="small">테마 <select data-lsv="theme"><option value="dark" ${o.theme !== 'light' ? 'selected' : ''}>어둡게</option><option value="light" ${o.theme === 'light' ? 'selected' : ''}>밝게</option></select></label><label class="small">글씨 <select data-lsv="size">${[13, 14, 15, 16, 17, 18, 20].map(v => `<option value="${v}" ${+o.size === v ? 'selected' : ''}>${v}px</option>`).join('')}</select></label></div></section>
 </div></div>
 <div class="lgft"><label class="small lgfn" title="적으면 파일 이름과 HTML 안의 제목이 이 글로 바뀐다">로그 제목 <input type="text" id="lg_fn" placeholder="비우면 자동 (방 이름 · 파일은 방 이름_로그_날짜)" maxlength="120"></label>${
   (window.OM_CONFIG || {}).organizerUrl
     ? `<a class="btn" id="lg_org" target="mtlog" href="${esc(
         (() => {
           const u = (window.OM_CONFIG || {}).organizerUrl;
           return u + (u.includes('?') ? '&' : '?') + 'oremas=' + encodeURIComponent(ST.room);
         })()
       )}" title="세션 노트의 로그 정리기에서 이 방 로그를 바로 연다 (방이 노트 캠페인과 이어져 있으면 그 캠페인 보관소로) — 캠페인 보관소에 올려 두면 어느 기기에서나 본다 (초상·주사위·배틀 카드 그대로)">로그 정리기로 ↗</a>`
     : ''
 }${
   (window.OM_CONFIG || {}).organizerUrl
     ? `<label class="small lgorgup" title="저장할 때 GM 보관소(세션 노트 「로그」 탭)에도 같이 보낸다 — 정리기를 따로 열지 않아도 된다"><input type="checkbox" data-ls="orgup" ${o.orgup ? 'checked' : ''}> 저장하면서 GM 보관소로도</label><input type="text" id="lg_cdate" class="lgcdate" style="width:150px" placeholder="캠페인 안 날짜 (선택)" title="GM 보관소로 보낼 때 같이 적어 두면 세션 노트 타임라인에서 이 날짜로 바로 더할 수 있다 — 예: 1788.09.26"><button class="btn" id="lg_send" title="파일로 내려받지 않고 GM 보관소(세션 노트 「로그」 탭)로만 보낸다">☁ GM 보관소로 보내기</button>`
     : ''
 }<span class="sp"></span><button class="btn" id="lg_each" style="display:none" title="고른 구역마다 파일 하나씩 (HTML)">씬마다 따로</button><button class="btn" id="lg_txt">TXT 로</button><button class="btn pri" id="lg_html">HTML 로</button></div>`); /* 11-02 망령 「로그 저장할 때 로그명을 바꿀 수 있게」 */
    orgCampHref(m);
    logCdate = '';
    if ($('#lg_cdate', m)) $('#lg_cdate', m).oninput = e => (logCdate = e.target.value.trim());
    const read = () => {
      const c = logSaveCfg();
      m.querySelectorAll('[data-ls]').forEach(x => (c[x.dataset.ls] = x.checked ? 1 : 0));
      m.querySelectorAll('[data-lsv]').forEach(x => (c[x.dataset.lsv] = x.value));
      const om = m.querySelector('input[name="lg_oocm"]:checked');
      c.oocm = om ? om.value : 'off';
      c.ooc = c.oocm === 'off' ? 0 : 1;
      try {
        localStorage.setItem(LOGSAVE_KEY, JSON.stringify(c));
      } catch (e) {}
      c.rf = $('#lg_rf', m).value;
      c.rt = $('#lg_rt', m).value;
      if (c.rf && c.rt && c.rf > c.rt) {
        const x = c.rf;
        c.rf = c.rt;
        c.rt = x;
      }
      c.secs = [...m.querySelectorAll('[data-lsec]:checked')].map(x => x.dataset.lsec);
      return c;
    };
    /* 범위: 창을 열 때 로그를 한 번 읽어 날짜 칸의 처음 · 끝을 채우고, 바꿀 때마다 몇 줄인지 미리 센다 */
    let ALL = null;
    const days = mode => {
      if (!ALL) return [];
      const f = logDayFn(ALL, mode);
      return [...new Set(ALL.map(f).filter(Boolean))].sort();
    };
    let SECS = null;
    const secLbl = x => `${x.k === 'scene' ? '씬' : '배틀'} ${x.n || ''}`.trim();
    const drawSecs = () => {
      const box = $('#lg_secs', m);
      if (!box) return;
      if (!ALL) {
        box.innerHTML = '<span class="small dim">구역을 읽는 중…</span>';
        return;
      }
      SECS = SECS || logSecs(ALL).reverse();
      const prev = new Set([...m.querySelectorAll('[data-lsec]:checked')].map(x => x.dataset.lsec));
      const first = !box.querySelector('[data-lsec]');
      box.innerHTML = SECS.length
        ? SECS.map((x, i) => {
            const key = x.a + '-' + (x.z || '');
            return `<label><input type="checkbox" data-lsec="${key}" ${(first ? i === 0 : prev.has(key)) ? 'checked' : ''}><span class="badge ${x.k === 'scene' ? '' : 'right'}">${x.k === 'scene' ? '씬' : '배틀'}</span><b>${esc(x.n || (x.k === 'scene' ? '(이름 없는 씬)' : '배틀'))}</b><small>${esc(fmtTime(x.at))}${x.z ? ' ~ ' + esc(fmtTime(x.zat)) : ' ~ 진행 중'} · ${x.rows}줄</small></label>`;
          }).join('')
        : '<span class="small muted">아직 구역이 없다 — 공지 「씬 오픈」 · 「씬 종료」, 플레이어 씬, 장면 타이머 시작 · 종료, 배틀 「시합 개시」가 구역을 나눈다</span>';
    };
    const fillDates = () => {
      const mode = $('#lg_rng', m).value;
      const sec = mode === 'sec';
      $('#lg_sw', m).style.display = sec ? '' : 'none';
      $('#lg_each', m).style.display = sec ? '' : 'none';
      if (sec) drawSecs();
      const on = mode === 'real' || mode === 'game';
      $('#lg_rr', m).style.display = on ? '' : 'none';
      $('#lg_rq', m).style.display = on ? '' : 'none';
      if (!on) return;
      const ds = days(mode);
      const rf = $('#lg_rf', m),
        rt = $('#lg_rt', m);
      for (const x of [rf, rt]) {
        x.min = ds[0] || '';
        x.max = ds[ds.length - 1] || '';
      }
      if (!rf.value || (ds.length && (rf.value < ds[0] || rf.value > ds[ds.length - 1]))) rf.value = ds[0] || '';
      if (!rt.value || (ds.length && (rt.value > ds[ds.length - 1] || rt.value < ds[0]))) rt.value = ds[ds.length - 1] || '';
    };
    const count = () => {
      const el = $('#lg_cnt', m);
      if (!el) return;
      if (!ALL) {
        el.textContent = '로그를 세는 중…';
        return;
      }
      const c = read();
      const k = keepLog(ALL, c);
      const f = logDayFn(ALL, c.rng === 'game' ? 'game' : 'real');
      const ds = k.map(f).filter(Boolean);
      el.innerHTML = k.length
        ? `<b>${k.length}줄</b> 저장 · ${ds.length ? esc(ds[0].slice(5).replace('-', '/')) + (ds[0] !== ds[ds.length - 1] ? ' ~ ' + esc(ds[ds.length - 1].slice(5).replace('-', '/')) : '') : ''}${c.rng === 'game' ? ' (게임 속 날짜)' : ''}`
        : '<span style="color:var(--red)">이 범위 · 조건에 맞는 줄이 없다</span>';
    };
    fetchAllLog()
      .then(rows => {
        ALL = rows;
        fillDates();
        count();
      })
      .catch(e => {
        const el = $('#lg_cnt', m);
        if (el) el.textContent = '로그를 읽지 못했다: ' + e.message;
      });
    fillDates();
    /* 11-13 23:13 망령 「씬 별 구분이 없는데?」 — 고르기 상자 안에 숨어 있어 안 보였다 → 범위를 단추 줄로 */
    m.querySelectorAll('[data-lrs]').forEach(
      b =>
        (b.onclick = () => {
          const sel = $('#lg_rng', m);
          sel.value = b.dataset.lrs;
          m.querySelectorAll('[data-lrs]').forEach(x => x.classList.toggle('on', x === b));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        })
    );
    $('#lg_rng', m).addEventListener('change', () => {
      $('#lg_rf', m).value = '';
      $('#lg_rt', m).value = '';
      fillDates();
    });
    m.addEventListener('change', count);
    m.querySelectorAll('[data-lsq]').forEach(
      b =>
        (b.onclick = () => {
          const q = b.dataset.lsq;
          const L = [...m.querySelectorAll('[data-lsec]')];
          L.forEach((x, i) => {
            const k = x.closest('label').querySelector('.badge').textContent === '씬' ? 'scene' : 'battle';
            x.checked = q === 'all' ? true : q === 'none' ? false : q === 'last' ? i === 0 : k === q;
          });
          count();
        })
    );
    m.querySelectorAll('[data-lq]').forEach(
      b =>
        (b.onclick = () => {
          const ds = days($('#lg_rng', m).value);
          if (!ds.length) return;
          const last = ds[ds.length - 1];
          const rf = $('#lg_rf', m),
            rt = $('#lg_rt', m);
          rt.value = last;
          if (b.dataset.lq === 'last') rf.value = last;
          else if (b.dataset.lq === 'min') rf.value = ds[0];
          else {
            const d = new Date(last + 'T00:00:00');
            d.setDate(d.getDate() - 6);
            const k = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
            rf.value = k < ds[0] ? ds[0] : k;
          }
          count();
        })
    );
    const go = async (fmt, sub) => {
      const c = Object.assign(read(), sub ? sub.c : {});
      let rows = ALL;
      if (!rows) {
        toast('로그를 읽는 중…');
        try {
          rows = await fetchAllLog();
        } catch (e) {
          return toast('읽지 못했다: ' + e.message);
        }
      }
      const keep = mergeLogRows(keepLog(rows, c), c.merge);
      const name = ((ST.roomRow && ST.roomRow.name) || ST.room).replace(/[\\/:*?"<>|]/g, '_');
      const rtag = c.rng === 'real' || c.rng === 'game' ? `_${(c.rf || '').slice(5).replace('-', '')}-${(c.rt || '').slice(5).replace('-', '')}` : '';
      const stamp = new Date().toISOString().slice(0, 10) + rtag;
      let blob, fn, html;
      const ttl = String(($('#lg_fn', m) || {}).value || '')
        .trim()
        .replace(/\.(txt|html?)$/i, '');
      const sendTitle = () => (ttl ? (sub && sub.tag ? `${ttl} · ${sub.tag}` : ttl) : `${name}_로그_${stamp}${sub && sub.tag ? '_' + sub.tag : ''}`);
      if (fmt === 'send') {
        if (!keep.length) return toast('보낼 줄이 없다');
        closeModal();
        await sendLogToOrganizer(buildLogHtml(keep, Object.assign({}, c, { title: sendTitle() })), sendTitle());
        return keep.length;
      }
      if (fmt === 'txt') {
        const tm = r => {
          const d = new Date(r.at);
          return isNaN(d)
            ? ''
            : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        };
        const FX = logFx();
        const lines = keep
          .map(r => {
            const d = r.data || {};
            const k = logKind(r);
            const who = k === 'whisper' ? `${r.who} → ${d.toName || d.to || ''}` : chatName(r);
            const fxw = c.fx && k === 'chat' ? FX(r) : [];
            const fxt = fxw.length ? `(${fxw.join(' · ')}) ` : '';
            if (d.mk) return fxt ? `[${tm(r)}] ${who ? who + ': ' : ''}${fxt.trim()}` : '';
            const t = d.clear ? '무대를 비웠다' : String(d.t || '') + (d.img ? ' [그림] ' + d.img : '') + (isBgmRow(r) ? ' ' + d.bgm.src : '');
            if (!t.trim()) return '';
            return `[${tm(r)}] ${isOoc(r) && c.oocm !== 'only' ? '[잡담] ' : ''}${k === 'sms' ? '[문자] ' : k === 'whisper' ? '[귓속말] ' : ''}${who ? who + ': ' : ''}${fxt}${t}`;
          })
          .filter(Boolean);
        blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/plain;charset=utf-8' });
        fn = `${name}_${c.oocm === 'only' ? '잡담' : '로그'}_${stamp}.txt`;
      } else {
        const title = String(($('#lg_fn', m) || {}).value || '')
          .trim()
          .replace(/\.(txt|html?)$/i, '');
        html = buildLogHtml(keep, Object.assign({}, c, { title: title && sub && sub.tag ? `${title} · ${sub.tag}` : title }));
        blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        fn = `${name}_${c.oocm === 'only' ? '잡담' : '로그'}_${stamp}.html`;
      }
      {
        const u = String(($('#lg_fn', m) || {}).value || '')
          .trim()
          .replace(/\.(txt|html?)$/i, '')
          .replace(/[\\/:*?"<>|]/g, '_');
        if (u) fn = u + (fmt === 'txt' ? '.txt' : '.html');
      }
      if (sub && sub.tag) fn = fn.replace(/(\.(txt|html))$/, '_' + sub.tag.replace(/[\\/:*?"<>|\s]+/g, '_') + '$1');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fn;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 2000);
      if (c.orgup && keep.length)
        sendLogToOrganizer(html || buildLogHtml(keep, Object.assign({}, c, { title: sendTitle() })), fn.replace(/\.(html|txt)$/, ''));
      if (sub) return keep.length;
      closeModal();
      toast(keep.length ? `${keep.length}줄을 저장했다` : '저장할 줄이 없다 (빈 파일)');
    };
    $('#lg_txt', m).onclick = () => go('txt');
    if ($('#lg_send', m)) $('#lg_send', m).onclick = () => go('send');
    $('#lg_html', m).onclick = () => go('html');
    /* 11-13 22:00 망령 「씬별로 로그 분리하는 기능은?」: 고른 구역마다 HTML 하나씩 (파일 이름 끝에 차례 · 구역 이름) */
    $('#lg_each', m).onclick = async () => {
      const c = read();
      const L = (SECS || [])
        .filter(x => c.secs.includes(x.a + '-' + (x.z || '')))
        .slice()
        .reverse();
      if (!L.length) return toast('구역을 하나 이상 골라 줘');
      let n = 0;
      for (let i = 0; i < L.length; i++) {
        const x = L[i];
        const k = await go('html', { c: { secs: [x.a + '-' + (x.z || '')] }, tag: `${String(i + 1).padStart(2, '0')}_${secLbl(x)}` });
        if (k) n++;
        await new Promise(r => setTimeout(r, 450));
      }
      closeModal();
      toast(`구역 ${n}개를 따로 저장했다`);
    };
  }
  /* 로그 비우기 (GM): 「화면 비우기」는 모두의 채팅 창에서 지금까지를 숨긴다 (기록은 남아 로그 저장으로 받을 수 있다). 「완전히 지우기」는 서버에서 지운다 */
  /* 구역별 비우기: 최근 구역부터. 숨기기는 rp.logHide (되돌릴 수 있음), 지우기는 서버에서 그 구역 줄만 (om_log_clear_range) */
  function secListHTML() {
    const S = logSecs().reverse().slice(0, 40);
    const H = logHides();
    const tm = x => (x ? fmtTime(x) : '');
    return `<div class="sec" style="margin-top:14px">구역별 <span class="small muted" style="font-weight:400">씬 오픈 ~ 씬 종료 · 배틀 시작 ~ 끝 — 지금 불러온 로그 안에서</span></div>${
      S.length
        ? `<ul class="pick lcsec">${S.map(x => {
            const z = x.z || ST.lastLogId || x.a;
            const hid = H.some(h => h.a === x.a);
            const by = H.filter(h => h.a === x.a && h.who !== 'gm').map(h => esc(((ST.state.seats || {})[h.who] || {}).name || h.who));
            return `<li><span class="badge ${x.k === 'scene' ? '' : 'right'}">${x.k === 'scene' ? '씬' : '배틀'}</span><b>${esc(x.n || (x.k === 'scene' ? '씬' : '배틀'))}</b><span class="small muted">${tm(x.at)}${x.z ? ' ~ ' + tm(x.zat) : ' ~ 진행 중'} · ${x.rows}줄${hid ? ' · <b>숨김</b>' + (by.length ? ' (' + by.join(', ') + ')' : '') : ''}</span><span class="sp"></span>${hid ? `<button class="btn xs ghost" data-lcs="show" data-a="${x.a}">다시 보이기</button>` : `<button class="btn xs" data-lcs="hide" data-a="${x.a}" data-z="${z}">숨기기</button>`}<button class="btn xs danger" data-lcs="del" data-a="${x.a}" data-z="${z}" title="서버에서 이 구역 줄만 지운다 — 되돌릴 수 없다">지우기</button></li>`;
          }).join('')}</ul>`
        : '<p class="small muted">아직 구역이 없다. 공지 「씬 오픈」 · 「씬 종료」, 배틀 「시합 개시」 · 「배틀 비우기」가 구역을 나눈다.</p>'
    }`;
  }
  function secListBind(m) {
    m.querySelectorAll('[data-lcs]').forEach(
      bt =>
        (bt.onclick = async () => {
          const a = +bt.dataset.a,
            z = +bt.dataset.z || 0,
            k = bt.dataset.lcs;
          if (k === 'hide') {
            await set(['rp', 'logHide', String(a)], z);
            toast('그 구역을 채팅 창에서 숨겼다 — 기록은 남아 있다');
          } else if (k === 'show') {
            const ops = [[['rp', 'logHide', String(a)], null]];
            const pub = ST.state.pub || {};
            for (const sd in pub) if (((pub[sd] || {}).logHide || {})[a] != null) ops.push([['pub', sd, 'logHide', String(a)], null]);
            await setMany(ops);
            toast('다시 보인다');
          } else if (k === 'del') {
            if (!confirm('이 구역의 로그를 서버에서 지울까? 되돌릴 수 없다.')) return;
            try {
              const keep = !$('#lc_smsdel', m).checked;
              const n = await DBS().logClearRange(ST.room, ST.secret, a, z, keep);
              sceneMarkDrop(a, z || Infinity);
              ST.log = ST.log.filter(r => r.id < a || r.id > z || (keep && r.kind === 'chat' && r.data && r.data.sms));
              await set(['rp', 'logHide', String(a)], null);
              toast(`로그 ${n || 0}줄을 지웠다`);
            } catch (e) {
              toast('지우지 못했다: ' + e.message + ' — supabase/patch_2026-11-06_로그구역.sql 을 SQL Editor 에서 실행해야 한다');
              return;
            }
          }
          closeModal();
          renderLog(true);
          openClearLog();
        })
    );
  }
  function openClearLog() {
    if (ST.role !== 'gm') return;
    const cut = +(ST.state.rp || {}).logClearAt || 0;
    const m = openModal(`<div class="mhead"><h2>로그 비우기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="row" style="align-items:flex-start;gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><div class="sec">화면 비우기</div><p class="small muted">모두의 채팅 창에서 지금까지의 로그를 숨긴다. 기록은 남아서 「💾 로그」로 받을 수 있고, 되돌릴 수 있다. </p><label class="small"><input type="checkbox" id="lc_vsms"> 휴대폰 문자도 비우기</label><div class="row" style="margin-top:6px"><button class="btn pri" id="lc_view">화면 비우기</button>${cut || +(ST.state.rp || {}).smsClearAt ? '<button class="btn ghost" id="lc_undo">다시 보이기</button>' : ''}</div></div>
  <div style="flex:1;min-width:240px"><div class="sec">완전히 지우기</div><p class="small muted">서버에서 로그를 지운다. <b>되돌릴 수 없다.</b> 먼저 로그를 저장해 두길.</p><label class="small"><input type="checkbox" id="lc_smsdel"> 휴대폰 문자도 같이 지우기</label><div class="row" style="margin-top:6px"><button class="btn" id="lc_save">💾 먼저 저장</button><button class="btn danger" id="lc_hard">완전히 지우기</button></div></div></div>${secListHTML()}`);
    secListBind(m);
    $('#lc_view', m).onclick = async () => {
      const sm = $('#lc_vsms', m).checked;
      const ops = [[['rp', 'logClearAt'], ST.lastLogId || 0]];
      if (sm) ops.push([['rp', 'smsClearAt'], ST.lastLogId || 0]);
      await setMany(ops);
      closeModal();
      renderLog(true);
      try {
        window.OM_PHONE_UI && window.OM_PHONE_UI.refresh && window.OM_PHONE_UI.refresh();
      } catch (e) {}
      toast(sm ? '채팅 창과 휴대폰 문자를 비웠다 — 기록은 남아 있다' : '채팅 창을 비웠다 — 기록은 남아 있다');
    };
    const un = $('#lc_undo', m);
    if (un)
      un.onclick = async () => {
        await setMany([
          [['rp', 'logClearAt'], 0],
          [['rp', 'smsClearAt'], 0]
        ]);
        closeModal();
        renderLog(true);
        toast('지난 로그를 다시 보인다');
      };
    $('#lc_save', m).onclick = () => {
      closeModal();
      openSaveLog();
    };
    $('#lc_hard', m).onclick = async () => {
      if (!confirm('서버에서 로그를 완전히 지울까? 되돌릴 수 없다.')) return;
      const before = ST.lastLogId || 0;
      try {
        const keep = !$('#lc_smsdel', m).checked;
        const n = await DBS().logClear(ST.room, ST.secret, keep);
        sceneMarkDrop(0, before);
        ST.log = ST.log.filter(r => r.id > before || (keep && r.kind === 'chat' && r.data && r.data.sms));
        await set(['rp', 'logClearAt'], 0);
        closeModal();
        renderLog(true);
        toast(`로그 ${n || 0}줄을 지웠다`);
      } catch (e) {
        toast('지우지 못했다: ' + e.message + ' — supabase/schema.sql 을 다시 실행했는지 확인');
      }
    };
  }
  /* 10-26 망령: GM ↔ PL 은 권한만 바꾼다 — 다시 들어가지 않고(로그인 · 자리 없음 문제 없이) GM 비밀값을 쥔 채 role 만 seat 로, 고른 트레이너 자리에서 본다 */
  function asPlPick() {
    const b = B();
    const ro = (ST.state.roster || {}).trainers || {};
    const trs = Object.assign({}, ro, b.trainers || {});
    const seats = ST.state.seats || {};
    const ids = [...new Set(Object.keys(trs).concat(Object.keys(seats)))];
    const m =
      openModal(`<div class="mhead"><h2>PL 로 보기 — 누구 자리?</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><p class="small muted">권한만 PL 로 바뀐다. 그 ${sysBattle() ? '자리' : '트레이너'}의 PL 이 보는 화면 그대로 보고, 그 자리로 말하고 지시할 수 있다. 「GM 으로」를 누르면 바로 돌아온다.</p>
  <ul class="pick">${ids
    .map(id => {
      const t = trs[id] || {};
      const o = seats[id];
      return `<li><b>${esc(t.name || (o && o.name) || id)}</b>${t.side ? `<span class="badge ${t.side}">${t.side === 'left' ? '좌측' : '우측'}</span>` : ''}<span class="small muted">${o ? 'PL: ' + esc(o.name || '') : '빈 자리'}</span><span class="sp"></span><button class="btn sm pri" data-asp="${esc(id)}">이 자리로</button></li>`;
    })
    .join(
      ''
    )}<li><b>구경꾼</b><span class="small muted">자리 없이 보기만</span><span class="sp"></span><button class="btn sm" data-asp="">구경</button></li></ul>`);
    m.querySelectorAll('[data-asp]').forEach(
      bt =>
        (bt.onclick = () => {
          closeModal();
          asPlSet(bt.dataset.asp);
        })
    );
  }
  function asPlSet(seat) {
    if (!ST.asPlGm) ST.asPlGm = { secret: ST.secret, gmNick: ST.gmNick };
    ST.role = seat ? 'seat' : null;
    ST.seat = seat || '';
    const t = seat ? ((ST.state.roster || {}).trainers || {})[seat] || (B().trainers || {})[seat] || (ST.state.seats || {})[seat] || {} : {};
    ST.name = t.name || seat || '구경';
    ST.canGm = true;
    try {
      sessionStorage.setItem('om_aspl_' + ST.room, JSON.stringify({ seat }));
    } catch (e) {}
    if (seat) LS.set('om_aspl_keep_' + ST.room, { seat });
    /* 11-07: 다음에 이 방에 들어올 때도 이 자리로 (구경은 남기지 않음) */ if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.resetLocal)
      window.OM_BATTLE_UI.resetLocal();
    renderRoom();
    toast(seat ? `PL 권한 · ${ST.name} 자리로 본다` : 'PL 권한 · 구경');
  }
  function asGmBack() {
    const g = ST.asPlGm;
    if (!g) return;
    ST.role = 'gm';
    ST.secret = g.secret;
    ST.gmNick = g.gmNick;
    ST.seat = '';
    ST.name = 'GM';
    ST.asPlGm = null;
    try {
      sessionStorage.removeItem('om_aspl_' + ST.room);
      localStorage.removeItem('om_aspl_keep_' + ST.room);
    } catch (e) {}
    if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.resetLocal) window.OM_BATTLE_UI.resetLocal();
    renderRoom();
    toast('GM 권한으로 돌아왔다');
  }
  /* 자리 고르기 창 위 안내 — 시노비 방은 닌자 자리 */
  const seatHow = () =>
    sgRoom()
      ? '이름을 적고 닌자 자리에 앉으면 된다. GM 이 불러온 닌자 말고도, 세션 노트 시노비 캠페인에 만든 내 닌자 시트(「세션 노트 닌자」 칸)에 앉으면 그 시트를 바로 불러온다.'
      : ((ST.state || {}).rp || {}).sys === 'mkh'
        ? '이름을 적고 내 조사자 자리에 앉으면 된다. 조사자는 이어 둔 세션 노트(아컴호러 캠페인)의 조사자 시트에서 탁자를 펼 때 불러온다.'
        : '이름을 적고 앉으면 된다. 앉은 뒤 시트 탭에서 「내 파티 불러오기」로 제작기의 트레이너를 가져온다. GM 이 먼저 불러온 트레이너가 있으면 그 자리에 바로 앉을 수도 있다.';
  /* 12-13 망령 「시노비 시험에 PL 들이 링크로 접속하면 자리 앉을 수 있게」: 아직 자리가 없는 사람에게 방에 안 불러온 세션 노트 닌자(PC 시트)도 자리로 띄운다(sg_room seatNinjas).
    앉으면 앉은 자리의 비밀값으로 그 닌자 칸을 쓴다(sgLoadSeat) — GM 이 「닌자 불러오기」를 먼저 누르지 않아도 된다 */
  async function addSgSeats(m, sitAt) {
    let L = [];
    try {
      L = await (await ensure('sg')).seatNinjas();
    } catch (e) {
      return;
    }
    const seats = ST.state.seats || {};
    L = L.filter(x => !seats[x.id]);
    if (!L.length || !document.body.contains(m)) return;
    const tile = x =>
      `<div class="sgt seatt" data-q="${esc(x.name)}"><i style="${x.image ? `background-image:url('${cssu(x.image)}')` : ''}">${x.image ? '' : esc(String(x.name).slice(0, 1))}</i><span class="seatw"><span class="sgn">${esc(x.name)}</span><small>세션 노트 닌자 · 앉으면 불러와요</small></span><span class="seatact"><button class="btn xs pri" data-seat="${esc(x.id)}" data-sgload="1">앉기</button></span></div>`;
    const card = `<div class="sgc"><div class="sgh"><span class="sgi">📜</span><b style="flex:1">세션 노트 닌자</b><small class="seatn">${L.length}</small></div><div class="sgl">${L.map(tile).join('')}</div></div>`;
    let bd = $('#stb', m);
    if (!bd) {
      const em = $('.empty', m);
      if (em) em.outerHTML = '<div class="sgboard seatbd" id="stb"></div>';
      bd = $('#stb', m);
    }
    if (!bd) return;
    bd.insertAdjacentHTML('beforeend', card);
    bd.querySelectorAll('[data-sgload]').forEach(bt => (bt.onclick = () => sitAt(bt)));
  }
  async function sgLoadSeat(id, secret) {
    try {
      const ent = await (await ensure('sg')).ninjaEntry(id);
      if (ent) await DBS().setState(ST.room, secret, ['battle', 'trainers', id], ent);
    } catch (e) {
      toast('닌자를 불러오지 못했다: ' + e.message + ' — GM 에게 「닌자 불러오기」를 부탁하자');
    }
  }
  /* 12-15 망령 「웹툴에서도 전체적으로 ui 개선」: 자리 고르기 창 — 긴 안내는 「앉는 법」 접기(아직 자리가 없는 PL 은 펼쳐서), 자리는 넓은 칸에 초상 크게(css .seatbd) */
  function openSeatPicker() {
    const b = B();
    const ro = (ST.state.roster || {}).trainers || {};
    const trs = Object.assign({}, ro, b.trainers || {});
    const seats = ST.state.seats || {};
    const ids = Object.keys(trs);
    const free = Object.keys(seats).filter(id => !trs[id]);
    /* 11-07 망령 「한 플레이어가 파티 여러 개를 쓰기도 하니, 자기가 가진 자리를 쉽게 옮길 수 있어야」: 계정으로 앉은 PL 은 빈 자리로 스스로 옮긴다
    (서버 om_claim_seat 가 계정의 om_members.seat 를 새 자리로 바꾼다 = 예전 자리는 저절로 빈다). 링크 비밀값으로 앉은 자리는 서버가 자리마다 비밀값을 따로 쥐어서 옮기지 못한다 → GM 이 비워 준다 */
    const isPl = ST.role === 'seat' && !ST.asPlGm,
      canMove = isPl && String(ST.secret || '').startsWith('u:');
    const myX = id => !!ST.seat && id.startsWith(ST.seat + '~');
    /* 11-08 자리 더 앉기: 내 자리 전부(own) — 지금 자리 말고도 앉아 있는 자리는 「이 자리로」 · 「일어나기」, 빈 자리는 「＋ 더 앉기」 */
    const multi = canMove && Array.isArray(ST.mySeats);
    const own = new Set(multi ? ST.mySeats : []);
    if (isPl && ST.seat) own.add(ST.seat);
    const myOwn = id => isPl && own.has(id) && id !== ST.seat; /* 「추가 파티로 함께 불러오기」 트레이너(X~2 …) = 이미 내 자리 것 */
    /* 11-07 23:23 망령 「자리도 초상 뜨게 · 화자 정리처럼 폴더로」: 칸 = 내 자리 · 앉은 자리 · 빈 자리 · 야생 · 파티 없는 자리. 칸 머리를 누르면 접힘(이 브라우저 · 방마다, 야생은 처음부터 접힘) */
    const stKey = 'om_seatfold_' + ST.room;
    const FOLD = LS.get(stKey, {});
    const isWild = t => !!(t && (t.wild || /^야생\s*[·・]/.test(String(t.name || ''))));
    const monImg = id => {
      const L = [...Object.values((ST.state.roster || {}).mons || {}), ...Object.values((ST.state.battle || {}).mons || {})];
      const x = L.find(q => q && q.tid === id && q.image);
      return x ? x.image : '';
    }; /* 트레이너 그림이 없으면(야생 등) 그 첫 포켓몬 */
    const img = (t, o, id) => {
      let v = '';
      try {
        v = portraitOf((t && t.name) || (o && o.name) || '', (t && (t.image || t.img)) || '') || '';
      } catch (e) {
        v = (t && t.image) || '';
      }
      return v || monImg(id);
    };
    const tile = (id, isFree) => {
      const t = trs[id] || {};
      const o = seats[id];
      const mine = ST.seat === id;
      const nm = isFree ? (o && o.name) || id : t.name || id;
      const im = isFree ? '' : img(t, o, id);
      const st = isFree
        ? mine
          ? '내 자리 · 아직 파티 없음'
          : myOwn(id)
            ? '내 자리 · 아직 파티 없음'
            : '아직 파티 없음'
        : myOwn(id)
          ? '내 자리 · 쉬는 중'
          : o
            ? mine
              ? own.size > 1
                ? '내 자리 · 지금'
                : '내 자리'
              : '앉은 사람: ' + esc(o.name)
            : isPl && myX(id)
              ? '내 추가 파티'
              : '빈 자리';
      const ownAct = myOwn(id)
        ? `<button class="btn xs pri" data-use="${id}">이 자리로</button><button class="btn xs ghost" data-leave="${id}">일어나기</button>`
        : mine && own.size > 1
          ? `<span class="badge seat">나</span><button class="btn xs ghost" data-leave="${id}">일어나기</button>`
          : '';
      const act = ownAct
        ? ownAct + (ST.role === 'gm' && o ? `<button class="btn xs ghost danger" data-free="${id}">비우기</button>` : '')
        : isFree
          ? `${mine ? '<span class="badge seat">나</span>' : ''}${ST.role === 'gm' ? `<button class="btn xs ghost danger" data-free="${id}">비우기</button>` : ''}`
          : `${mine ? '<span class="badge seat">나</span>' : o ? '' : isPl ? (canMove && !myX(id) ? `<button class="btn xs pri" data-move="${id}" title="지금 자리를 비우고 여기로 옮긴다">${multi ? '옮기기' : '여기로 옮기기'}</button>${multi ? `<button class="btn xs" data-more="${id}" title="지금 자리는 그대로 두고 이 자리에도 앉는다">＋ 앉기</button>` : ''}` : '') : `<button class="btn xs pri" data-seat="${id}">앉기</button>`}${ST.role === 'gm' && o ? `<button class="btn xs ghost danger" data-free="${id}">비우기</button>` : ''}`;
      return `<div class="sgt seatt${mine ? ' sel' : ''}" data-q="${esc(nm + ' ' + ((o && o.name) || ''))}">${ST.role === 'gm' && o ? `<input type="checkbox" class="fsel" data-fsel="${id}"${isFree ? ' data-nop="1"' : ''} title="여러 자리 한 번에 비우기">` : ''}<i style="${im ? `background-image:url('${cssu(im)}')` : ''}">${
        im
          ? ''
          : esc(
              String(nm)
                .replace(/^야생\s*[·・]\s*/, '')
                .slice(0, 1)
            )
      }</i><span class="seatw"><span class="sgn">${esc(nm)}${t.side && !isFree ? ` <span class="badge ${t.side}">${t.side === 'left' ? '좌측' : '우측'}</span>` : ''}</span><small>${st}</small></span><span class="seatact">${act}</span></div>`;
    };
    const gIds = f => ids.filter(f);
    const stGroups = [
      {
        id: 'mine',
        name: '내 자리',
        ico: '🪑',
        L: [
          ...gIds(id => ST.seat === id || (isPl && (myX(id) || own.has(id)))).map(id => [id, 0]),
          ...free.filter(id => ST.seat === id || myOwn(id)).map(id => [id, 1])
        ]
      },
      { id: 'on', name: '앉은 자리', ico: '👤', L: gIds(id => seats[id] && ST.seat !== id && !myOwn(id) && !isWild(trs[id])).map(id => [id, 0]) },
      {
        id: 'open',
        name: '빈 자리',
        ico: '◌',
        L: gIds(id => !seats[id] && ST.seat !== id && !(isPl && myX(id)) && !isWild(trs[id])).map(id => [id, 0])
      },
      { id: 'wild', name: '야생', ico: '🌿', L: gIds(id => isWild(trs[id]) && ST.seat !== id).map(id => [id, 0]), fold: 1 },
      { id: 'nop', name: '파티 없는 자리', ico: '·', L: free.filter(id => ST.seat !== id && !myOwn(id)).map(id => [id, 1]) }
    ].filter(g => g.L.length);
    const stCard = g => {
      const cl = FOLD[g.id] != null ? !!FOLD[g.id] : !!g.fold;
      return `<div class="sgc${cl ? ' cl' : ''}"><div class="sgh" data-stg="${g.id}" style="cursor:pointer" title="눌러서 접기 / 펼치기"><span class="sgi">${g.ico}</span><b style="flex:1">${g.name}</b><small class="seatn">${g.L.length}</small><small>${cl ? '▸' : '▾'}</small></div><div class="sgl">${g.L.map(([id, f]) => tile(id, f)).join('')}</div></div>`;
    };
    const m =
      openModal(`<div class="mhead"><h2>${isPl ? '자리 옮기기' : '자리 고르기'}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <details class="seathelp"${ST.seat || ST.role === 'gm' ? '' : ' open'}><summary>앉는 법 · 자리 기억</summary><p class="small muted">${seatHow()} 한 번 앉은 자리는 로그인했으면 계정에(어느 기기에서든 같은 자리), 아니면 이 브라우저에 기억되고, 남이 앉을 수 없다 (${canMove ? '로그인한 계정은 아래 「여기로 옮기기」로 스스로 옮긴다' : '로그인한 계정은 스스로 옮길 수 있고, 아니면 GM 이 비워 준다'}).</p></details>
  ${multi ? `<p class="small"><b>한 사람이 여러 자리에 앉을 수 있다</b> — 빈 자리의 「＋ 앉기」로 앉아 있던 자리는 그대로 두고 더 앉는다. 말하기 · 지시는 지금 쓰는 자리(「나」)로 하고, 내 다른 자리는 「이 자리로」로 바꾼다.${own.size > 1 ? ` 지금 내 자리 ${own.size}개.` : ''}</p>` : ''}
  ${isPl && !canMove ? '<p class="small" style="color:var(--red2)">이 자리는 로그인 없이(링크 비밀값으로) 앉은 자리라 스스로 옮기지 못한다 — 로그인하고 다시 앉거나 GM 에게 비워 달라고 하자.</p>' : ''}
  <div class="row" style="margin-bottom:8px"><label>내 이름</label><input type="text" id="seatName" value="${esc(ST.name && ST.name !== 'GM' ? ST.name : '')}" placeholder="플레이어 이름" style="flex:1">${ST.role === 'seat' ? (canMove ? '<button class="btn" data-move="new" title="지금 자리를 비우고 파티 없는 새 자리에 앉는다">새 자리로 옮기기</button>' + (multi ? '<button class="btn" data-more="new" title="지금 자리는 그대로 두고 파티 없는 새 자리에도 앉는다">＋ 새 자리 더 앉기</button>' : '') : '') : '<button class="btn pri" data-seat="new">새 자리에 앉기</button>'}</div>
  ${ST.role === 'gm' && Object.keys(seats).length ? `<div class="row fbulk"><button class="btn sm ghost" id="fAll">모두 선택</button>${free.length ? `<button class="btn sm ghost" id="fNop">파티 없는 자리만 (${free.length})</button>` : ''}<button class="btn sm ghost" id="fNone">선택 해제</button><span class="sp"></span><button class="btn sm danger" id="fGo" disabled>선택한 자리 비우기</button></div>` : ''}
  <div class="sgtool" style="margin:6px 0"><input type="search" id="stq" placeholder="이름 · 앉은 사람으로 찾기" style="width:220px"></div>
  ${ids.length || free.length ? `<div class="sgboard seatbd" id="stb">${stGroups.map(g => stCard(g)).join('')}</div>` : '<div class="empty">아직 아무도 없다. 이름을 적고 「새 자리에 앉기」.</div>'}`);
    /* 자리 칸 접기 (이 브라우저 · 방마다) · 찾기 */
    m.querySelectorAll('[data-stg]').forEach(
      h =>
        (h.onclick = e => {
          if (e.target.closest('button,input')) return;
          const id = h.dataset.stg;
          const c = h.closest('.sgc');
          const cl = !c.classList.contains('cl');
          c.classList.toggle('cl', cl);
          const F = Object.assign({}, LS.get(stKey, {}));
          F[id] = cl ? 1 : 0;
          LS.set(stKey, F);
        })
    );
    {
      const q = $('#stq', m);
      if (q)
        q.oninput = () => {
          const v = q.value.trim().toLowerCase();
          m.querySelectorAll('.seatt').forEach(t => {
            t.style.display =
              !v ||
              String(t.dataset.q || '')
                .toLowerCase()
                .includes(v)
                ? ''
                : 'none';
          });
          m.querySelectorAll('.seatbd .sgc').forEach(c => {
            const n = [...c.querySelectorAll('.seatt')].filter(t => t.style.display !== 'none').length;
            if (v) c.classList.remove('cl');
            c.style.display = v && !n ? 'none' : '';
            const k = c.querySelector('.seatn');
            if (k) k.textContent = n;
          });
        };
    }
    const sitAt = async bt => {
      const name = $('#seatName', m).value.trim();
      if (!name) return toast('이름을 적어 줘');
      LS.set('om_name_' + ST.room, name);
      const info = LS.get('om_seat_' + ST.room, null);
      const tok = !params().pl && ACCT.tok();
      const secret = tok ? 'u:' + tok : (info && info.secret) || rnd(24);
      const seatId = bt.dataset.seat === 'new' ? 'p' + rnd(8).toLowerCase() : bt.dataset.seat;
      bt.dataset.seat = seatId;
      try {
        const ok = await DBS().claimSeat(ST.room, seatId, secret, name);
        if (!ok) return toast('누군가 먼저 앉은 자리다');
        if (!tok) LS.set('om_seat_' + ST.room, { seat: bt.dataset.seat, secret, name });
        if (bt.dataset.sgload) await sgLoadSeat(seatId, secret);
        closeModal();
        route();
      } catch (e) {
        toast('앉지 못했다: ' + e.message);
      }
    };
    m.querySelectorAll('[data-seat]').forEach(bt => (bt.onclick = () => sitAt(bt)));
    if (sgRoom() && !ST.role) addSgSeats(m, sitAt);
    m.querySelectorAll('[data-free]').forEach(
      bt =>
        (bt.onclick = async () => {
          try {
            await DBS().claimSeat(ST.room, bt.dataset.free, ST.secret, null);
            closeModal();
            toast('자리를 비웠다');
          } catch (e) {
            toast(e.message);
          }
        })
    );
    /* 자리 옮기기 (계정 PL): 예전 자리 표시(seats/<예전>)를 먼저 지우고(내 자리일 때만 쓸 수 있으니) → 새 자리에 앉는다. 실패하면 예전 자리에 다시 앉는다 */
    m.querySelectorAll('[data-move]').forEach(
      bt =>
        (bt.onclick = async () => {
          const name = $('#seatName', m).value.trim() || ST.name || '';
          if (!name) return toast('이름을 적어 줘');
          const old = ST.seat,
            to = bt.dataset.move === 'new' ? 'p' + rnd(8).toLowerCase() : bt.dataset.move;
          if (!old || to === old) return;
          const toName = bt.dataset.move === 'new' ? '새 자리' : `「${(trs[to] || {}).name || to}」`,
            oldName = (trs[old] || {}).name || (seats[old] || {}).name || old;
          const ext = ids.filter(myX).map(id => (trs[id] || {}).name || id);
          if (
            !confirm(
              `${toName}(으)로 옮길까?\n\n지금 자리 「${oldName}」는 빈 자리가 되고, 그 트레이너 · 파티${ext.length ? ` · 추가 파티 ${ext.length}개(${ext.join(', ')})` : ''}는 그 자리에 그대로 남는다. 다시 돌아오려면 그 자리에서 「여기로 옮기기」.`
            )
          )
            return;
          bt.disabled = true;
          try {
            try {
              await DBS().setState(ST.room, ST.secret, ['seats', old], null);
            } catch (e) {}
            const ok = await DBS().claimSeat(ST.room, to, ST.secret, name);
            if (!ok) {
              try {
                await DBS().claimSeat(ST.room, old, ST.secret, name);
              } catch (e) {}
              bt.disabled = false;
              return toast('누군가 먼저 앉은 자리다');
            }
            LS.set('om_name_' + ST.room, name);
            closeModal();
            toast(`${toName}(으)로 옮겼다`);
            route();
          } catch (e) {
            try {
              await DBS().claimSeat(ST.room, old, ST.secret, name);
            } catch (e2) {}
            bt.disabled = false;
            toast('옮기지 못했다: ' + e.message);
          }
        })
    );
    /* 11-08 자리 더 앉기 · 내 자리 바꾸기 · 한 자리에서 일어나기 (계정 PL) */
    const seatName = id => (trs[id] || {}).name || (seats[id] || {}).name || id;
    m.querySelectorAll('[data-more]').forEach(
      bt =>
        (bt.onclick = async () => {
          const name = $('#seatName', m).value.trim() || ST.name || '';
          if (!name) return toast('이름을 적어 줘');
          const to = bt.dataset.more === 'new' ? 'p' + rnd(8).toLowerCase() : bt.dataset.more;
          bt.disabled = true;
          try {
            const ok = await DBS().claimMore(ST.room, to, ST.secret, name);
            if (!ok) {
              bt.disabled = false;
              return toast('누군가 먼저 앉은 자리다');
            }
            LS.set('om_name_' + ST.room, name);
            closeModal();
            toast(`${bt.dataset.more === 'new' ? '새 자리' : `「${seatName(to)}」`}에도 앉았다 — 앉아 있던 자리도 그대로 (자리 단추에서 바꾼다)`);
            route();
          } catch (e) {
            bt.disabled = false;
            toast('앉지 못했다: ' + e.message);
          }
        })
    );
    m.querySelectorAll('[data-use]').forEach(
      bt =>
        (bt.onclick = async () => {
          bt.disabled = true;
          try {
            await DBS().seatUse(ST.room, ST.secret, bt.dataset.use);
            closeModal();
            toast(`「${seatName(bt.dataset.use)}」 자리로 바꿨다`);
            route();
          } catch (e) {
            bt.disabled = false;
            toast('바꾸지 못했다: ' + e.message);
          }
        })
    );
    m.querySelectorAll('[data-leave]').forEach(
      bt =>
        (bt.onclick = async () => {
          const id = bt.dataset.leave;
          if (
            !confirm(
              `「${seatName(id)}」 자리에서 일어날까?\n\n그 트레이너 · 파티는 그 자리에 그대로 남고, 빈 자리가 된다.${id === ST.seat ? ' 지금 쓰는 자리라 남은 내 자리로 바뀐다.' : ''}`
            )
          )
            return;
          bt.disabled = true;
          try {
            await DBS().seatLeave(ST.room, ST.secret, id);
            closeModal();
            toast(`「${seatName(id)}」 자리에서 일어났다`);
            route();
          } catch (e) {
            bt.disabled = false;
            toast('일어나지 못했다: ' + e.message);
          }
        })
    );
    /* 여러 자리 한 번에 비우기 (GM) */
    const fs = () => [...m.querySelectorAll('[data-fsel]')],
      fGo = $('#fGo', m);
    const fUpd = () => {
      if (!fGo) return;
      const n = fs().filter(x => x.checked).length;
      fGo.disabled = !n;
      fGo.textContent = n ? `선택한 자리 비우기 (${n})` : '선택한 자리 비우기';
    };
    fs().forEach(x => (x.onchange = fUpd));
    const fSet = f => {
      fs().forEach(x => (x.checked = f(x)));
      fUpd();
    };
    if ($('#fAll', m)) $('#fAll', m).onclick = () => fSet(() => true);
    if ($('#fNop', m)) $('#fNop', m).onclick = () => fSet(x => !!x.dataset.nop);
    if ($('#fNone', m)) $('#fNone', m).onclick = () => fSet(() => false);
    if (fGo)
      fGo.onclick = async () => {
        const sel = fs()
          .filter(x => x.checked)
          .map(x => x.dataset.fsel);
        if (!sel.length) return;
        if (!confirm(`자리 ${sel.length}개를 비울까? 앉아 있던 사람은 다시 자리를 골라야 한다 (트레이너 · 파티는 그대로).`)) return;
        fGo.disabled = true;
        let ok = 0,
          bad = '';
        for (const id of sel) {
          fGo.textContent = `비우는 중… ${ok}/${sel.length}`;
          try {
            await DBS().claimSeat(ST.room, id, ST.secret, null);
            ok++;
            if (ST.state.seats) delete ST.state.seats[id];
          } catch (e) {
            bad = e.message;
          }
        }
        toast(bad ? `${ok}개 비움 · 실패: ${bad}` : `자리 ${ok}개를 비웠다`);
        openSeatPicker();
      };
  }

  const PCT_LABELS = ['드물게', '저확률', '중확률', '고확률'];
  function pctBase(l) {
    const F = window.OM_FX;
    return F && F.percentBase ? Math.round(F.percentBase(l)) : { 드물게: 10, 저확률: 30, 중확률: 50, 고확률: 60 }[l] || 100;
  }
  /* 설정 창: 「내 설정」(OM_PREFS — 소리·알림·글자·이미지·단축키, 이 기기에서만) · 「방 설정」(GM — 방 이름·배틀·확률·자리) */
  let SET_TAB = 'me';
  function openRoomSettings(tab) {
    const r = ST.roomRow;
    const isGm = ST.role === 'gm';
    if (typeof tab === 'string') SET_TAB = tab;
    if (!isGm) SET_TAB = 'me';
    const rp = ST.state.rp || {};
    const card = (ic, ttl, body, sub) =>
      `<section class="pf-card"><header><i>${ic}</i><b>${ttl}</b>${sub ? `<small>${sub}</small>` : ''}</header>${body}</section>`;
    const sw = (id, on, label, sub) =>
      `<label class="pf-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    const room = isGm
      ? `<div class="pf">
  ${card('🏠', '방', `<div class="pf-sel"><span class="pf-lb">방 이름</span><input type="text" id="rn" value="${esc(r.name)}"><button class="btn xs pri" id="rnSave">저장</button></div><div class="pf-note">방 id <span class="mono">${esc(r.id)}</span></div><div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><button class="btn xs" id="copyLink2" title="플레이어에게 줄 방 링크">플레이어 링크 복사</button>${String(ST.secret).startsWith('u:') ? '' : '<button class="btn xs" id="copyGm2" title="이 링크를 가진 사람은 누구나 GM — 남에게 주지 말 것">GM 링크 복사</button>'}</div>${String(ST.secret).startsWith('u:') ? '<div class="pf-note">계정으로 들어온 GM 은 GM 링크가 없다 — 다른 기기에서도 로그인하면 GM.</div>' : ''}`)}
  ${(() => {
    const ct = rp.ctimer || {};
    return card(
      '⏱',
      '커뮤 씬',
      `<div class="pf-note" style="margin:0 0 6px">커뮤 장면 타이머(체스 시계) — 씬 하나에 몇 분을 줄지 · 플레이어가 자기 씬을 열고 닫을 수 있게. 흐르는 시계 · ±1분 · 씬 시작은 무대 위 「⏱ 타이머」 창에서.</div>
   <div class="pf-sel"><span class="pf-lb">기본 씬 시간</span><input type="number" class="n" id="ctBaseR" min="1" max="600" step="1" value="${+ct.base || 30}" style="width:70px"><em>분</em><button class="btn xs pri" id="ctBaseSave">저장</button><button class="btn xs" id="ctFillR" title="모든 자리의 남은 시간을 이 시간으로 새로 채운다">모두 채우기</button></div>
   ${sw('ctOn', !!ct.on, '장면 타이머 화면에 띄우기', '채팅창 위에 모두의 남은 시간 · 아래 내 줄에 내 시간이 뜬다')}
   ${sw('ctFresh', !!ct.fresh, '씬마다 기본 시간으로 새로', '켜면 씬을 열 때마다 그 사람 시간을 기본 시간으로 다시 채운다. 끄면 체스 시계처럼 남은 시간을 다음 씬에 이어 쓴다')}
   ${sw('ctPl', ct.pl !== false, '플레이어도 씬 오픈 · 씬 종료', '플레이어 내 줄에 「▶ 씬 오픈」 · 「■ 씬 종료」 — 타이머가 켜져 있으면 공지([씬 오픈] · [씬 종료])와 자기 시계가 같이 움직인다(GM 화면이 열려 있어야 된다). 타이머가 꺼져 있으면 GM 없이 바로 여닫는다 — 개인플용')}
   <div class="row" style="margin-top:6px"><button class="btn xs" id="ctOpenR">⏱ 타이머 창 열기</button></div>`
    );
  })()}
  ${(() => {
    const own = rp.seatOwn === true,
      run = !own && rp.plBattle !== false;
    return card(
      '⚔',
      '배틀',
      `<div class="pf-note" style="margin:0 0 6px">플레이어가 배틀에서 어디까지 누를 수 있나 — 위 두 칸은 둘 중 하나만 켠다 (둘 다 끄면 배틀 올리기·진행은 GM 만, 플레이어는 자기 지시만 입력)</div>
   ${sw('plBattle', run, '① 플레이어도 배틀 진행 (모의전)', '플레이어도 파티 불러오기 · 시합 개시 · 턴 진행 · 필드를 누른다. GM 없이 플레이어끼리 붙을 때. 엿보기 · 강제 · 모두 공개는 GM 만')}
   ${sw('seatOwn', own, '② 플레이어는 자기 것만 (세션)', '플레이어는 자기 트레이너를 배틀에 올리고 자기 포켓몬 · 지시 · 스킬만 만진다. 턴 진행 · 필드 · 남의 HP 는 GM 이')}
   ${sw('gmHands', rp.gmHands === false, 'GM 불간섭 (GM 도 플레이어처럼)', '플레이어가 배틀에 올린 트레이너의 지시 · 준비 · HP · 랭크 · 상태는 그 플레이어만. GM 이 직접 불러온 파티와 NPC 는 GM 이 그대로 지시하고 턴도 진행한다 (자동 처리는 그대로)')}
   ${sw('gmReadyEdit', rp.gmReadyEdit === true, 'GM 은 준비 완료 뒤에도 지시 보충', '지시 준비 단계에서 GM 권한이면 준비 완료한 트레이너의 지시도 고쳐 「저장」할 수 있다 — 지시형 묘사 등 플레이어가 적은 지시를 GM 이 읽기 모자란 데를 채울 때. 배틀 탭 「PL 권한」 중에는 안 된다')}
   ${sw('slotRule', rp.slotFree !== true, '트레이너마다 필드 1칸 (태그 · 3+3)', '한 진영의 트레이너 수와 에리어 수가 같을 때(2명 더블 · 3명 트리플) 트레이너마다 자기 칸 하나만 쓴다 — 남의 칸에는 못 내고, 같은 편이 전멸해야 빈 칸에 낼 수 있다. 끄면 누구든 빈 칸에 낼 수 있다 (NPC 가 3+3 으로 나올 때 등)')}
   ${sw('sgRoom', rp.sys === 'sg', '시노비가미 방 (플롯 배틀)', '배틀 탭이 시노비가미 플롯 화면으로 바뀐다 — 왼쪽 생명력 패널 · 속도 칸 0~7 · 플롯을 몰래 내고 한꺼번에 공개. 닌자는 이어 둔 세션 노트의 닌자 시트에서 불러온다')}
   ${sw('mkhRoom', rp.sys === 'mkh', '아컴호러 방 (탁자)', '배틀 탭이 아컴호러 카드게임 탁자로 바뀐다 — 주요사건 · 주요목적 · 조우 덱 · 혼돈 주머니, 장소 카드와 길, 조사자 현황판과 매트. 조사자는 이어 둔 세션 노트(아컴호러 캠페인)의 조사자 시트에서 불러오고, 자리에 앉은 누구나 판을 만진다')}
   ${sw('noLead', rp.noLead === true, '통솔점 · 기술 소켓 없는 방', '이 방의 캠페인은 통솔점 · 기술 소켓 개념을 쓰지 않는다(몽환 세계 등) — 시트 탭의 통솔점 · 할인점 칸을 감추고, 이 방에서는 통솔점 · 기술점을 따지지 않는다')}`
    );
  })()}
  ${(() => {
    const sc = rp.standCrop || {};
    const bust = sc.mode === 'bust';
    return card(
      '🧍',
      '무대 스탠딩',
      `<div class="pf-sel"><span class="pf-lb">보이는 모양</span><select id="stCrop"><option value="">전신 (기본)</option><option value="bust" ${bust ? 'selected' : ''}>상반신 — 허리 위로 크게</option></select></div>
   <div class="pf-sel"><span class="pf-lb">허리 높이</span><input type="number" class="n" id="stWaist" min="30" max="80" step="1" value="${+sc.waist || 52}" style="width:70px"><em>%</em><button class="btn xs pri" id="stCropSave">저장</button></div>
   <div class="pf-note">상반신이면 스탠딩 그림 맨 위에서 이 % 까지(허리)를 무대 높이에 맞춰 키우고, 그 아래는 무대 밑으로 잘린다. 그림마다 허리 자리가 다르면 「표정 · 스탠딩 편집」의 허리 % 칸에서 그 그림만 따로 맞춘다. 초상 그림은 그대로.</div>`
    );
  })()}
  ${card('📟', '도감 이름', `<div class="pf-sel"><span class="pf-lb">해석 기능 이름</span><input type="text" id="dexNm" maxlength="20" placeholder="포켓몬 도감" value="${esc(rp.dexName || '')}"><button class="btn xs pri" id="dexNmSave">저장</button></div><div class="pf-note">이 방에서 『포켓몬 도감』이 보이는 이름 — 예: 데이터 애널라이저. 비우면 「포켓몬 도감」. 도감 단추 · 해석 창 · 해석 로그에 이 이름이 나온다 (포텐셜 글 · 판정은 그대로)</div>`)}
  ${card('💞', '유대 발동', `<div class="pf-sel"><span class="pf-lb">PVP 아닐 때</span><select id="bondMode"><option value="">자연스럽게 굴림 (확률대로)</option><option value="gm" ${rp.bondMode === 'gm' ? 'selected' : ''}>GM 이 정함 — 굴림 · 확정 발동 · 발동 안 함 · 행동 뒤로 미룸</option><option value="all" ${rp.bondMode === 'all' ? 'selected' : ''}>모든 빈사에 GM 에게 묻는다 — 쓰러짐 · 유대로 버팀 · 행동 뒤로 미룸</option></select></div><div class="pf-note">『사랑의 유대』 · 『영혼의 유대』처럼 「기술 대미지로 빈사가 되지 않는」 유대 포텐셜. 쓰러질 피해를 받을 때 정한다. 「모든 빈사에」는 유대가 없는 포켓몬도 기술 대미지로 쓰러질 때마다 GM 에게 묻는다. 「행동 뒤로 미룸」은 대미지를 그 포켓몬의 행동이 끝날 때(이미 행동했으면 턴 종료 시) 받는다. PVP 를 켠 배틀은 늘 확률대로 굴리고 시합 중 한 번만 버틴다.</div>`)}
  ${card(
    '🎲',
    '확률 표식',
    `<div class="pf-pct">${PCT_LABELS.map(l => {
      const base = pctBase(l);
      const cur = (rp.pct || {})[l];
      return `<label><span>${l}</span><input type="number" min="0" max="100" step="1" data-pct="${l}" value="${cur != null && cur !== '' ? esc(String(cur)) : ''}" placeholder="${base}"><em>%</em></label>`;
    }).join('')}</div>
   <div class="row" style="margin-top:8px"><button class="btn xs pri" id="pctSave">저장</button><button class="btn xs ghost" id="pctReset">기본값으로</button></div><div class="pf-note">효과 글의 「드물게·저확률·중확률·고확률」 판정 %. 비운 칸은 흐린 기본값. 이 방에만.</div>`
  )}
  ${card('🔗', 'DB · 설정 · BGM 목록 따라가기', `<div id="folBox" class="pf-note">확인 중…</div><div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><input type="text" id="folRoom" placeholder="주 방 id (예: 56e191e857)" style="width:170px"><button class="btn xs" id="folSet">이 방을 따라가기</button><button class="btn xs ghost" id="folOff">끄기</button><button class="btn xs ghost" id="folAuto">노트 잇기대로</button><button class="btn xs pri" id="folNow">지금 맞추기</button></div><div class="pf-note">따라가면 GM 화면이 들어올 때 · 2분마다 주 방의 DB(레디메이드 · 특성 · 포텐셜 · 소지품 · 기술 · 상태 수정)와 방 규칙(배틀 · 확률 · 유대 · 스탠딩 자르기) · BGM 목록(더한 곡 · 지운 것 · 곡 손질 · 방 효과음)을 그대로 받는다. 이 방에서 DB 나 곡 목록을 고쳐도 주 방 것으로 돌아가니 고칠 땐 주 방에서. 배틀 · 채팅 · 자리 · 시트 · 무대는 각 방 따로.</div>`)}
  ${card('🪑', '자리', `<div class="row"><button class="btn sm" id="seatMgr">자리 관리</button></div>`)}
  ${card('🔐', '입장', `${sw('acctOnly', !!(r.settings || {}).accountOnly, '계정 전용 방', '켜면 로그인해야 들어오고, 관리자가 PL 권한을 준 계정만 자리에 앉는다. 예전 방 링크 · GM 링크 · 기기에 기억된 자리는 안 먹힌다 (관리자는 언제나 GM)')}<div class="pf-note">GM · PL 권한은 로비의 「계정 관리」(관리자)에서 준다. 끈 방에서는 로그인한 누구나 들어와 자리에 앉을 수 있고, 앉으면 그 자리가 계정에 붙는다 (PL 권한이 저절로 생긴다).</div>`)}</div>`
      : '';
    const myUid = (ACCT.get() || {}).uid || '';
    const foldCard = myUid
      ? `<div class="pf">${card('🗂', '내 로비', sw('foldRoom', FOLD.has(myUid, r.id), '이 방을 내 로비에서 접어 두기', '로비의 「접어 둔 방」으로 내려간다. 방은 그대로이고 남에게도 그대로 보인다 — 이 기기의 내 계정에만 기억한다'))}</div>`
      : '';
    const m = openModal(`<div class="mhead"><h2>설정</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="pf-tabs"><button data-stab="me" class="${SET_TAB === 'me' ? 'on' : ''}"><span>내 설정</span></button>${isGm ? `<button data-stab="room" class="${SET_TAB === 'room' ? 'on' : ''}"><span>방 설정</span></button>${window.OM_BBS_UI && window.OM_BBS_UI.dcMount ? `<button data-stab="dc" class="${SET_TAB === 'dc' ? 'on' : ''}"><span>디스코드</span></button>` : ''}` : `<button class="ghost" id="seatMgr2"><span>자리 옮기기</span></button>`}</div>
  <div id="setBody" class="pf-host">${SET_TAB === 'room' && isGm ? room : SET_TAB === 'dc' && isGm ? '' : (window.OM_PREFS ? window.OM_PREFS.html() : '') + foldCard}</div>`);
    m.classList.add('setmodal');
    m.querySelectorAll('[data-stab]').forEach(
      b =>
        (b.onclick = () => {
          SET_TAB = b.dataset.stab;
          openRoomSettings();
        })
    );
    const s2 = $('#seatMgr2', m);
    if (s2)
      s2.onclick = () => {
        closeModal();
        openSeatPicker();
      };
    if (SET_TAB === 'me' || !isGm) {
      const host = $('#setBody', m);
      if (window.OM_PREFS) window.OM_PREFS.bind(host);
      const fold = $('#foldRoom', m);
      if (fold) fold.onchange = () => FOLD.set(myUid, r.id, fold.checked);
      return;
    }
    /* 11-02 망령 「디스코드 설정은 설정 → 방 설정 옆에」: 학교 게시판 · 시트 「한 장 요약 → 디코로」가 가는 곳 (js/bbs_ui.js dcMount) */
    if (SET_TAB === 'dc') {
      const host = $('#setBody', m);
      if (!window.OM_BBS_UI) {
        host.innerHTML = '<div class="small dim">불러오는 중…</div>';
        ensure('bbs')
          .then(() => {
            if (host.isConnected && window.OM_BBS_UI.dcMount) window.OM_BBS_UI.dcMount(host);
          })
          .catch(() => {});
        return;
      }
      if (window.OM_BBS_UI.dcMount) window.OM_BBS_UI.dcMount(host);
      return;
    }
    const pb = $('#plBattle', m),
      so = $('#seatOwn', m);
    /* ①·② 는 둘 중 하나만 — 하나가 켜져 있으면 다른 칸은 막아 둔다 */
    const lockPair = () => {
      if (!pb || !so) return;
      pb.disabled = so.checked;
      so.disabled = pb.checked;
      for (const x of [pb, so]) {
        const l = x.closest('.pf-sw');
        if (l) {
          l.classList.toggle('off', x.disabled);
          l.title = x.disabled ? '다른 쪽을 끄면 고를 수 있다' : '';
        }
      }
    };
    lockPair();
    if (pb)
      pb.onchange = async () => {
        lockPair();
        await set(['rp', 'plBattle'], pb.checked);
        if (pb.checked && rp.seatOwn) await set(['rp', 'seatOwn'], false);
        sysLog(pb.checked ? '방 설정: 플레이어도 배틀을 진행한다 (모의전)' : '방 설정: 배틀 진행은 GM 만');
        toast(pb.checked ? '플레이어도 배틀 진행' : '배틀 진행은 GM 만');
      };
    if (so)
      so.onchange = async () => {
        lockPair();
        await set(['rp', 'seatOwn'], so.checked);
        if (so.checked) await set(['rp', 'plBattle'], false);
        sysLog(so.checked ? '방 설정: 플레이어는 자기 것만 (턴 진행·필드는 GM)' : '방 설정: 「자기 것만」을 껐다');
        toast(so.checked ? '플레이어는 자기 것만' : '「자기 것만」 끔');
      };
    const ps = $('#pctSave', m);
    if (ps)
      ps.onclick = async () => {
        const o = {};
        let bad = '';
        m.querySelectorAll('[data-pct]').forEach(x => {
          const v = x.value.trim();
          if (v === '') return;
          const n = +v;
          if (!isFinite(n) || n < 0 || n > 100) {
            bad = x.dataset.pct;
            return;
          }
          o[x.dataset.pct] = Math.round(n);
        });
        if (bad) return toast(`「${bad}」 은 0~100 사이 숫자로 적어 줘`);
        const has = Object.keys(o).length;
        if (!(await set(['rp', 'pct'], has ? o : null))) return;
        sysLog('방 설정: 확률 — ' + PCT_LABELS.map(l => `${l} ${o[l] != null ? o[l] : pctBase(l)}%`).join(' · '));
        toast('확률을 저장했다');
      };
    const pr = $('#pctReset', m);
    if (pr)
      pr.onclick = async () => {
        if (!(await set(['rp', 'pct'], null))) return;
        m.querySelectorAll('[data-pct]').forEach(x => (x.value = ''));
        sysLog('방 설정: 확률을 기본값으로 — ' + PCT_LABELS.map(l => `${l} ${pctBase(l)}%`).join(' · '));
        toast('기본값으로 돌렸다');
      };
    const bm = $('#bondMode', m);
    if (bm)
      bm.onchange = async () => {
        await set(['rp', 'bondMode'], bm.value || null);
        sysLog(
          bm.value === 'all'
            ? '방 설정: 모든 빈사에 GM 에게 묻는다 — 쓰러짐 · 유대로 버팀 · 행동 뒤로 미룸 (PVP 아닐 때)'
            : bm.value
              ? '방 설정: 유대 발동은 GM 이 정한다 (PVP 아닐 때)'
              : '방 설정: 유대 발동은 확률대로 굴린다'
        );
        toast('유대 발동 설정을 바꿨다');
      }; /* 11-04 20:40 망령 */
    const nl = $('#noLead', m);
    if (nl)
      nl.onchange = async () => {
        await set(['rp', 'noLead'], nl.checked ? true : null);
        sysLog(nl.checked ? '방 설정: 이 방은 통솔점 · 기술 소켓을 쓰지 않는다' : '방 설정: 통솔점 · 기술 소켓을 다시 쓴다');
        toast(nl.checked ? '통솔점 · 기술 소켓 없는 방' : '통솔점 · 기술 소켓 다시 씀');
      }; /* 11-25 망령 「몽환 세계에 연동된 웹툴 방에서도 통솔점 검사를 끈다」 */
    const sr = $('#slotRule', m);
    if (sr)
      sr.onchange = async () => {
        await set(['rp', 'slotFree'], sr.checked ? null : true);
        sysLog(
          sr.checked
            ? '방 설정: 트레이너마다 필드 1칸 규칙을 켰다 (태그 · 3+3)'
            : '방 설정: 트레이너마다 필드 1칸 규칙을 껐다 — 누구든 빈 칸에 낼 수 있다'
        );
        toast(sr.checked ? '필드 1칸 규칙 켬' : '필드 1칸 규칙 끔');
      }; /* 11-24 망령 */
    const sgSw = $('#sgRoom', m);
    const mkhSw = $('#mkhRoom', m);
    if (sgSw)
      sgSw.onchange = async () => {
        await set(['rp', 'sys'], sgSw.checked ? 'sg' : null);
        if (mkhSw) mkhSw.checked = false;
        sysLog(sgSw.checked ? '방 설정: 시노비가미 방 — 배틀 탭이 플롯 화면으로 바뀐다' : '방 설정: 시노비가미 방을 껐다');
        toast(sgSw.checked ? '시노비가미 방 켬' : '시노비가미 방 끔');
      }; /* 12-01 망령 */
    if (mkhSw)
      mkhSw.onchange = async () => {
        await set(['rp', 'sys'], mkhSw.checked ? 'mkh' : null);
        if (sgSw) sgSw.checked = false;
        sysLog(mkhSw.checked ? '방 설정: 아컴호러 방 — 배틀 탭이 탁자로 바뀐다' : '방 설정: 아컴호러 방을 껐다');
        toast(mkhSw.checked ? '아컴호러 방 켬' : '아컴호러 방 끔');
      }; /* 12-09 망령 */
    const gh = $('#gmHands', m);
    if (gh)
      gh.onchange = async () => {
        await set(['rp', 'gmHands'], gh.checked ? false : null);
        sysLog(gh.checked ? '방 설정: GM 도 플레이어의 지시·상태를 건드리지 않는다' : '방 설정: 「GM 불간섭」을 껐다');
        toast(gh.checked ? 'GM 불간섭 켬' : 'GM 불간섭 끔');
      };
    const dn = $('#dexNmSave', m);
    if (dn)
      dn.onclick = async () => {
        const v = String($('#dexNm', m).value || '')
          .replace(/[『』「」]/g, '')
          .trim()
          .slice(0, 20);
        await set(['rp', 'dexName'], v || null);
        sysLog(v ? `방 설정: 해석 기능 이름 → 『${v}』` : '방 설정: 해석 기능 이름을 「포켓몬 도감」으로 되돌렸다');
        toast(v ? `『${v}』로 바꿨다` : '「포켓몬 도감」으로 되돌렸다');
        renderRoom();
      }; /* 11-30 망령 */
    const gre = $('#gmReadyEdit', m);
    if (gre)
      gre.onchange = async () => {
        await set(['rp', 'gmReadyEdit'], gre.checked ? true : null);
        sysLog(gre.checked ? '방 설정: GM 은 준비 완료한 지시도 고칠 수 있다' : '방 설정: 「GM 지시 보충」을 껐다');
        toast(gre.checked ? 'GM 지시 보충 켬' : 'GM 지시 보충 끔');
      }; /* 11-30 망령 */
    const ao = $('#acctOnly', m);
    if (ao)
      ao.onchange = async () => {
        if (
          ao.checked &&
          !String(ST.secret).startsWith('u:') &&
          !confirm(
            '지금 GM 링크(예전 방식)로 들어와 있다. 켜면 이 링크로는 GM 이 안 된다 — 관리자 계정이나 이 방 GM 권한이 있는 계정으로 다시 들어와야 한다. 켤까?'
          )
        ) {
          ao.checked = false;
          return;
        }
        const s = Object.assign({}, r.settings || {}, { accountOnly: ao.checked });
        try {
          await DBS().roomUpdate(ST.room, ST.secret, null, s);
          r.settings = s;
          sysLog(ao.checked ? '방 설정: 계정 전용 방 (로그인한 계정만)' : '방 설정: 「계정 전용」을 껐다');
          toast(ao.checked ? '계정 전용 방' : '예전 링크도 다시 된다');
        } catch (e) {
          ao.checked = !ao.checked;
          toast(e.message);
        }
      };
    /* 11-13 21:39 망령 「씬 오픈 · 씬 종료는 PL 도 · 방 설정 아래에 씬마다 기본 씬 몇 분 줄지」 (js/ctimer_ui.js) */
    {
      const CT = window.OM_CTIMER;
      const ctSet = async (k, v, msg) => {
        const T = Object.assign({ base: 30, bank: {} }, (ST.state.rp || {}).ctimer || {});
        T[k] = v;
        T.at = Date.now();
        if (await set(['rp', 'ctimer'], T)) {
          sysLog('방 설정: ' + msg);
          toast(msg);
        }
      };
      const bs = $('#ctBaseSave', m);
      if (bs)
        bs.onclick = () => {
          const v = Math.max(1, Math.min(600, Math.round(+$('#ctBaseR', m).value || 30)));
          ctSet('base', v, `기본 씬 시간 ${v}분`);
        };
      const fl = $('#ctFillR', m);
      if (fl)
        fl.onclick = async () => {
          const v = Math.max(1, Math.min(600, Math.round(+$('#ctBaseR', m).value || 30)));
          const cur = (ST.state.rp || {}).ctimer || {};
          if (cur.run && !confirm('지금 흐르는 씬이 있다. 모두 새로 채우고 멈출까?')) return;
          if (CT && CT.fill) {
            await CT.fill(v);
            toast(`모두 ${v}분으로 채웠다`);
          }
        };
      const on = $('#ctOn', m);
      if (on)
        on.onchange = async () => {
          if (CT && CT.setOn) await CT.setOn(on.checked);
        };
      const fr = $('#ctFresh', m);
      if (fr) fr.onchange = () => ctSet('fresh', fr.checked || null, fr.checked ? '씬마다 기본 시간으로 새로' : '남은 시간을 다음 씬에 이어 쓴다');
      const pl = $('#ctPl', m);
      if (pl) pl.onchange = () => ctSet('pl', pl.checked ? null : false, pl.checked ? '플레이어도 씬 오픈 · 씬 종료' : '씬 오픈 · 종료는 GM 만');
      const op = $('#ctOpenR', m);
      if (op)
        op.onclick = () => {
          closeModal();
          if (CT && CT.open) CT.open();
        };
    }
    const rs = $('#rnSave', m);
    if (rs)
      rs.onclick = async () => {
        try {
          await DBS().roomUpdate(ST.room, ST.secret, $('#rn', m).value.trim(), null);
          ST.roomRow.name = $('#rn', m).value.trim();
          remember(ST.room, ST.roomRow.name, ST.secret);
          closeModal();
          renderRoom();
        } catch (e) {
          toast(e.message);
        }
      };
    {
      const cs = $('#stCropSave', m),
        cm = $('#stCrop', m);
      const save = async () => {
        const mode = cm.value,
          w = Math.max(30, Math.min(80, Math.round(+$('#stWaist', m).value || 52)));
        if (!(await set(['rp', 'standCrop'], mode || w !== 52 ? { mode, waist: w } : null))) return;
        sysLog(`방 설정: 무대 스탠딩 — ${mode === 'bust' ? '상반신 (허리 ' + w + '%)' : '전신'}`);
        toast(mode === 'bust' ? '스탠딩을 상반신으로' : '스탠딩을 전신으로');
      };
      if (cs) cs.onclick = save;
      if (cm) cm.onchange = save;
    }
    /* 11-07 망령 「캠퍼스 2 는 늘 캠퍼스 1 이랑 같은 상태로」: 방 따라가기 (db_ui followOf · syncFrom) */
    {
      const D = window.OM_DB_UI,
        box = $('#folBox', m);
      const show = async () => {
        if (!box || !D || !D.followOf) return;
        const f = (ST.state.rp || {}).follow;
        const par = await D.followOf();
        let nm = par || '';
        if (par) {
          try {
            const r = await DBS().getRoom(par);
            nm = (r && r.name) || par;
          } catch (e) {}
        }
        box.innerHTML = par
          ? `이 방은 「<b>${esc(nm)}</b>」(${esc(par)})를 따라간다 — ${typeof f === 'string' ? '직접 정함' : '세션 노트 잇기(여러 방)에서 자동'}`
          : f === ''
            ? '따라가지 않음 (끔)'
            : '따라가지 않음 — 이 방이 주 방이거나 이어진 방이 없다';
      };
      show();
      const put = async v => {
        await set(['rp', 'follow'], v);
        show();
        if (v === false && D && D.bbsShare) D.bbsShare('');
        sysLog(
          v === null
            ? '방 설정: DB · 설정 따라가기 — 세션 노트 잇기대로'
            : v
              ? `방 설정: DB · 설정은 방 ${v} 를 따라간다`
              : '방 설정: DB · 설정 따라가기를 껐다'
        );
      };
      const fs = $('#folSet', m),
        fo = $('#folOff', m),
        fa = $('#folAuto', m),
        fn = $('#folNow', m),
        fr = $('#folRoom', m);
      if (fs)
        fs.onclick = async () => {
          const v = fr.value
            .trim()
            .replace(/^.*[#&]r=/, '')
            .replace(/[&#].*$/, '');
          if (!/^[a-z0-9]{6,20}$/i.test(v) || v === ST.room) return toast('주 방 id 를 적어 줘 (방 주소 #r= 뒤)');
          try {
            const r = await DBS().getRoom(v);
            if (!r) return toast('그런 방이 없다');
          } catch (e) {
            return toast('방을 못 읽었다');
          }
          await put(v);
        };
      if (fo) fo.onclick = () => put('');
      if (fa) fa.onclick = () => put(null);
      if (fn)
        fn.onclick = async () => {
          const par = D && D.followOf ? await D.followOf() : null;
          if (!par) return toast('따라가는 방이 없다');
          fn.disabled = true;
          try {
            await D.syncFrom(par);
            toast('주 방과 맞췄다');
          } finally {
            fn.disabled = false;
            show();
          }
        };
    }
    $('#seatMgr', m).onclick = () => {
      closeModal();
      openSeatPicker();
    };
    {
      const cl = $('#copyLink2', m);
      if (cl) cl.onclick = () => copy(roomLink(ST.room), '플레이어 링크를 복사했다');
      const cg = $('#copyGm2', m);
      if (cg) cg.onclick = () => copy(gmLink(ST.room, ST.secret), 'GM 링크를 복사했다 (아무에게도 주지 말 것)');
    }
  }

