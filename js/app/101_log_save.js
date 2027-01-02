  /* ── 조각 101_log_save.js — 로그 저장(거르기 · HTML · 세션 노트로 보내기) ── */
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
  /* 01-03 망령 「특히 로그쪽에 어디 탭으로 보낼지라던지도」: 세션 노트 「로그」 탭의 폴더 목록 — GM 이 정리한 것(캠페인 설정 logLay), 없으면 정리기의 폴더.
    웹툴에서 새로 만들어 보낸 폴더(로그 meta.box.add)는 GM 이 아직 정리를 저장하지 않았어도 보인다(노트 logs_ui.js lay 와 같은 셈) */
  async function logFoldersOf(camp) {
    const lay = (camp.data || {}).logLay || {};
    let out = Array.isArray(lay.folders) ? lay.folders : null;
    if (!out) {
      const tree = (await DBS().makerOne('mtlogmeta', 'tree:' + camp.id)) || (await DBS().makerOne('mtlogmeta', 'tree'));
      out = ((tree && tree.data) || {}).folders || [];
    }
    out = out.map(f => ({ id: f.id, name: f.name }));
    const gone = new Set(lay.un || []);
    for (const r of await DBS().mtlogBoxes(camp.id)) {
      if (r.box.add && !gone.has(r.id) && !out.some(f => f.id === r.box.id || f.name === r.box.name))
        out.push({ id: r.box.id, name: r.box.name, add: 1 });
    }
    return out;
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
  /* 로그 하나를 세션 노트 「로그」 탭으로. to = { camp, name, box, cdate }
    12-09 망령 「할거 해」(타임라인 검토 3): cdate 「캠페인 안 날짜」 는 정리기가 로그 meta.cdate 에 적고 노트 타임라인이 읽는다.
    01-03: box { id, name, add } 는 넣을 폴더 — meta.box 로 실려 가 노트가 그 폴더에 보여 준다(add = 여기서 새로 만든 폴더) */
  async function sendLogToNotes(html, title, to) {
    const id = `${ST.room}-${Date.now().toString(36)}`;
    const data = {
      v: 1,
      title,
      room: (ST.roomRow && ST.roomRow.name) || ST.room,
      roomId: ST.room,
      camp: to.camp,
      by: ST.name || '',
      at: Date.now(),
      size: html.length,
      cdate: to.cdate || '',
      box: to.box || null,
      html
    };
    try {
      await DBS().makerPut('mtloginbox', id, data);
    } catch (e) {
      return { ok: false, lost: true, msg: e.message };
    }
    const r = await inboxAutoImport(id, to);
    if (!r.ok) pingNotesInbox(to.camp, { t: 'mtinbox', id, title, by: ST.name || '' });
    return r;
  }
  function sentWord(results, to) {
    const bad = results.find(r => !r.ok);
    if (bad && bad.lost) return '세션 노트로 보내지 못했다: ' + bad.msg;
    if (bad) return `GM 받은편지함에 남겼다 (${bad.msg}) — GM 이 받으면 노트에 올라간다`;
    const many = results.length > 1 ? ` ${results.length}개를` : '';
    return `「${to.name || '세션 노트'}」 로그 탭${to.box ? `의 「${to.box.name}」 폴더` : ''}에${many} 올렸다`;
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
      fmt: 'html'
    };
    let c = d;
    try {
      c = Object.assign(d, JSON.parse(localStorage.getItem(LOGSAVE_KEY) || '{}'));
    } catch (e) {}
    if (!['off', 'with', 'only'].includes(c.oocm)) c.oocm = c.ooc ? 'with' : 'off';
    if (!['all', 'sec', 'real', 'game'].includes(c.rng)) c.rng = 'all';
    /* 예전 칸 orgup(「저장하면서 GM 보관소로도」) → 보낼 곳. PL 은 처음부터 둘 다 */
    if (!['file', 'note', 'both'].includes(c.dest)) c.dest = (c.orgup == null ? ST.role === 'seat' : c.orgup) ? 'both' : 'file';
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
  /* TXT 로 저장할 글 */
  function buildLogTxt(rows, c) {
    const FX = logFx();
    const at = r => {
      const d = new Date(r.at);
      return isNaN(d) ? '' : `${realDay(r)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
    };
    const line = r => {
      const d = r.data || {};
      const k = logKind(r);
      const who = k === 'whisper' ? `${r.who} → ${d.toName || d.to || ''}` : chatName(r);
      const fx = c.fx && k === 'chat' ? FX(r) : [];
      const fxt = fx.length ? `(${fx.join(' · ')}) ` : '';
      if (d.mk) return fxt ? `[${at(r)}] ${who ? who + ': ' : ''}${fxt.trim()}` : '';
      const t = d.clear ? '무대를 비웠다' : String(d.t || '') + (d.img ? ' [그림] ' + d.img : '') + (isBgmRow(r) ? ' ' + d.bgm.src : '');
      if (!t.trim()) return '';
      const tag = (isOoc(r) && c.oocm !== 'only' ? '[잡담] ' : '') + (k === 'sms' ? '[문자] ' : k === 'whisper' ? '[귓속말] ' : '');
      return `[${at(r)}] ${tag}${who ? who + ': ' : ''}${fxt}${t}`;
    };
    return '\ufeff' + rows.map(line).filter(Boolean).join('\n');
  }
  function saveBlob(text, type, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 2000);
  }
