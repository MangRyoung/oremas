  /* ── 조각 102_log_window.js — 로그 저장 창 ── */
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
