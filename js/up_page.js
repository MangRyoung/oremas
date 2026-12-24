/* 12-25 망령 「탭 만들어서 그냥 포트 따고 bgm 올리고 할 수 있는 곳도 있어야 할거 아냐」:
   업로더 장(cutter/index.html)의 「BGM · 파일 올리기」 · 「받은 것」 칸. 세션 노트 · 4판 제작기가 이 장을 「업로더」 탭 안에 그대로 띄운다(?tool=…).
   올리기는 이 브라우저에 드롭박스를 연결해 뒀으면 바로(OM_DBXWEB · 12-25 망령 「도우미 안켜도 … 자체적으로」), 아니면 PC 의 도우미(OM_DBXHELP)가 한다.
   유튜브 주소는 도우미만 받는다(12-25 망령 「도우미를 제작기/세션 노트 쪽에서 다운 받을 수 있게」 — 묶음은 dl/dropbox-uploader.zip, 업로더를 고치면 이 묶음도 새로 만든다). 여기는 부르고, 올린 것의 링크를 이 브라우저에 적어 둘 뿐이다.
   OM_UP.mount({ ls, tool }) → { showBox }   ls = 장의 저장 도구 · tool = 'notes' | 'd4e' | ''(그냥 연 장) */
window.OM_UP = (() => {
  const $ = id => document.getElementById(id);
  const KEEP = 60;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /* 받은 것을 어디서 꺼내 쓰는지 — 도구마다 한 줄 */
  const WHERE = {
    notes: '그림은 인물 · 지도 · 시트의 그림 칸 구석에 뜨는 「받은 N」 단추에서, 곡은 시노비가미 장면표의 BGM 칸에서 꺼내 써요.',
    d4e: '그림은 내 캐릭터 › 고르기 › 「포트레이트」 탭과 몬스터 고치기 창에 「받은 그림」으로 떠요. 곡 링크는 「복사」해서 맵툴 브금 창에 붙여 넣어요.',
    '': '웹툴은 방의 BGM 창 · 그림 칸에서, 세션 노트와 4판 제작기는 그림 칸에서 꺼내 써요.'
  };
  const HTML = `
    <div class="uphead"><h2>BGM · 파일 올리기</h2><span class="msg" id="upHelp"></span><button type="button" class="tiny" id="upHelpRe">다시 확인</button></div>
    <p class="small muted">음악 · 그림 파일은 끌어다 놓으면 드롭박스에 올라가고 링크가 나와요. 아래에서 드롭박스를 한 번 연결해 두면 도우미 없이도 돼요. 유튜브 주소만은 PC 의 드롭박스 업로더(도우미)가 켜져 있어야 받아요.</p>
    <p class="small"><a id="upHelpGet" href="../dl/dropbox-uploader.zip" download="드롭박스 업로더.zip">도우미 내려받기 (Windows)</a> <span class="muted">— 압축을 풀고 「드롭박스 업로더.bat」 을 켜요. 설치는 없어요.</span></p>
    <details class="updbx" id="upDbx"><summary id="upDbxSum"></summary><div id="upDbxBody"></div></details>
    <div class="row"><input type="text" id="upUrl" placeholder="유튜브 주소 (https://youtu.be/…)" aria-label="유튜브 주소"><button type="button" id="upUrlGo">받아서 올리기</button></div>
    <div class="updrop" id="upDrop" tabindex="0" role="button">파일을 여기에 끌어다 놓거나 눌러서 고르기<small>여러 개도 돼요</small></div>
    <input type="file" id="upFile" multiple hidden>
    <p class="msg" id="upState" role="status"></p>
    <div class="uphead"><h2>올린 것</h2><span class="small muted" id="upDoneN"></span></div>
    <div class="uplist" id="upDone"></div>`;
  const BOX_HTML = `
    <div class="uphead"><h2>받은 것</h2><span class="small muted">이 브라우저에 사흘 동안 남아요</span></div>
    <p class="small muted" id="upWhere"></p>
    <div class="label">받은 그림</div>
    <div class="upthumbs" id="upPics"></div>
    <div class="label">받은 곡</div>
    <div class="uplist" id="upSongs"></div>
    <p class="small"><a id="upRoom" href="../inbox.html" target="_blank" rel="noopener">웹툴 방에 넣기 창 열기</a></p>`;

  /* 12-25 망령 「도우미 안켜도 저기서 자체적으로 드롭박스 세팅해두고 쓸 수 있게」: 이 브라우저에 드롭박스를 연결하는 칸. 연결 전 · 후 두 모양 */
  const LINK_OFF = `
    <p class="small muted">「로그인 창 열기」를 눌러 허용하고, 드롭박스가 보여 주는 코드를 아래에 붙이면 끝이에요. 이 브라우저에만 적어 두고, 웹툴 · 세션 노트 · 4판 제작기가 같이 써요.</p>
    <div class="row"><button type="button" id="upKeyGo">드롭박스 로그인 창 열기</button></div>
    <div class="row"><input type="text" id="upCode" placeholder="드롭박스가 보여 준 코드" aria-label="로그인 코드" autocomplete="off" spellcheck="false"><button type="button" id="upCodeGo">연결</button></div>
    <p class="msg" id="upDbxMsg" role="status"></p>`;
  const LINK_ON = `
    <div class="row"><label class="small" for="upFolder">올릴 폴더</label><input type="text" id="upFolder" placeholder="비우면 맨 위" autocomplete="off" spellcheck="false"><button type="button" class="tiny" id="upUnlink">연결 끊기</button></div>
    <p class="small muted">연결 끊기는 이 브라우저에서만 지워요. 드롭박스의 파일과 PC 업로더는 그대로예요.</p>`;
  const LINK_ACT = {
    async upKeyGo(msg) {
      const url = await window.OM_DBXWEB.start();
      window.open(url, '_blank', 'noopener');
      msg('새 창에서 허용을 누르고, 나온 코드를 아래 칸에 붙여 주세요.', 'ok');
    },
    async upCodeGo(msg, redraw) {
      msg('연결하는 중…');
      await window.OM_DBXWEB.finish($('upCode').value);
      redraw();
    },
    upUnlink(msg, redraw) {
      window.OM_DBXWEB.unlink();
      redraw();
    }
  };
  function linkBox(onChange) {
    const msg = (text, kind) => {
      const el = $('upDbxMsg');
      if (!el) return;
      el.textContent = text || '';
      el.className = 'msg ' + (kind || '');
    };
    function draw() {
      const on = window.OM_DBXWEB.linked(),
        who = window.OM_DBXWEB.account();
      $('upDbxSum').textContent = on
        ? '드롭박스 연결됨' + (who ? ' · ' + who : '') + ' — 도우미 없이 바로 올려요'
        : '드롭박스 바로 연결 (도우미 없이 쓰기)';
      $('upDbxBody').innerHTML = on ? LINK_ON : LINK_OFF;
      if (on) $('upFolder').value = window.OM_DBXWEB.folder();
      onChange();
    }
    $('upDbxBody').onclick = e => {
      const act = LINK_ACT[e.target.id];
      if (act) Promise.resolve(act(msg, draw)).catch(err => msg('✕ ' + ((err && err.message) || err), 'err'));
    };
    $('upDbxBody').onchange = e => {
      if (e.target.id === 'upFolder') window.OM_DBXWEB.setFolder(e.target.value);
    };
    draw();
  }

  /* 위 한 줄 상태 글 — 도우미(i) · 브라우저 연결(web) 에 따라 */
  function helpText(i, web) {
    if (i && i.connected) return web ? '드롭박스 연결됨 · 도우미 켜짐' : '도우미 켜짐 · 드롭박스 연결됨';
    if (web) return '드롭박스 연결됨 — 파일은 바로 올려요(유튜브는 도우미를 켜야 해요)';
    if (i) return '도우미는 켜졌지만 드롭박스에 연결돼 있지 않아요';
    return '도우미가 꺼져 있어요 — 아래에서 드롭박스를 연결하거나 PC 에서 「드롭박스 업로더.bat」 을 켜 주세요';
  }

  function mount(env) {
    const ls = env.ls;
    let done = ls.get('upDone') || [];
    let busy = false;
    $('upBgm').innerHTML = HTML;
    $('upBox').innerHTML = BOX_HTML;
    $('upWhere').textContent = WHERE[env.tool] || WHERE[''];

    const say = (text, kind) => {
      $('upState').textContent = text || '';
      $('upState').className = 'msg ' + (kind || '');
    };
    const isSound = name => /\.(mp3|ogg|wav|m4a|flac|opus|aac|webm)$/i.test(name || '');
    async function help() {
      $('upHelp').textContent = '도우미 확인 중…';
      $('upHelp').className = 'msg';
      const i = await window.OM_DBXHELP.info();
      const web = window.OM_DBXWEB.linked();
      $('upHelp').textContent = helpText(i, web);
      $('upHelp').className = 'msg ' + (web || (i && i.connected) ? 'ok' : 'err');
    }
    function keep(r) {
      done = [
        { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: r.name, url: r.url, direct: r.direct || '', at: Date.now() }
      ]
        .concat(done)
        .slice(0, KEEP);
      ls.set('upDone', done);
      drawDone();
    }
    /* 올리는 일 하나. 여러 개가 겹치지 않게 차례로 */
    async function run(label, job) {
      if (busy) return say('앞의 것을 올리는 중이에요. 끝나면 다시 눌러 주세요.', 'err');
      busy = true;
      $('upUrlGo').disabled = true;
      try {
        await job();
        say(label + ' 올렸어요.', 'ok');
      } catch (e) {
        say('✕ ' + ((e && e.message) || e), 'err');
      }
      busy = false;
      $('upUrlGo').disabled = false;
      help();
    }
    function sendUrl() {
      const url = $('upUrl').value.trim();
      if (!url) return $('upUrl').focus();
      run('「' + url + '」', async () => {
        keep(await window.OM_DBXHELP.fromUrl(url, say));
        $('upUrl').value = '';
      });
    }
    function sendFiles(files) {
      if (!files.length) return;
      run(files.length + '개', async () => {
        const via = window.OM_DBXWEB.linked() ? window.OM_DBXWEB : window.OM_DBXHELP;
        for (const f of files) keep(await via.fromFile(f, t => say('「' + f.name + '」 ' + t)));
      });
    }
    function rowHtml(x) {
      const title = window.OM_DBXHELP.titleOf(x.name);
      return `<div class="uprow" data-id="${esc(x.id)}"><b>${esc(title)}</b><input type="text" readonly value="${esc(x.url)}" aria-label="${esc(title)} 링크">
        <button type="button" class="tiny" data-up="copy">복사</button>${x.direct ? '<button type="button" class="tiny" data-up="direct" title="바로 재생되는 주소">재생 주소 복사</button>' : ''}${
          isSound(x.name)
            ? '<button type="button" class="tiny" data-up="song" title="받은 곡에 담아 웹툴 · 세션 노트에서 꺼내 써요">받은 곡에 담기</button>'
            : ''
        }<button type="button" class="tiny" data-up="del" aria-label="${esc(title)} 목록에서 빼기">×</button></div>`;
    }
    function drawDone() {
      $('upDoneN').textContent = done.length ? done.length + '개 — 이 브라우저에 적어 둔 목록이에요(드롭박스 파일은 지워지지 않아요)' : '';
      $('upDone').innerHTML = done.length ? done.map(rowHtml).join('') : '<span class="small muted">아직 올린 것이 없어요.</span>';
    }
    async function copy(text, what) {
      try {
        await navigator.clipboard.writeText(text);
        say(what + ' 복사했어요.', 'ok');
      } catch (e) {
        say('복사하지 못했어요 — 칸의 주소를 직접 골라 복사해 주세요.', 'err');
      }
    }
    const DONE_ACT = {
      copy: x => copy(x.url, '링크를'),
      direct: x => copy(x.direct, '재생 주소를'),
      async song(x) {
        await window.OM_INBOX.add({ kind: 'song', title: window.OM_DBXHELP.titleOf(x.name), url: x.url });
        say('「' + window.OM_DBXHELP.titleOf(x.name) + '」 받은 곡에 담았어요.', 'ok');
        showBox();
      },
      del(x) {
        done = done.filter(d => d !== x);
        ls.set('upDone', done);
        drawDone();
      }
    };
    $('upDone').onclick = e => {
      const b = e.target.closest('[data-up]'),
        x = b && done.find(d => d.id === b.closest('.uprow').dataset.id);
      if (x) DONE_ACT[b.dataset.up](x);
    };

    /* ----- 받은 것 ----- */
    let urls = [];
    async function showBox() {
      const all = await window.OM_INBOX.list();
      const pics = all.filter(x => x.kind === 'image'),
        songs = all.filter(x => x.kind === 'song');
      urls.forEach(u => URL.revokeObjectURL(u));
      urls = pics.map(p => URL.createObjectURL(p.blob));
      $('upBoxN').textContent = all.length ? String(all.length) : '';
      $('upPics').innerHTML = pics.length
        ? pics
            .map(
              (p, i) =>
                `<figure data-id="${esc(p.id)}"><img src="${urls[i]}" alt=""><figcaption>${esc(p.title)}</figcaption><button type="button" class="tiny" data-box="del" aria-label="${esc(p.title)} 빼기">×</button></figure>`
            )
            .join('')
        : '<span class="small muted">받은 그림이 없어요. 「포트레이트 따기」에서 자른 뒤 「받은 그림에 담기」를 누르면 여기에 와요.</span>';
      $('upSongs').innerHTML = songs.length
        ? songs
            .map(
              s =>
                `<div class="uprow" data-id="${esc(s.id)}"><b>${esc(s.title)}</b><input type="text" readonly value="${esc(s.url)}" aria-label="${esc(s.title)} 링크"><button type="button" class="tiny" data-box="copy">복사</button><button type="button" class="tiny" data-box="del" aria-label="${esc(s.title)} 빼기">×</button></div>`
            )
            .join('')
        : '<span class="small muted">받은 곡이 없어요.</span>';
    }
    $('upBox').onclick = async e => {
      const b = e.target.closest('[data-box]');
      if (!b) return;
      const row = b.closest('[data-id]');
      if (b.dataset.box === 'copy') return copy(row.querySelector('input').value, '링크를');
      await window.OM_INBOX.remove(row.dataset.id);
      showBox();
    };
    window.OM_INBOX.onChange(showBox);

    $('upHelpRe').onclick = help;
    $('upUrlGo').onclick = sendUrl;
    $('upUrl').onkeydown = e => {
      if (e.key === 'Enter') sendUrl();
    };
    $('upDrop').onclick = () => $('upFile').click();
    $('upDrop').onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') $('upFile').click();
    };
    $('upFile').onchange = () => {
      sendFiles([...$('upFile').files]);
      $('upFile').value = '';
    };
    env.dropTarget($('upDrop'), { files: sendFiles });
    drawDone();
    showBox();
    linkBox(help);
    return { showBox, help };
  }
  return { mount };
})();
