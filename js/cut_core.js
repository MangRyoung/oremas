/* 포트레이트 따기 한 벌 — 화면(HTML)과 동작. 쓰는 곳: oremas/cutter/index.html, 그리고 망령 PC 의 「업로더 화면.html」(통째로 들어 있다).
   고칠 때는 이 파일 · css/cut.css · js/standee.js 만 고치고 `node tools/uploader_sync.js "<업로더 화면.html>"` 로 업로더 화면에 옮긴다.
   12-22 망령 「업로더 ui/기능/조작 … bgm도 포트레이트도 양쪽 다」: 두 벌이던 코드를 하나로 모으고 되돌리기 · 기억하기 · 자주 쓰는 설정 · 붓을 더함.
   OM_CUT.mount(box, env) → { addFiles, makeBlob, outName, cur, all, msg, setFiles, setShape }
     env = { ls: {get,set}, open(): 이 화면을 앞으로, isOpen(), dropTarget(node, {files}), send(files)|null: 웹툴로 보내기, keep: 그림을 이 브라우저에 기억할지 } */
'use strict';
window.OM_CUT = (() => {
  const HTML = `
    <div class="row" style="justify-content:space-between">
      <h2>포트레이트 따기</h2>
      <span class="small muted" id="cutSub">그림을 붙여넣거나(Ctrl+V) 끌어다 놓고, 잘라서 저장하거나 웹툴로 보내요</span>
    </div>
    <div class="cut" id="cutBox">
      <div class="cut-main">
        <div class="strip" id="cutThumbs"><button class="add" id="cutAdd" type="button">+ 이미지<br>불러오기</button></div>
        <div class="cutbar">
          <button type="button" class="tiny" id="undoBtn" title="방금 한 일 되돌리기 (Ctrl+Z)">↶ 되돌리기</button>
          <button type="button" class="tiny" id="redoBtn" title="되돌린 것 다시 하기 (Ctrl+Shift+Z)">↷ 다시</button>
          <button type="button" class="tiny" id="dupBtn" title="이 그림에서 다른 곳을 하나 더 따기 (D)">같은 그림 하나 더</button>
          <span class="sp"></span>
          <button type="button" class="tiny" id="clearAll">모두 빼기</button>
        </div>
        <canvas id="cutStage" aria-label="자르기 판. 드래그로 이동, 휠로 확대"></canvas>
        <div class="keys">
          <span><kbd>드래그</kbd> 이동</span><span><kbd>휠</kbd>·<kbd>핀치</kbd> 확대</span><span><kbd>Shift</kbd>+<kbd>휠</kbd> 미세 확대</span><span><kbd>←↑→↓</kbd> 미세 이동</span>
          <span><kbd>Q</kbd><kbd>E</kbd> 회전</span><span><kbd>[</kbd><kbd>]</kbd> 이전·다음</span><span><kbd>Ctrl</kbd>+<kbd>Z</kbd> 되돌리기</span><span><kbd>D</kbd> 같은 그림 하나 더</span>
        </div>
        <p class="small muted">핀터레스트 등에서 이미지 복사 후 Ctrl+V로 바로 붙여넣을 수 있어요. 이 칸에 끌어다 놓아도 돼요.</p>
      </div>
      <div class="cut-side">
        <div class="col">
          <div class="grp">
            <span class="label">모양</span>
            <div class="seg" id="shapeSeg">
              <button type="button" data-v="orig" aria-pressed="true">원본 비율</button>
              <button type="button" data-v="fit" aria-pressed="false" title="투명한 여백을 잘라내고 인물만 꽉 차게">여백 없이</button>
              <button type="button" data-v="square" aria-pressed="false">정사각</button>
              <button type="button" data-v="circle" aria-pressed="false">원형</button>
              <button type="button" data-v="p34" aria-pressed="false">3:4</button>
              <button type="button" data-v="p23" aria-pressed="false">2:3</button>
              <button type="button" data-v="stand" aria-pressed="false" title="아치 액자와 받침에 세우고, 인물만 액자 밖으로 나오게 해요">스탠디</button>
            </div>
            <span class="label">가로 크기(px)</span>
            <div class="seg" id="sizeSeg">
              <button type="button" data-v="0" aria-pressed="true">원본</button>
              <button type="button" data-v="128" aria-pressed="false">128</button>
              <button type="button" data-v="256" aria-pressed="false">256</button>
              <button type="button" data-v="512" aria-pressed="false">512</button>
              <button type="button" data-v="1024" aria-pressed="false">1024</button>
            </div>
            <div class="row"><label for="sizeNum" class="small muted">직접 입력</label><input type="number" id="sizeNum" min="16" max="8192" placeholder="원본"><span class="num" id="outDim"></span></div>
          </div>
          <div class="grp" id="standBox" hidden>
            <div class="row"><span class="label">스탠디 프레임</span><span class="num" id="stName"></span></div>
            <div class="stbar"><input type="search" id="stFind" placeholder="프레임 찾기" aria-label="프레임 찾기"><button type="button" class="quiet" id="stEdit" aria-pressed="false" title="폴더를 만들고, 프레임을 옮기고, 차례를 바꿔요">폴더 정리</button></div>
            <div class="sted" id="stEdBox" hidden>
              <span class="small muted">고른 프레임을 옮길 폴더</span>
              <div class="stbar"><select id="stMove" aria-label="옮길 폴더"></select><button type="button" class="quiet" id="stMoveGo">옮기기</button></div>
              <div class="stbar"><input type="text" id="stFolderName" placeholder="새 폴더 이름" maxlength="20"><button type="button" class="quiet" id="stFolderAdd">폴더 만들기</button></div>
              <div class="stbar"><button type="button" class="quiet" id="stMineDel" hidden>이 내 프레임 지우기</button><button type="button" class="quiet" id="stReset" title="옮긴 것 · 폴더 차례 · 접은 것을 처음대로. 내 프레임은 남아요">폴더 처음대로</button></div>
            </div>
            <div id="stList"></div>
            <label class="chk" id="stColRow" hidden>프레임 빛깔 <input type="color" id="stCol" value="#2a6fd0"></label>
            <div class="row" id="stHueRow"><label for="stHue" class="small muted">빛깔 돌리기</label><span class="num" id="stHueV"></span></div>
            <input type="range" id="stHue" min="0" max="345" step="15" value="0">
            <div class="stbar" id="stMineRow" hidden><input type="text" id="stMineName" placeholder="이 빛깔에 붙일 이름" maxlength="20"><button type="button" class="quiet" id="stMineAdd">내 프레임으로 저장</button></div>
            <span class="small muted">인물이 액자 밖으로</span>
            <div class="seg" id="stPop">
              <button type="button" data-v="all" aria-pressed="true">전부</button>
              <button type="button" data-v="head" aria-pressed="false">머리만</button>
              <button type="button" data-v="none" aria-pressed="false">안 나옴</button>
            </div>
            <span class="small muted">액자 안 배경</span>
            <div class="seg" id="stBack">
              <button type="button" data-v="photo" aria-pressed="true">그림 배경</button>
              <button type="button" data-v="theme" aria-pressed="false">프레임 빛깔</button>
              <button type="button" data-v="color" aria-pressed="false">고른 색</button>
            </div>
            <label class="chk" id="stBackColRow" hidden>배경 색 <input type="color" id="stBackCol" value="#2b3440"></label>
            <div class="row"><label for="stRim" class="small muted">인물 둘레 흰 선</label><span class="num" id="stRimV"></span></div>
            <input type="range" id="stRim" min="0" max="10" step="1" value="3">
            <div class="sthint" id="stHint" hidden><span>배경이 있는 그림이라 인물이 액자 밖으로 못 나와요. 배경을 지우면 인물만 꺼내고, 원래 배경은 액자 안에 남아요.</span><button type="button" id="stCut">배경 지우고 꺼내기</button></div>
          </div>
          <div class="grp">
            <span class="label">구도</span>
            <div class="row">
              <button class="quiet" type="button" id="fitBtn">전신 보기</button>
              <button class="quiet" type="button" id="autoBtn" title="얼굴·상반신 쪽으로 확대해요. 모양이 원본 비율이면 정사각으로 바뀌어요. 투명 배경 스탠딩이면 머리 위치를 찾아서 맞춰요">얼굴 쪽으로</button>
              <button class="quiet" type="button" id="flipBtn">좌우 뒤집기</button>
            </div>
            <div class="row" style="flex-wrap:nowrap"><label for="zoomNum" class="small muted" title="전신이 딱 들어갈 때가 100%예요">확대</label>
              <span style="margin-left:auto;display:flex;gap:4px;align-items:center"><button class="tiny" type="button" id="zoomOut" title="조금 축소 (Shift: 크게)" aria-label="조금 축소">−</button><input type="number" id="zoomNum" min="5" max="3000" step="1" style="width:68px" aria-label="확대 비율(%)"><span class="small muted">%</span><button class="tiny" type="button" id="zoomIn" title="조금 확대 (Shift: 크게)" aria-label="조금 확대">+</button></span></div>
            <input type="range" id="cutZoom" min="0" max="2000" value="1000" aria-label="확대">
            <div class="row"><label for="cutRot" class="small muted">회전 (두 번 누르면 0°)</label><span class="num" id="rotV">0°</span></div>
            <input type="range" id="cutRot" min="-180" max="180" step="0.5" value="0">
            <button class="quiet wide-btn" type="button" id="applyAll">이 구도를 나머지 이미지에도 적용</button>
          </div>
          <div class="grp" id="ringBox">
            <span class="label">배경과 테두리</span>
            <label class="chk"><input type="checkbox" id="bgOn"> 배경 채우기 <input type="color" id="bgCol" value="#2b3440"></label>
            <label class="chk"><input type="checkbox" id="ringOn"> 테두리 <input type="color" id="ringCol" value="#2350d8"></label>
            <div class="row"><label for="ringW" class="small muted">테두리 두께</label><span class="num" id="ringWV">4%</span></div>
            <input type="range" id="ringW" min="1" max="15" value="4">
          </div>
          <div class="grp" id="bgBox">
            <span class="label">배경 지우기 · 이 PC에서 처리</span>
            <div class="grp">
              <select id="bgModel" aria-label="배경 지우기 모델">
                <option value="anime">애니·일러스트용 (스탠딩 권장)</option>
                <option value="photo">실사 사진용</option>
              </select>
              <div class="row" style="flex-wrap:nowrap"><button type="button" id="bgOne" style="flex:1">이 장 배경 지우기</button><button type="button" class="quiet" id="bgAll">전부</button></div>
              <div class="row"><label for="bgHard" class="small muted">가장자리 단단함</label><span class="num" id="bgHardV">30</span></div>
              <input type="range" id="bgHard" min="0" max="100" value="30">
              <div class="row" style="flex-wrap:nowrap"><label class="chk"><input type="checkbox" id="bgAuto"> 불러오면 바로 지우기</label><button type="button" class="quiet" id="bgUndo" style="margin-left:auto">원본으로</button></div>
              <span class="small muted">붓으로 고치기</span>
              <div class="seg" id="brushSeg">
                <button type="button" data-v="" aria-pressed="true">끄기</button>
                <button type="button" data-v="erase" aria-pressed="false">지우기</button>
                <button type="button" data-v="keep" aria-pressed="false">살리기</button>
              </div>
              <div id="brushOpt" hidden>
                <div class="row"><label for="brushSize" class="small muted">붓 크기</label><span class="num" id="brushV"></span></div>
                <input type="range" id="brushSize" min="6" max="200" value="40">
                <p class="small muted">판에 문지르면 돼요. <kbd>Alt</kbd>를 누르면 반대로, <kbd>Space</kbd>를 누르면 이동이에요.</p>
              </div>
              <progress id="bgProg" max="1" value="0" hidden></progress>
              <p class="msg" id="bgMsg"></p>
              <p class="small muted" style="margin:0">무료예요. 처음 한 번만 AI 모델을 받아요 (애니용 약 170MB, 실사용 약 45MB). 계산은 따로 돌아서 그동안에도 화면은 계속 쓸 수 있어요.</p>
            </div>
          </div>
        </div>
        <div class="col">
          <div class="grp">
            <span class="label">미리보기</span>
            <div class="pv">
              <figure><img id="pvBig" class="checker" alt="내보낼 이미지 미리보기"><figcaption id="pvCap"></figcaption></figure>
              <figure><div class="grid50"><img id="pvTok" alt="격자 위 토큰 미리보기"></div><figcaption>맵 위 1칸(50px)</figcaption></figure>
            </div>
          </div>
          <div class="grp">
            <span class="label">PC에 저장</span>
            <div class="row"><label for="fmt" class="small muted">확장자</label><span class="num" id="qV"></span></div>
            <select id="fmt">
              <option value="png">PNG · 투명 유지 (맵툴 권장)</option>
              <option value="webp">WebP · 투명 유지, 용량 작음</option>
              <option value="jpg">JPG · 투명 없음, 용량 작음</option>
            </select>
            <input type="range" id="q" min="50" max="100" value="92" aria-label="품질" hidden>
            <p class="small muted" id="fmtNote" hidden>JPG는 투명이 안 돼서 빈 곳이 배경색(배경 채우기를 끄면 흰색)으로 채워져요.</p>
            <label for="saveName" class="small muted">저장할 이름 (이 장)</label>
            <div class="row" style="flex-wrap:nowrap"><input type="text" id="saveName" autocomplete="off" spellcheck="false"><span class="num" id="extLbl" style="margin-left:0">.png</span></div>
            <div class="dirrow" id="dirRow"><span class="muted">저장할 곳</span><b id="dirLbl">다운로드 폴더</b><button type="button" class="tiny" id="pickDir">폴더 고르기</button><button type="button" class="tiny" id="clearDir" hidden>다운로드 폴더로</button></div>
            <button type="button" class="wide-btn" id="saveOne">이 장 저장</button>
            <button type="button" class="quiet wide-btn" id="saveAll">전부 저장</button>
            <button type="button" class="quiet wide-btn" id="sendOne" hidden>웹툴로 보내기</button>
            <p class="msg" id="cutMsg"></p>
          </div>
          <div class="grp" id="presetBox">
            <span class="label">자주 쓰는 설정</span>
            <div id="presetList"></div>
            <button type="button" class="wide-btn" id="saveSet"></button>
            <button type="button" class="quiet wide-btn" id="sendSet" hidden>고른 설정으로 웹툴에 보내기</button>
            <div class="row" style="flex-wrap:nowrap"><input type="text" id="presetName" placeholder="지금 설정에 붙일 이름" autocomplete="off" maxlength="20"><button type="button" class="tiny" id="presetAdd">더하기</button></div>
          </div>
        </div>
      </div>
    </div>
    <input type="file" id="cutFile" accept="image/*" multiple hidden>
`;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const safeName = n =>
    String(n)
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
      .trim()
      .replace(/\.+$/, '') || 'file';
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function start(env) {
    const ls = env.ls;
    const stage = $('cutStage'),
      sctx = stage.getContext('2d');
    const ASPECT = { square: 1, circle: 1, p34: 3 / 4, p23: 2 / 3, stand: 1 }; // orig = 이미지 원래 비율, fit = 투명한 여백을 뺀 비율
    const co = {
      shape: 'orig',
      outW: 0,
      bgOn: false,
      bgCol: '#2b3440',
      ringOn: false,
      ringCol: '#2350d8',
      ringW: 4, // outW 0 = 원본 크기(1:1 픽셀)
      hard: Math.min(100, Math.max(0, +(ls.get('bgHard') ?? 30) || 0)),
      bgAuto: ls.get('bgAuto') === '1'
    };
    // 스탠디(12-16 망령 「대경기장 스탠디 … 토큰툴 따는거 스탠디 프레임도」): 그리기는 js/standee.js, 여기는 고른 값과 화면만
    // theme = 그리는 프레임(standee.js 의 것) · hue = 빛깔 돌리기 · pick = 목록에서 고른 줄(내 프레임이면 그 id)
    const ST = Object.assign(
      { theme: 'worldtree', color: '#2a6fd0', hue: 0, pick: '', pop: 'all', back: 'photo', backCol: '#2b3440', rim: 3 },
      ls.get('stand') || {}
    );
    const isStand = () => co.shape === 'stand';
    const imgs = [];
    let ci = -1;
    function aspect(it = imgs[ci]) {
      if (ASPECT[co.shape]) return ASPECT[co.shape];
      if (!it) return 1;
      if (co.shape === 'fit') {
        const b = trimBox(it.img);
        return b.w / b.h;
      }
      return it.img.naturalWidth / it.img.naturalHeight;
    }
    const outW = it => co.outW || (it && isStand() ? 512 : 0) || (it ? Math.max(16, Math.min(8192, Math.round(it.cw))) : 0);
    const outH = it => Math.round(outW(it) / aspect(it));
    const pose = it => [it.cx, it.cy, it.cw, it.rot, it.flip].join();
    // 손대지 않은 구도(불러온 그대로·버튼으로 맞춘 그대로)면 모양·이미지가 바뀔 때 같은 방식으로 다시 맞춤
    function setAuto(it, kind) {
      (isStand() ? standFit : kind === 'face' ? autoFit : fitAll)(it, kind);
      it.autoKind = kind;
      it.auto = pose(it);
    }
    function reapply(it) {
      if (it.auto && pose(it) === it.auto) {
        setAuto(it, it.autoKind);
        return true;
      }
      return false;
    }
    const isOpen = env.isOpen;
    const cutMsg = (t, kind) => {
      $('cutMsg').textContent = t || '';
      $('cutMsg').className = 'msg ' + (kind || '');
    };
    const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

    // ----- 불러오기
    function addImage(img, name, blob) {
      const base = String(name).replace(/\.[^.]+$/, '') || 'image';
      const it = {
        id: newId(),
        blob,
        img,
        src: img,
        mask: null,
        hard: co.hard,
        name: base,
        orig: base,
        cx: 0,
        cy: 0,
        cw: 100,
        rot: 0,
        flip: 1,
        thumb: null
      };
      autoFit(it);
      it.srcAlpha = it.hadAlpha;
      setAuto(it, isStand() ? 'stand' : 'all');
      imgs.push(it);
      select(imgs.length - 1);
      if (co.bgAuto && !it.hadAlpha) BG.run([it]);
    }
    function loadBlob(blob, name) {
      return new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => {
          addImage(img, name, blob);
          res();
        };
        img.onerror = () => {
          cutMsg(`${name}은(는) 열 수 없는 이미지예요.`, 'err');
          rej(new Error('bad image'));
        };
        img.src = URL.createObjectURL(blob);
      });
    }
    function addFiles(files) {
      const ims = [...files].filter(f => f.type.startsWith('image/'));
      if (!ims.length) return cutMsg('그림 파일만 불러올 수 있어요.', 'err');
      cutMsg('');
      if (!isOpen()) env.open();
      ims.forEach(f => loadBlob(f, f.name).catch(() => {}));
    }
    $('cutAdd').onclick = () => $('cutFile').click();
    $('cutFile').onchange = e => {
      addFiles(e.target.files);
      e.target.value = '';
    };
    env.dropTarget($('cutBox'), { files: addFiles });
    document.addEventListener('paste', e => {
      if (e.target.matches('input,textarea')) return;
      const fs = [...(e.clipboardData ? e.clipboardData.items : [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile());
      if (fs.length)
        addFiles(
          fs.map((f, i) => (/^image\.\w+$/i.test(f.name) || !f.name ? new File([f], `붙여넣기_${imgs.length + i + 1}.png`, { type: f.type }) : f))
        ); // 탐색기에서 복사한 파일은 원래 이름 유지
    });

    // ----- 자동 구도: 투명 배경이면 불투명 영역 맨 위(머리)를 찾음
    function autoFit(it) {
      const { img } = it,
        W = img.naturalWidth,
        H = img.naturalHeight;
      const k = Math.min(1, 256 / Math.max(W, H)),
        w = Math.max(1, Math.round(W * k)),
        h = Math.max(1, Math.round(H * k));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, w, h);
      let a;
      try {
        a = x.getImageData(0, 0, w, h).data;
      } catch {
        a = null;
      }
      it.rot = 0;
      it.flip = 1;
      let clear = 0,
        top = h,
        bot = -1,
        left = w,
        right = -1;
      if (a)
        for (let yy = 0; yy < h; yy++)
          for (let xx = 0; xx < w; xx++) {
            if (a[(yy * w + xx) * 4 + 3] < 24) {
              clear++;
              continue;
            }
            if (yy < top) top = yy;
            if (yy > bot) bot = yy;
            if (xx < left) left = xx;
            if (xx > right) right = xx;
          }
      const asp = aspect(it);
      it.hadAlpha = !!a && clear >= w * h * 0.05 && bot >= 0;
      if (!a || clear < w * h * 0.05 || bot < 0) {
        // 배경이 있는 그림: 위쪽 가운데를 크게 잡음
        it.cw = Math.min(W, H * asp) * 0.6;
        it.cx = W / 2;
        it.cy = Math.min(H / 2, (it.cw / asp) * 0.5 + H * 0.06);
        return;
      }
      const bh = (bot - top + 1) / k;
      let cropH = Math.min(bh, (0.3 * bh) / Math.pow(asp, 0.7));
      if (bh < H * 0.45 || (right - left) / (bot - top + 1) > 0.9) cropH = bh * 1.05; // 이미 상반신 그림
      const band = top + Math.round(cropH * k * 0.5);
      let sx = 0,
        n = 0;
      for (let yy = top; yy <= Math.min(band, bot); yy++)
        for (let xx = 0; xx < w; xx++)
          if (a[(yy * w + xx) * 4 + 3] >= 24) {
            sx += xx;
            n++;
          }
      it.cw = cropH * asp;
      it.cx = n ? (sx / n + 0.5) / k : W / 2;
      it.cy = top / k + cropH * 0.5 - cropH * 0.06;
    }
    // 스탠디 구도: 머리가 액자 위로 살짝 나오고 받침에서 잘리게. face = 상반신만 크게, all = 발끝까지, stand = 무릎쯤까지
    function standFit(it, kind) {
      autoFit(it);
      const W = it.img.naturalWidth,
        H = it.img.naturalHeight,
        { hw, spring, baseTop } = OM_STANDEE.G;
      const winH = baseTop - (spring - hw);
      if (!it.hadAlpha) {
        it.cw = Math.min(W / (hw * 2), H / winH) * (kind === 'face' ? 0.6 : 1);
        it.cx = W / 2;
        it.cy = (kind === 'face' ? (it.cw * winH) / 2 : Math.min(H / 2, (it.cw * winH) / 2)) + it.cw * (0.5 - (spring - hw + winH / 2));
        return;
      }
      const b = solidBox(it.img),
        tall = b.h / b.w;
      const part = kind === 'all' ? 1 : kind === 'face' ? 0.42 : tall > 1.7 ? 0.74 : tall > 1.2 ? 0.9 : 1;
      it.cw = Math.max((b.h * part) / (baseTop - 0.02), kind === 'face' ? 0 : b.w * 0.8);
      it.cx = b.hx;
      it.cy = b.y + it.cw * 0.48;
    }
    // 불투명한 자리의 네모와, 위쪽 1/4(머리)의 가운데
    function solidBox(img) {
      const W = img.naturalWidth,
        H = img.naturalHeight,
        k = Math.min(1, 256 / Math.max(W, H)),
        w = Math.max(1, Math.round(W * k)),
        h = Math.max(1, Math.round(H * k));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, w, h);
      const a = x.getImageData(0, 0, w, h).data;
      let t = h,
        l = w,
        r = 0,
        b = 0;
      for (let yy = 0; yy < h; yy++)
        for (let xx = 0; xx < w; xx++)
          if (a[(yy * w + xx) * 4 + 3] >= 60) {
            t = Math.min(t, yy);
            b = Math.max(b, yy);
            l = Math.min(l, xx);
            r = Math.max(r, xx);
          }
      let sx = 0,
        n = 0;
      for (let yy = t; yy <= t + (b - t) / 4; yy++)
        for (let xx = l; xx <= r; xx++)
          if (a[(yy * w + xx) * 4 + 3] >= 60) {
            sx += xx;
            n++;
          }
      return { x: l / k, y: t / k, w: (r - l + 1) / k, h: (b - t + 1) / k, hx: (n ? sx / n + 0.5 : w / 2) / k };
    }
    // 투명한 여백을 뺀 네모(원본 픽셀). 투명한 곳이 없으면 그림 전체
    const BOXES = new WeakMap();
    function trimBox(img) {
      if (BOXES.has(img)) return BOXES.get(img);
      const W = img.naturalWidth,
        H = img.naturalHeight,
        k = Math.min(1, 1024 / Math.max(W, H)),
        w = Math.max(1, Math.round(W * k)),
        h = Math.max(1, Math.round(H * k));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, w, h);
      const a = x.getImageData(0, 0, w, h).data;
      let t = h,
        l = w,
        r = -1,
        b = -1;
      for (let yy = 0; yy < h; yy++)
        for (let xx = 0; xx < w; xx++)
          if (a[(yy * w + xx) * 4 + 3] > 10) {
            t = Math.min(t, yy);
            b = yy;
            l = Math.min(l, xx);
            r = Math.max(r, xx);
          }
      const x0 = Math.max(0, (l - 1) / k),
        y0 = Math.max(0, (t - 1) / k),
        x1 = Math.min(W, (r + 2) / k),
        y1 = Math.min(H, (b + 2) / k);
      const box = b < 0 ? { x: 0, y: 0, w: W, h: H } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      BOXES.set(img, box);
      return box;
    }
    function fitAll(it) {
      if (co.shape === 'fit') {
        const b = trimBox(it.img);
        it.cx = b.x + b.w / 2;
        it.cy = b.y + b.h / 2;
        it.cw = b.w;
        it.rot = 0;
        return;
      }
      const W = it.img.naturalWidth,
        H = it.img.naturalHeight;
      it.cw = Math.max(W, H * aspect(it));
      it.cx = W / 2;
      it.cy = H / 2;
      it.rot = 0;
    }

    // ----- 그리기: 화면 오프셋 d → 이미지 좌표 q = c + R(rot)·F·d / s
    // 붓질하는 동안에는 it.live(손질 중인 판)를 그린다
    function drawImg(ctx, it, ox, oy, s, img = it.live || it.img) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(s * it.flip, s);
      ctx.rotate((-it.rot * Math.PI) / 180);
      ctx.translate(-it.cx, -it.cy);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, it.src.naturalWidth, it.src.naturalHeight);
      ctx.restore();
    }
    function shapePath(ctx, x, y, w, h, keep) {
      if (!keep) ctx.beginPath();
      if (co.shape === 'circle') {
        ctx.moveTo(x + w, y + h / 2);
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else ctx.rect(x, y, w, h);
    }
    function drawRing(ctx, x, y, w, h) {
      const t = (w * co.ringW) / 100;
      ctx.save();
      ctx.strokeStyle = co.ringCol;
      ctx.lineWidth = t;
      ctx.beginPath();
      if (co.shape === 'circle') ctx.ellipse(x + w / 2, y + h / 2, w / 2 - t / 2, h / 2 - t / 2, 0, 0, Math.PI * 2);
      else ctx.rect(x + t / 2, y + t / 2, w - t, h - t);
      ctx.stroke();
      ctx.restore();
    }
    function frameRect() {
      const W = stage.width,
        H = stage.height,
        asp = aspect(),
        pad = 0.035;
      let fw = W * (1 - pad * 2),
        fh = fw / asp;
      if (fh > H * (1 - pad * 2)) {
        fh = H * (1 - pad * 2);
        fw = fh * asp;
      }
      return { x: (W - fw) / 2, y: (H - fh) / 2, w: fw, h: fh };
    }
    function resize() {
      const r = stage.getBoundingClientRect(),
        dpr = window.devicePixelRatio || 1;
      if (!r.width) return;
      stage.width = Math.max(1, Math.round(r.width * dpr));
      stage.height = Math.max(1, Math.round(r.height * dpr));
      draw();
    }
    // 스탠디 한 장. 인물(배경을 지운 그림)이 없으면 그림은 액자 안에만 — 네모난 그림이 통째로 튀어나오지 않게
    function renderStand(it, w) {
      const cut = !!it.mask || it.srcAlpha,
        draw = img => ctx => drawImg(ctx, it, w / 2, w / 2, w / it.cw, img);
      return OM_STANDEE.render({
        w,
        theme: ST.theme,
        color: ST.color,
        hue: ST.hue,
        back: cut ? ST.back : 'theme',
        backCol: ST.backCol,
        pop: cut ? ST.pop : 'none',
        rim: ST.rim,
        figure: draw(it.live || it.img),
        photo: it.mask ? draw(it.src) : null
      });
    }
    function checker(ctx, x, y, w, h, sz) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = css('--check-a');
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = css('--check-b');
      for (let yy = 0; yy * sz < h; yy++) for (let xx = yy % 2; xx * sz < w; xx += 2) ctx.fillRect(x + xx * sz, y + yy * sz, sz, sz);
      ctx.restore();
    }
    let raf = 0;
    function draw() {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          drawNow();
        });
    }
    function drawNow() {
      const W = stage.width,
        H = stage.height,
        dpr = window.devicePixelRatio || 1;
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.fillStyle = css('--bg');
      sctx.fillRect(0, 0, W, H);
      const it = imgs[ci],
        f = frameRect();
      if (!it) {
        sctx.fillStyle = css('--muted');
        sctx.font = `${15 * dpr}px ${css('--sans')}`;
        sctx.textAlign = 'center';
        sctx.fillText('스탠딩 이미지를 여기로 끌어다 놓거나 「+ 이미지 불러오기」를 눌러 주세요', W / 2, H / 2);
        return;
      }
      if (isStand()) return drawStandStage(it, f, dpr);
      checker(sctx, f.x, f.y, f.w, f.h, 10 * dpr);
      if (co.bgOn) {
        sctx.save();
        shapePath(sctx, f.x, f.y, f.w, f.h);
        sctx.fillStyle = co.bgCol;
        sctx.fill();
        sctx.restore();
      }
      drawImg(sctx, it, f.x + f.w / 2, f.y + f.h / 2, f.w / it.cw);
      sctx.save();
      sctx.beginPath();
      sctx.rect(0, 0, W, H);
      shapePath(sctx, f.x, f.y, f.w, f.h, true);
      sctx.fillStyle = css('--shade');
      sctx.fill('evenodd');
      sctx.restore();
      if (co.ringOn) drawRing(sctx, f.x, f.y, f.w, f.h);
      sctx.save();
      sctx.strokeStyle = css('--accent');
      sctx.lineWidth = 1.5 * dpr;
      shapePath(sctx, f.x, f.y, f.w, f.h);
      sctx.stroke();
      sctx.globalAlpha = 0.35;
      sctx.lineWidth = dpr;
      sctx.beginPath();
      for (let i = 1; i < 3; i++) {
        sctx.moveTo(f.x + (f.w * i) / 3, f.y);
        sctx.lineTo(f.x + (f.w * i) / 3, f.y + f.h);
        sctx.moveTo(f.x, f.y + (f.h * i) / 3);
        sctx.lineTo(f.x + f.w, f.y + (f.h * i) / 3);
      }
      sctx.stroke();
      sctx.restore();
      BRUSH.drawCursor(sctx, dpr);
    }
    function drawStandStage(it, f, dpr) {
      sctx.save();
      sctx.globalAlpha = 0.16;
      drawImg(sctx, it, f.x + f.w / 2, f.y + f.h / 2, f.w / it.cw);
      sctx.restore(); // 잘려 나간 자리를 흐리게
      sctx.save();
      sctx.globalAlpha = 0.8;
      checker(sctx, f.x, f.y, f.w, f.h, 10 * dpr);
      sctx.restore();
      sctx.drawImage(renderStand(it, Math.round(Math.min(f.w, 900))), f.x, f.y, f.w, f.h);
      sctx.strokeStyle = css('--accent');
      sctx.lineWidth = dpr;
      sctx.strokeRect(f.x, f.y, f.w, f.h);
      BRUSH.drawCursor(sctx, dpr);
    }
    function renderOut(it, w) {
      if (isStand()) return renderStand(it, w);
      const h = Math.round(w / aspect(it));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.save();
      shapePath(ctx, 0, 0, w, h);
      ctx.clip();
      if (co.bgOn) {
        ctx.fillStyle = co.bgCol;
        ctx.fillRect(0, 0, w, h);
      }
      drawImg(ctx, it, w / 2, h / 2, w / it.cw);
      ctx.restore();
      if (co.ringOn) drawRing(ctx, 0, 0, w, h);
      return c;
    }

    // ----- 미리보기·이미지 띠
    let pvT = 0;
    function updatePreview() {
      clearTimeout(pvT);
      pvT = setTimeout(() => {
        const it = imgs[ci];
        $('outDim').textContent = $('pvCap').textContent = it ? `${outW(it)}×${outH(it)}${co.outW ? '' : isStand() ? ' (기본)' : ' (원본)'}` : '';
        $('saveAll').textContent = imgs.length > 1 ? `전부 저장 (${imgs.length}장)` : '전부 저장';
        if (!it) {
          $('pvBig').removeAttribute('src');
          $('pvTok').removeAttribute('src');
          return;
        }
        const url = renderOut(it, 240).toDataURL('image/png');
        $('pvBig').src = url;
        $('pvTok').src = url;
        drawThumb(it);
      }, 60);
    }
    function drawThumb(it) {
      if (!it.thumb) return;
      const c = it.thumb,
        x = c.getContext('2d'),
        src = renderOut(it, 108);
      c.width = 108;
      c.height = 108;
      x.clearRect(0, 0, 108, 108);
      const h = 108 / aspect(it),
        sc = Math.min(1, 108 / h);
      x.drawImage(src, (108 - 108 * sc) / 2, (108 - h * sc) / 2, 108 * sc, h * sc);
    }
    function renderStrip() {
      const box = $('cutThumbs');
      box.querySelectorAll('.th').forEach(n => n.remove());
      imgs.forEach((it, i) => {
        const b = el('div', 'th' + (i === ci ? ' on' : ''));
        b.tabIndex = 0;
        b.setAttribute('role', 'button');
        b.title = it.name;
        const c = el('canvas');
        c.className = 'checker';
        it.thumb = c;
        drawThumb(it);
        if (it.mask) {
          const t = el('span', 'bgd', '누끼');
          t.title = '배경을 지운 이미지';
          b.append(t);
        }
        const x = el('button', 'x', '×');
        x.type = 'button';
        x.title = '목록에서 빼기';
        x.setAttribute('aria-label', it.name + ' 빼기');
        x.onclick = e => {
          e.stopPropagation();
          HIST.mark();
          imgs.splice(i, 1);
          select(imgs.length ? Math.min(ci > i ? ci - 1 : ci, imgs.length - 1) : -1);
        };
        b.onclick = () => select(i);
        b.onkeydown = e => {
          if (e.key === 'Enter') select(i);
        };
        b.append(c, el('span', null, it.name || it.orig), x);
        box.insertBefore(b, $('cutAdd'));
      });
      ['saveName', 'saveOne', 'saveAll', 'sendOne', 'sendSet', 'applyAll', 'flipBtn', 'autoBtn', 'fitBtn', 'dupBtn', 'clearAll'].forEach(
        id => ($(id).disabled = !imgs.length)
      );
      PRESET.sync();
      BG.sync();
    }
    function select(i) {
      ci = i;
      renderStrip();
      changed();
      const it = imgs[ci];
      $('saveName').value = it ? it.name : '';
      $('saveName').placeholder = it ? it.orig : '';
      $('saveName').disabled = !it;
    }

    // ----- 확대(로그 눈금)·회전
    const fitW = it => Math.max(it.img.naturalWidth, it.img.naturalHeight * aspect(it)); // 전신이 딱 들어가는 폭 = 100%
    function cwRange(it) {
      const f = fitW(it);
      return [Math.max(8, f / 30), f * 2];
    }
    function syncCtl() {
      const it = imgs[ci];
      if (!it) {
        $('zoomNum').value = '';
        return;
      }
      const [lo, hi] = cwRange(it),
        t = Math.log(hi / it.cw) / Math.log(hi / lo);
      $('cutZoom').value = Math.round(Math.min(1, Math.max(0, t)) * 2000);
      if (document.activeElement !== $('zoomNum')) $('zoomNum').value = Math.round((fitW(it) / it.cw) * 100);
      $('cutRot').value = it.rot;
      $('rotV').textContent = (+it.rot).toFixed(1).replace(/\.0$/, '') + '°';
    }
    function changed() {
      syncCtl();
      syncStand();
      draw();
      updatePreview();
      settle();
    }
    $('cutZoom').oninput = e => {
      const it = imgs[ci];
      if (!it) return;
      const [lo, hi] = cwRange(it);
      it.cw = hi * Math.pow(lo / hi, e.target.value / 2000);
      changed();
    };
    // 확대 비율을 숫자로 바로 넣기 · −/+ 버튼은 2%씩 (Shift를 누르고 누르면 10%씩)
    function setZoomPct(it, pct) {
      const [lo, hi] = cwRange(it);
      it.cw = Math.min(hi, Math.max(lo, fitW(it) / (pct / 100)));
      changed();
    }
    $('zoomNum').oninput = e => {
      const it = imgs[ci],
        v = +e.target.value;
      if (it && v >= 5 && v <= 3000) setZoomPct(it, v);
    };
    $('zoomNum').onblur = () => syncCtl();
    const nudge = dir => e => {
      const it = imgs[ci];
      if (!it) return;
      const f = frameRect();
      zoomAt(it, Math.pow(e.shiftKey ? 1.1 : 1.02, dir), f.x + f.w / 2, f.y + f.h / 2);
      changed();
    };
    $('zoomIn').onclick = nudge(1);
    $('zoomOut').onclick = nudge(-1);
    $('cutRot').oninput = e => {
      const it = imgs[ci];
      if (!it) return;
      it.rot = +e.target.value;
      changed();
    };
    $('cutRot').ondblclick = () => {
      const it = imgs[ci];
      if (it) {
        it.rot = 0;
        changed();
      }
    };
    $('flipBtn').onclick = () => {
      const it = imgs[ci];
      if (it) {
        it.flip *= -1;
        changed();
      }
    };
    // 얼굴 쪽으로: 보통 정사각 토큰을 따려고 누르니, 모양이 '원본 비율'이면 정사각으로 바꿔 줌 (원형·3:4·2:3은 그대로)
    $('autoBtn').onclick = () => {
      const it = imgs[ci];
      if (!it) return;
      if (co.shape === 'orig') $('shapeSeg').querySelector('[data-v="square"]').click();
      setAuto(it, 'face');
      changed();
    };
    $('fitBtn').onclick = () => {
      const it = imgs[ci];
      if (it) {
        setAuto(it, 'all');
        changed();
      }
    };
    $('applyAll').onclick = () => {
      HIST.mark();
      const it = imgs[ci];
      if (!it) return;
      const W = it.img.naturalWidth,
        H = it.img.naturalHeight;
      imgs.forEach(o => {
        if (o === it) return;
        const w = o.img.naturalWidth,
          h = o.img.naturalHeight;
        o.cx = (it.cx / W) * w;
        o.cy = (it.cy / H) * h;
        o.cw = (it.cw / W) * w;
        o.rot = it.rot;
        o.flip = it.flip;
        drawThumb(o);
      });
      settle();
      cutMsg(`나머지 ${imgs.length - 1}장에 같은 구도를 적용했어요. 잘못 눌렀으면 Ctrl+Z로 되돌려요.`, 'ok');
    };

    // ----- 판 조작: 드래그·휠·핀치·키보드
    function toImgDelta(it, dx, dy, s) {
      const r = (it.rot * Math.PI) / 180,
        fx = dx * it.flip;
      return [(Math.cos(r) * fx - Math.sin(r) * dy) / s, (Math.sin(r) * fx + Math.cos(r) * dy) / s];
    }
    function zoomAt(it, factor, px, py) {
      const f = frameRect(),
        dx = px - (f.x + f.w / 2),
        dy = py - (f.y + f.h / 2);
      const [qx, qy] = toImgDelta(it, dx, dy, f.w / it.cw);
      const [lo, hi] = cwRange(it),
        ncw = Math.min(hi, Math.max(lo, it.cw / factor));
      const [nx, ny] = toImgDelta(it, dx, dy, f.w / ncw);
      it.cx += qx - nx;
      it.cy += qy - ny;
      it.cw = ncw;
    }
    const ptrs = new Map();
    let pinch = null;
    const stagePt = e => {
      const r = stage.getBoundingClientRect(),
        k = stage.width / r.width;
      return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
    };
    stage.addEventListener('pointerdown', e => {
      if (!imgs[ci]) {
        $('cutFile').click();
        return;
      }
      stage.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, stagePt(e));
      if (ptrs.size === 1 && BRUSH.start(imgs[ci], stagePt(e), e.altKey)) return;
      BRUSH.end();
      stage.classList.add('drag');
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    });
    stage.addEventListener('pointermove', e => {
      BRUSH.hover(stagePt(e));
      const it = imgs[ci];
      if (!it || !ptrs.has(e.pointerId)) return;
      if (BRUSH.move(stagePt(e))) return ptrs.set(e.pointerId, stagePt(e));
      const p = stagePt(e),
        prev = ptrs.get(e.pointerId);
      ptrs.set(e.pointerId, p);
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()],
          d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        zoomAt(it, d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pinch = d;
      } else if (ptrs.size === 1) {
        const [qx, qy] = toImgDelta(it, p[0] - prev[0], p[1] - prev[1], frameRect().w / it.cw);
        it.cx -= qx;
        it.cy -= qy;
      }
      changed();
    });
    const up = e => {
      BRUSH.end();
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (!ptrs.size) stage.classList.remove('drag');
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener(
      'wheel',
      e => {
        const it = imgs[ci];
        if (!it) return;
        e.preventDefault();
        // 휠 한 칸에 약 5%, Shift를 누르면 약 1% (Shift+휠은 브라우저가 가로 휠로 바꾸므로 deltaX도 봄)
        const d = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
        const [px, py] = stagePt(e);
        zoomAt(it, Math.exp(-d * (e.shiftKey ? 0.0001 : 0.0005)), px, py);
        changed();
      },
      { passive: false }
    );
    document.addEventListener('keydown', e => {
      if (!isOpen() || e.target.matches('input,select,textarea')) return;
      const it = imgs[ci];
      if (!it) return;
      const r = $('cutter').getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return; // 화면에 보일 때만
      if ((e.ctrlKey || e.metaKey) && /^[a-z=+-]$/i.test(e.key)) return; // Ctrl+C 같은 것은 브라우저 몫
      const step = (e.shiftKey ? 10 : 1) * (window.devicePixelRatio || 1);
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (mv) {
        const [qx, qy] = toImgDelta(it, mv[0], mv[1], frameRect().w / it.cw);
        it.cx += qx;
        it.cy += qy;
      } else if (e.key === 'q' || e.key === 'Q') it.rot = Math.max(-180, it.rot - (e.shiftKey ? 5 : 0.5));
      else if (e.key === 'e' || e.key === 'E') it.rot = Math.min(180, it.rot + (e.shiftKey ? 5 : 0.5));
      else if (e.key === '+' || e.key === '=') {
        const f = frameRect();
        zoomAt(it, e.shiftKey ? 1.1 : 1.02, f.x + f.w / 2, f.y + f.h / 2);
      } else if (e.key === '-' || e.key === '_') {
        const f = frameRect();
        zoomAt(it, e.shiftKey ? 1 / 1.1 : 1 / 1.02, f.x + f.w / 2, f.y + f.h / 2);
      } else if (/^d$/i.test(e.key) && !e.ctrlKey && !e.metaKey) return duplicate();
      else if (e.key === '[') {
        if (ci > 0) select(ci - 1);
        return;
      } else if (e.key === ']') {
        if (ci < imgs.length - 1) select(ci + 1);
        return;
      } else return;
      e.preventDefault();
      changed();
    });

    // ----- 배경 지우기: AI 모델(ONNX)로 마스크를 만들어 원본에 투명도를 입힘
    // 무거운 계산은 별도 일꾼(Web Worker)에서 돌려서 화면이 멈추지 않음. 그림은 이 PC 밖으로 보내지 않음.
    // 모델은 처음 한 번 받아 브라우저 저장소(Cache Storage)에 보관.
    const BG = (() => {
      const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/';
      const MODELS = {
        // ISNet 애니 분할 (skytnt/anime-segmentation, Apache-2.0): 긴 변 1024 + 검은 여백, 0~1 입력, 출력 0~1
        anime: {
          label: '애니용',
          url: 'https://huggingface.co/skytnt/anime-seg/resolve/main/isnetis.onnx',
          size: 176e6,
          S: 1024,
          fit: 'pad',
          norm: v => v / 255,
          gpu: true
        },
        // BRIA RMBG-1.4 (비상업 라이선스, 개인 사용 가능): 1024×1024로 늘림, v/255 - 0.5, 출력은 최소·최대로 맞춤
        photo: {
          label: '실사용',
          url: 'https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx',
          size: 44e6,
          S: 1024,
          fit: 'stretch',
          norm: v => v / 255 - 0.5,
          minmax: true,
          gpu: false
        }
      };
      const WORKER = `
let bytes = {}, sess = {};
async function make(id, ep){
  const s = await ort.InferenceSession.create(bytes[id].slice(), { executionProviders: [ep], graphOptimizationLevel: 'all' });
  s.ep = ep; sess[id] = s; return s;
}
self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init'){
      importScripts(m.ort + 'ort.webgpu.min.js');
      ort.env.wasm.wasmPaths = m.ort; ort.env.wasm.numThreads = 1;
      return postMessage({ id: m.id, ok: true });
    }
    if (m.type === 'load'){
      if (sess[m.model]) return postMessage({ id: m.id, ok: true, ep: sess[m.model].ep });
      bytes[m.model] = new Uint8Array(m.buf);
      let last;
      for (const ep of (m.gpu && self.navigator.gpu) ? ['webgpu', 'wasm'] : ['wasm']){
        try { await make(m.model, ep); return postMessage({ id: m.id, ok: true, ep }); } catch (e){ last = e; }
      }
      throw last;
    }
    if (m.type === 'run'){
      const go = async s => { const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', m.data, m.dims) }); return r[s.outputNames[0]].data; };
      let s = sess[m.model], out = null;
      try { out = await go(s); for (let i = 0; i < out.length; i += 997) if (out[i] !== out[i]){ out = null; break; } }
      catch (e){ if (s.ep !== 'webgpu') throw e; }
      if (!out && s.ep === 'webgpu'){ s = await make(m.model, 'wasm'); out = await go(s); }   // 그래픽카드 쪽이 실패하면 CPU로 다시
      if (!out) throw new Error('마스크를 만들지 못했어요.');
      const f = new Float32Array(out);
      return postMessage({ id: m.id, ok: true, out: f, ep: s.ep }, [f.buffer]);
    }
  } catch (e){ postMessage({ id: m.id, ok: false, error: String(e && e.message || e) }); }
};`;
      let worker = null,
        seq = 0,
        inited = null,
        loaded = {},
        running = false,
        tick = 0;
      const pend = new Map(),
        queue = [];
      const msg = (t, kind) => {
        $('bgMsg').textContent = t || '';
        $('bgMsg').className = 'msg ' + (kind || '');
      };
      const prog = v => {
        const p = $('bgProg');
        if (v == null) {
          p.hidden = true;
          return;
        }
        p.hidden = false;
        if (v < 0) p.removeAttribute('value');
        else p.value = v;
      };

      function call(m, transfer) {
        if (!worker) {
          worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })));
          worker.onmessage = ({ data }) => {
            const p = pend.get(data.id);
            if (!p) return;
            pend.delete(data.id);
            data.ok ? p.res(data) : p.rej(new Error(data.error));
          };
          worker.onerror = e => {
            e.preventDefault();
            const err = new Error('AI 계산이 멈췄어요: ' + (e.message || '알 수 없는 오류'));
            pend.forEach(p => p.rej(err));
            pend.clear();
            worker.terminate();
            worker = null;
            inited = null;
            loaded = {};
          };
        }
        const id = ++seq;
        return new Promise((res, rej) => {
          pend.set(id, { res, rej });
          worker.postMessage({ ...m, id }, transfer || []);
        });
      }
      async function modelBytes(m) {
        let cache = null;
        try {
          cache = await caches.open('bg-models-v1');
          const hit = await cache.match(m.url);
          if (hit) return new Uint8Array(await hit.arrayBuffer());
        } catch {
          cache = null;
        }
        const r = await fetch(m.url);
        if (!r.ok) throw new Error(`AI 모델을 받지 못했어요 (HTTP ${r.status}).`);
        const total = +r.headers.get('content-length') || m.size,
          rd = r.body.getReader(),
          parts = [];
        let got = 0;
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          parts.push(value);
          got += value.length;
          prog(Math.min(1, got / total));
          msg(`${m.label} 모델 받는 중… ${Math.round(got / 1e6)} / ${Math.round(total / 1e6)}MB (처음 한 번만)`);
        }
        const buf = new Uint8Array(got);
        let o = 0;
        for (const c of parts) {
          buf.set(c, o);
          o += c.length;
        }
        if (cache)
          try {
            await cache.put(m.url, new Response(buf.slice(), { headers: { 'content-type': 'application/octet-stream' } }));
          } catch {}
        return buf;
      }
      async function ensure(id) {
        if (!inited)
          inited = call({ type: 'init', ort: ORT }).catch(e => {
            inited = null;
            throw new Error('AI 실행 도구를 받지 못했어요. 인터넷 연결을 확인해 주세요. (' + e.message + ')');
          });
        await inited;
        if (loaded[id]) return loaded[id];
        const m = MODELS[id];
        msg(`${m.label} 모델 준비 중…`);
        prog(-1);
        const bytes = await modelBytes(m);
        msg(`${m.label} 모델 여는 중… (처음엔 몇 초 걸려요)`);
        prog(-1);
        const r = await call({ type: 'load', model: id, buf: bytes.buffer, gpu: m.gpu }, [bytes.buffer]);
        return (loaded[id] = r.ep);
      }

      // 이미지 → 입력 텐서 (CHW, float32)
      function toTensor(img, m) {
        const W = img.naturalWidth,
          H = img.naturalHeight,
          S = m.S;
        let w = S,
          h = S,
          x = 0,
          y = 0;
        if (m.fit === 'pad') {
          if (H > W) {
            w = Math.round((S * W) / H);
          } else {
            h = Math.round((S * H) / W);
          }
          x = (S - w) >> 1;
          y = (S - h) >> 1;
        }
        const c = document.createElement('canvas');
        c.width = S;
        c.height = S;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#000';
        g.fillRect(0, 0, S, S);
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, x, y, w, h);
        const d = g.getImageData(0, 0, S, S).data,
          n = S * S,
          f = new Float32Array(3 * n);
        for (let i = 0; i < n; i++) {
          f[i] = m.norm(d[i * 4]);
          f[n + i] = m.norm(d[i * 4 + 1]);
          f[2 * n + i] = m.norm(d[i * 4 + 2]);
        }
        return { data: f, box: { x, y, w, h } };
      }
      // 출력 → 마스크 캔버스 (원본 비율로 잘라낸 회색 그림, 0~255)
      function toMask(v, m, box) {
        const S = m.S;
        let lo = Infinity,
          hi = -Infinity;
        for (let i = 0; i < v.length; i++) {
          const a = v[i];
          if (a < lo) lo = a;
          if (a > hi) hi = a;
        }
        let map;
        if (m.minmax) map = a => (a - lo) / (hi - lo || 1);
        else if (lo < -0.01 || hi > 1.01)
          map = a => 1 / (1 + Math.exp(-a)); // 확률이 아니면 시그모이드
        else map = a => a;
        const c = document.createElement('canvas');
        c.width = box.w;
        c.height = box.h;
        const g = c.getContext('2d'),
          id = g.createImageData(box.w, box.h),
          d = id.data;
        for (let yy = 0; yy < box.h; yy++)
          for (let xx = 0; xx < box.w; xx++) {
            const k = Math.round(Math.min(1, Math.max(0, map(v[(yy + box.y) * S + xx + box.x]))) * 255),
              j = (yy * box.w + xx) * 4;
            d[j] = d[j + 1] = d[j + 2] = k;
            d[j + 3] = 255;
          }
        g.putImageData(id, 0, 0);
        return c;
      }
      async function infer(it, id) {
        const m = MODELS[id];
        await ensure(id);
        const { data, box } = toTensor(it.src, m);
        const r = await call({ type: 'run', model: id, data, dims: [1, 3, m.S, m.S] }, [data.buffer]);
        loaded[id] = r.ep;
        return { mask: toMask(r.out, m, box), ep: r.ep };
      }
      // 원본 + 마스크 → 투명 배경 이미지 (단단함: 마스크 대비를 올려 가장자리 번짐을 줄임)
      function compose(it) {
        const ver = (it.ver = (it.ver || 0) + 1);
        const W = it.src.naturalWidth,
          H = it.src.naturalHeight;
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(it.src, 0, 0);
        const px = g.getImageData(0, 0, W, H);
        const mc = document.createElement('canvas');
        mc.width = W;
        mc.height = H;
        const mg = mc.getContext('2d', { willReadFrequently: true });
        mg.imageSmoothingQuality = 'high';
        mg.drawImage(it.mask, 0, 0, W, H);
        const md = mg.getImageData(0, 0, W, H).data,
          d = px.data;
        const t = it.hard / 100,
          lo = t * 0.45,
          span = 1 - 2 * lo;
        for (let i = 3; i < d.length; i += 4) {
          const a = Math.min(1, Math.max(0, (md[i - 3] / 255 - lo) / span));
          d[i] = Math.round(d[i] * a);
        }
        g.putImageData(px, 0, 0);
        return new Promise((res, rej) =>
          c.toBlob(b => {
            if (!b) return rej(new Error('이미지를 만들지 못했어요.'));
            const im = new Image();
            im.onload = () => {
              URL.revokeObjectURL(im.src);
              if (it.ver === ver) {
                it.img = im;
                it.live = null;
              }
              res();
            };
            im.onerror = () => rej(new Error('이미지를 만들지 못했어요.'));
            im.src = URL.createObjectURL(b);
          }, 'image/png')
        );
      }
      async function pump() {
        if (running) return;
        running = true;
        sync();
        let ok = 0,
          fail = 0,
          ep = '';
        while (queue.length) {
          const it = queue.shift();
          if (!imgs.includes(it)) continue;
          const left = queue.length,
            t0 = performance.now(),
            id = $('bgModel').value;
          let base = '';
          clearInterval(tick);
          tick = setInterval(() => {
            if (base) msg(`${base} ${Math.floor((performance.now() - t0) / 1000)}초`);
          }, 500);
          try {
            await ensure(id);
            base = `배경 지우는 중… ${it.name || it.orig}${left ? ` (남은 ${left}장)` : ''}`;
            msg(base);
            prog(-1);
            const r = await infer(it, id);
            ep = r.ep;
            base = '';
            it.mask = r.mask;
            await compose(it);
            reapply(it);
            ok++;
            if (it === imgs[ci]) changed();
            else drawThumb(it);
          } catch (e) {
            base = '';
            fail++;
            msg(e.message || String(e), 'err');
            console.error(e);
            if (/받지 못|멈췄/.test(e.message || '')) {
              queue.length = 0;
            }
          }
          clearInterval(tick);
        }
        running = false;
        prog(null);
        renderStrip();
        if (ok)
          msg(
            `${ok}장 배경을 지웠어요${fail ? `, ${fail}장은 실패했어요` : ''}. ${ep === 'webgpu' ? '그래픽카드로 처리했어요.' : 'CPU로 처리했어요 (그래픽카드 가속을 못 써서 한 장에 10초쯤 걸려요).'}`,
            fail ? 'err' : 'ok'
          );
      }
      function run(list) {
        list.forEach(it => {
          if (!queue.includes(it)) queue.push(it);
        });
        pump();
      }
      function sync() {
        const it = imgs[ci];
        $('bgOne').disabled = !it || running;
        $('bgAll').disabled = !imgs.length || running;
        $('bgUndo').disabled = !it || !it.mask || running;
        $('bgHard').disabled = !it || !it.mask;
        $('bgHard').value = it ? it.hard : co.hard;
        $('bgHardV').textContent = $('bgHard').value;
        $('bgOne').textContent = it && it.mask ? '이 장 다시 지우기' : '이 장 배경 지우기';
      }
      $('bgOne').onclick = () => {
        const it = imgs[ci];
        if (it) run([it]);
      };
      $('bgAll').onclick = () => run(imgs.filter(it => !it.mask));
      $('bgUndo').onclick = () => {
        const it = imgs[ci];
        if (!it || !it.mask) return;
        it.img = it.src;
        it.mask = null;
        it.live = null;
        it.ver = (it.ver || 0) + 1;
        reapply(it);
        renderStrip();
        changed();
        msg('원본으로 되돌렸어요.', 'ok');
      };
      let hardT = 0;
      $('bgHard').oninput = e => {
        const it = imgs[ci];
        co.hard = +e.target.value;
        ls.set('bgHard', co.hard);
        $('bgHardV').textContent = co.hard;
        if (!it || !it.mask) return;
        it.hard = co.hard;
        clearTimeout(hardT);
        hardT = setTimeout(
          () =>
            compose(it)
              .then(changed)
              .catch(err => msg(err.message, 'err')),
          120
        );
      };
      $('bgModel').value = ls.get('bgModel') === 'photo' ? 'photo' : 'anime';
      $('bgModel').onchange = e => ls.set('bgModel', e.target.value);
      $('bgAuto').checked = co.bgAuto;
      $('bgAuto').onchange = e => {
        co.bgAuto = e.target.checked;
        ls.set('bgAuto', co.bgAuto ? '1' : '');
      };
      return { run, sync, compose };
    })();

    // ----- 스탠디 설정
    const press = (box, v) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v ? 'true' : 'false'));
    /* 12-25 망령 「스탠디 프레임은 종류가 더 여러개, 그리고 그것도 폴더 관리할 수 있는게 좋겠는데」: 프레임 폴더.
       기본 폴더는 standee.js 의 g. 여기는 바꾼 것만 든다 — at 옮긴 프레임 · order 폴더 차례 · shut 접은 폴더 · mine 내 프레임(바탕 + 빛깔 돌리기) */
    const STF = (() => {
      const MINE = '내 프레임';
      const F = Object.assign({ at: {}, order: [], shut: [], mine: [] }, ls.get('standFolders') || {});
      let rev = 0;
      const save = () => {
        rev++;
        ls.set('standFolders', F);
      };
      const all = () =>
        OM_STANDEE.list().concat(F.mine.map(m => ({ id: m.id, name: m.n, group: MINE, sub: '', base: m.base, hue: m.hue, color: m.color })));
      const folderOf = t => F.at[t.id] || t.group;
      function folders() {
        const names = F.order.slice();
        all().forEach(t => names.includes(folderOf(t)) || names.push(folderOf(t)));
        return names;
      }
      const inside = name => all().filter(t => folderOf(t) === name);
      function toggle(name) {
        F.shut = F.shut.includes(name) ? F.shut.filter(n => n !== name) : F.shut.concat(name);
        save();
      }
      function addFolder(name) {
        if (!name || folders().includes(name)) return false;
        F.order = folders().concat(name);
        save();
        return true;
      }
      function move(id, name) {
        const t = all().find(x => x.id === id);
        if (!t) return;
        if (name === t.group) delete F.at[id];
        else F.at[id] = name;
        F.shut = F.shut.filter(n => n !== name);
        save();
      }
      function rename(old, name) {
        if (!name || name === old || folders().includes(name)) return false;
        const order = folders().map(n => (n === old ? name : n));
        inside(old).forEach(t => (F.at[t.id] = name));
        F.order = order;
        F.shut = F.shut.map(n => (n === old ? name : n));
        save();
        return true;
      }
      /* 폴더 지우기: 옮겨 온 프레임은 제 폴더로 돌아간다. 원래 그 폴더의 것이 남으면 폴더도 남는다 */
      function drop(name) {
        inside(name).forEach(t => delete F.at[t.id]);
        F.order = F.order.filter(n => n !== name);
        save();
      }
      function shift(name, d) {
        const order = folders(),
          i = order.indexOf(name),
          j = i + d;
        if (i < 0 || j < 0 || j >= order.length) return;
        [order[i], order[j]] = [order[j], order[i]];
        F.order = order;
        save();
      }
      function addMine(name, look) {
        const id = 'u' + newId();
        F.mine.push({ id, n: name, base: look.theme, hue: look.hue || 0, ...(look.theme === 'plain' ? { color: look.color } : {}) });
        save();
        return id;
      }
      function delMine(id) {
        F.mine = F.mine.filter(m => m.id !== id);
        delete F.at[id];
        save();
      }
      function reset() {
        F.at = {};
        F.order = [];
        F.shut = [];
        save();
      }
      return {
        all,
        folderOf,
        folders,
        inside,
        toggle,
        addFolder,
        move,
        rename,
        drop,
        shift,
        addMine,
        delMine,
        reset,
        shut: n => F.shut.includes(n),
        rev: () => rev
      };
    })();
    const stPicked = () => STF.all().find(t => t.id === (ST.pick || ST.theme)) || STF.all().find(t => t.id === ST.theme);
    let stDrawn = '',
      stEditing = false;
    function standButton(t) {
      const b = el('button');
      b.type = 'button';
      b.dataset.v = t.id;
      b.append(OM_STANDEE.sample(t.base || t.id, 120, t.color || ST.color, t.hue), el('span', null, t.name));
      if (t.sub) b.append(el('small', null, t.sub));
      return b;
    }
    function folderHead(name, n, open, at, last) {
      const head = el('div', 'stg'),
        fold = el('button', 'stfold', (open ? '▾ ' : '▸ ') + name);
      fold.type = 'button';
      fold.dataset.fold = name;
      fold.setAttribute('aria-expanded', open ? 'true' : 'false');
      fold.append(el('small', null, String(n)));
      head.append(fold);
      if (!stEditing) return head;
      [
        ['up', '↑', '위로', at === 0],
        ['down', '↓', '아래로', at === last],
        ['ren', '이름', '폴더 이름 바꾸기', false],
        ['del', '×', '폴더 지우기 — 옮겨 온 프레임은 제 폴더로 돌아가요', false]
      ].forEach(([act, text, title, off]) => {
        const b = el('button', 'tiny', text);
        b.type = 'button';
        b.dataset.fact = act;
        b.dataset.folder = name;
        b.title = title;
        b.setAttribute('aria-label', name + ' ' + title);
        b.disabled = off;
        head.append(b);
      });
      return head;
    }
    // 본보기는 목록이 달라질 때만 다시 그린다(빛깔 · 폴더 · 찾는 글 · 정리 모드). 접힌 폴더의 본보기는 그리지 않는다
    function drawStandList() {
      const find = $('stFind').value.trim().toLowerCase(),
        key = [ST.color, STF.rev(), find, stEditing].join('|');
      if (stDrawn === key) return;
      stDrawn = key;
      const box = $('stList'),
        names = STF.folders();
      box.textContent = '';
      names.forEach((name, i) => {
        const list = STF.inside(name).filter(t => !find || (t.name + ' ' + t.sub + ' ' + name).toLowerCase().includes(find));
        if (find && !list.length) return;
        const open = !!find || !STF.shut(name);
        box.append(folderHead(name, list.length, open, i, names.length - 1));
        if (!open) return;
        const grid = el('div', 'sts');
        grid.append(...list.map(standButton));
        if (!list.length) grid.append(el('span', 'small muted', '비어 있어요 — 프레임을 고르고 「옮기기」'));
        box.append(grid);
      });
      if (!box.children.length) box.append(el('span', 'small muted', '찾는 프레임이 없어요'));
      $('stMove').replaceChildren(...names.map(n => new Option(n, n)));
    }
    function renameFolder(name) {
      const head = [...$('stList').querySelectorAll('[data-fold]')].find(b => b.dataset.fold === name),
        box = el('input');
      box.type = 'text';
      box.value = name;
      box.maxLength = 20;
      box.setAttribute('aria-label', name + ' 폴더의 새 이름');
      let closed = false;
      const done = ok => {
        if (closed) return;
        closed = true;
        if (ok && !STF.rename(name, box.value.trim()) && box.value.trim() !== name) cutMsg('같은 이름의 폴더가 있거나 이름이 비었어요.', 'err');
        stDrawn = '';
        syncStand();
      };
      box.onkeydown = e => {
        if (e.key === 'Enter') done(true);
        if (e.key === 'Escape') done(false);
      };
      box.onblur = () => done(true);
      head.replaceWith(box);
      box.focus();
      box.select();
    }
    const FOLDER_ACT = { up: n => STF.shift(n, -1), down: n => STF.shift(n, 1), ren: renameFolder, del: n => STF.drop(n) };
    function pickStand(id) {
      const t = STF.all().find(x => x.id === id);
      if (!t) return;
      Object.assign(ST, { theme: t.base || t.id, hue: t.hue || 0, pick: t.id }, t.color ? { color: t.color } : {});
      $('stCol').value = ST.color;
      setStand('pick', t.id);
    }
    function syncStand() {
      const on = isStand(),
        it = imgs[ci];
      $('standBox').hidden = !on;
      $('ringBox').hidden = on;
      if (!on) return;
      const picked = stPicked();
      drawStandList();
      press($('stList'), picked ? picked.id : '');
      press($('stPop'), ST.pop);
      press($('stBack'), ST.back);
      $('stName').textContent = picked ? picked.name + (ST.hue && !picked.base ? ' · 빛깔 ' + ST.hue + '°' : '') : '';
      $('stColRow').hidden = ST.theme !== 'plain';
      $('stHueRow').hidden = $('stHue').hidden = ST.theme === 'plain';
      $('stHue').value = ST.hue || 0;
      $('stHueV').textContent = ST.hue ? ST.hue + '°' : '그대로';
      $('stMineRow').hidden = !(ST.hue || ST.theme === 'plain') || !!(picked && picked.base);
      $('stEdit').setAttribute('aria-pressed', stEditing ? 'true' : 'false');
      $('stEdBox').hidden = !stEditing;
      $('stMineDel').hidden = !(picked && picked.base);
      if (picked) $('stMove').value = STF.folderOf(picked);
      $('stBackColRow').hidden = ST.back !== 'color';
      $('stRimV').textContent = ST.rim ? String(ST.rim) : '없음';
      $('stHint').hidden = !it || !!it.mask || it.srcAlpha;
      $('stCut').disabled = $('bgOne').disabled;
    }
    function setStand(k, v) {
      ST[k] = v;
      ls.set('stand', ST);
      changed();
    }
    $('stList').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.v) return pickStand(b.dataset.v);
      if (b.dataset.fold) STF.toggle(b.dataset.fold);
      else FOLDER_ACT[b.dataset.fact](b.dataset.folder);
      if (b.dataset.fact !== 'ren') syncStand();
    };
    $('stFind').oninput = syncStand;
    $('stEdit').onclick = () => {
      stEditing = !stEditing;
      syncStand();
    };
    $('stMoveGo').onclick = () => {
      const t = stPicked();
      if (t) STF.move(t.id, $('stMove').value);
      syncStand();
    };
    $('stFolderAdd').onclick = () => {
      const name = $('stFolderName').value.trim();
      if (!STF.addFolder(name)) return cutMsg(name ? '같은 이름의 폴더가 있어요.' : '폴더 이름을 적어 주세요.', 'err');
      $('stFolderName').value = '';
      syncStand();
    };
    $('stReset').onclick = () => {
      STF.reset();
      syncStand();
    };
    $('stMineDel').onclick = () => {
      const t = stPicked();
      if (!t || !t.base) return;
      STF.delMine(t.id);
      setStand('pick', t.base);
    };
    $('stHue').oninput = e => {
      ST.pick = ST.theme;
      setStand('hue', +e.target.value);
    };
    $('stMineAdd').onclick = () => {
      const name = $('stMineName').value.trim();
      if (!name) return $('stMineName').focus();
      $('stMineName').value = '';
      setStand('pick', STF.addMine(name, ST));
    };
    $('stPop').onclick = e => {
      const b = e.target.closest('button');
      if (b) setStand('pop', b.dataset.v);
    };
    $('stBack').onclick = e => {
      const b = e.target.closest('button');
      if (b) setStand('back', b.dataset.v);
    };
    $('stCol').value = ST.color;
    $('stCol').oninput = e => setStand('color', e.target.value);
    $('stBackCol').value = ST.backCol;
    $('stBackCol').oninput = e => setStand('backCol', e.target.value);
    $('stRim').value = ST.rim;
    $('stRim').oninput = e => setStand('rim', +e.target.value);
    $('stCut').onclick = () => $('bgOne').click();

    // ----- 설정
    function seg(id, cb) {
      $(id).addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        press($(id), b.dataset.v);
        cb(b.dataset.v);
      });
    }
    // 모양을 바꾸면 손대지 않은 구도는 새 모양에 맞춰 다시 잡고, 손댄 구도는 넓이만 비슷하게 유지
    function setShape(v) {
      const keep = imgs.map(it => [it, it.auto && pose(it) === it.auto, aspect(it)]);
      co.shape = v;
      keep.forEach(([it, auto, old]) => {
        if (auto) setAuto(it, isStand() && it.autoKind === 'all' ? 'stand' : !isStand() && it.autoKind === 'stand' ? 'all' : it.autoKind);
        else it.cw *= Math.sqrt(aspect(it) / old);
      });
    }
    seg('shapeSeg', v => {
      setShape(v);
      changed();
      renderStrip();
    });
    seg('sizeSeg', v => {
      co.outW = +v;
      syncSet();
      changed();
    });
    $('sizeNum').oninput = e => {
      const v = e.target.value === '' ? 0 : Math.round(+e.target.value);
      if (v && !(v >= 16 && v <= 8192)) return;
      co.outW = v;
      press($('sizeSeg'), String(v));
      changed();
    };
    $('bgOn').onchange = e => {
      co.bgOn = e.target.checked;
      changed();
    };
    $('bgCol').oninput = e => {
      co.bgCol = e.target.value;
      co.bgOn = $('bgOn').checked = true;
      changed();
    };
    $('ringOn').onchange = e => {
      co.ringOn = e.target.checked;
      changed();
    };
    $('ringCol').oninput = e => {
      co.ringCol = e.target.value;
      co.ringOn = $('ringOn').checked = true;
      changed();
    };
    $('ringW').oninput = e => {
      co.ringW = +e.target.value;
      $('ringWV').textContent = co.ringW + '%';
      changed();
    };
    // 고른 값(co)을 화면의 단추 · 칸에 비추기
    function syncSet() {
      press($('shapeSeg'), co.shape);
      press($('sizeSeg'), String(co.outW));
      $('sizeNum').value = co.outW || '';
      $('bgOn').checked = co.bgOn;
      $('bgCol').value = co.bgCol;
      $('ringOn').checked = co.ringOn;
      $('ringCol').value = co.ringCol;
      $('ringW').value = co.ringW;
      $('ringWV').textContent = co.ringW + '%';
    }
    // 저장할 이름: 장마다 따로, 기본은 불러온 파일 이름
    $('saveName').oninput = e => {
      const it = imgs[ci];
      if (!it) return;
      it.name = e.target.value;
      const lbl = it.thumb && it.thumb.parentNode && it.thumb.parentNode.querySelector('span');
      if (lbl) {
        lbl.textContent = it.name || it.orig;
        lbl.parentNode.title = it.name || it.orig;
      }
      settle();
    };

    // ----- PC에 저장: 확장자·품질, 저장 폴더(고르면 그 폴더에 바로, 아니면 다운로드 폴더)
    const FMT = { png: { mime: 'image/png', ext: 'png' }, webp: { mime: 'image/webp', ext: 'webp' }, jpg: { mime: 'image/jpeg', ext: 'jpg' } };
    co.fmt = ['png', 'webp', 'jpg'].includes(ls.get('cutFmt')) ? ls.get('cutFmt') : 'png';
    co.q = +(ls.get('cutQ') || 92);
    function syncFmt() {
      $('fmt').value = co.fmt;
      $('q').value = co.q;
      $('q').hidden = co.fmt === 'png';
      $('fmtNote').hidden = co.fmt !== 'jpg';
      $('qV').textContent = co.fmt === 'png' ? '' : `품질 ${co.q}`;
      $('extLbl').textContent = '.' + FMT[co.fmt].ext;
    }
    $('fmt').onchange = e => {
      co.fmt = e.target.value;
      ls.set('cutFmt', co.fmt);
      syncFmt();
    };
    $('q').oninput = e => {
      co.q = +e.target.value;
      ls.set('cutQ', co.q);
      syncFmt();
    };
    syncFmt();
    const outName = (it, tail) => safeName((it.name.trim() || it.orig) + (tail ? '_' + tail : '')) + '.' + FMT[co.fmt].ext;
    const toBlob = (c, mime, q) => new Promise(r => c.toBlob(r, mime, q));
    // 지금 설정으로 그린 판. JPG 는 투명이 안 되니 바닥을 칠한다
    function makeCanvas(it, fmt = co.fmt) {
      const c = renderOut(it, outW(it));
      if (fmt !== 'jpg') return c;
      const j = document.createElement('canvas');
      j.width = c.width;
      j.height = c.height;
      const x = j.getContext('2d');
      x.fillStyle = co.bgOn ? co.bgCol : '#ffffff';
      x.fillRect(0, 0, j.width, j.height);
      x.drawImage(c, 0, 0);
      return j;
    }
    const makeBlob = it => toBlob(makeCanvas(it), FMT[co.fmt].mime, co.q / 100);
    function saveLocal(name, blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    // 저장 폴더 기억 (브라우저 IndexedDB에 폴더 손잡이만 보관)
    const idb = (mode, fn) =>
      new Promise((res, rej) => {
        const o = indexedDB.open('dbxup', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('kv');
        o.onsuccess = () => {
          const tx = o.result.transaction('kv', mode),
            r = fn(tx.objectStore('kv'));
          tx.oncomplete = () => res(r && r.result);
          tx.onerror = () => rej(tx.error);
        };
        o.onerror = () => rej(o.error);
      });
    let dir = null;
    function showDir() {
      $('dirLbl').textContent = dir ? dir.name : '다운로드 폴더';
      $('clearDir').hidden = !dir;
    }
    if (!window.showDirectoryPicker) $('pickDir').hidden = true;
    else
      idb('readonly', st => st.get('cutDir'))
        .then(h => {
          if (h) {
            dir = h;
            showDir();
          }
        })
        .catch(() => {});
    $('pickDir').onclick = async () => {
      try {
        dir = await showDirectoryPicker({ id: 'portrait', mode: 'readwrite' });
        idb('readwrite', st => st.put(dir, 'cutDir')).catch(() => {});
        showDir();
        cutMsg('');
      } catch (e) {
        if (e.name !== 'AbortError') cutMsg('폴더를 고르지 못했어요: ' + e.message, 'err');
      }
    };
    $('clearDir').onclick = () => {
      dir = null;
      idb('readwrite', st => st.delete('cutDir')).catch(() => {});
      showDir();
    };
    async function dirReady() {
      if (!dir) return false;
      try {
        if ((await dir.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
        return (await dir.requestPermission({ mode: 'readwrite' })) === 'granted';
      } catch {
        return false;
      }
    }
    async function writeToDir(name, blob) {
      const dot = name.lastIndexOf('.'),
        stem = name.slice(0, dot),
        ext = name.slice(dot);
      let n = name,
        k = 2;
      for (;;) {
        try {
          await dir.getFileHandle(n);
          n = `${stem}_${k++}${ext}`;
        } catch {
          break;
        }
      } // 같은 이름이 있으면 _2, _3…
      const fh = await dir.getFileHandle(n, { create: true }),
        w = await fh.createWritable();
      await w.write(blob);
      await w.close();
      return n;
    }
    // files = [{ name, blob }]. 고른 폴더가 있으면 거기에, 없으면 다운로드 폴더에(여러 장이면 ZIP 하나로)
    async function saveFiles(files, zipName) {
      try {
        if (await dirReady()) {
          let last = '';
          for (const f of files) last = await writeToDir(f.name, f.blob);
          return cutMsg(files.length > 1 ? `「${dir.name}」에 ${files.length}장 저장했어요.` : `「${dir.name}」에 ${last} 저장했어요.`, 'ok');
        }
        if (files.length === 1) {
          saveLocal(files[0].name, files[0].blob);
          return cutMsg(`${files[0].name}을(를) 다운로드 폴더에 저장했어요.`, 'ok');
        }
        const used = new Set(),
          out = [];
        for (const f of files) {
          let n = f.name,
            k = 2;
          while (used.has(n)) n = f.name.replace(/(\.[a-z]+)$/, `_${k++}$1`);
          used.add(n);
          out.push({ name: n, data: new Uint8Array(await f.blob.arrayBuffer()) });
        }
        saveLocal(zipName + '.zip', makeZip(out));
        cutMsg(`${files.length}장을 ZIP 하나로 다운로드 폴더에 저장했어요.`, 'ok');
      } catch (e) {
        cutMsg('저장하지 못했어요: ' + e.message, 'err');
      }
    }
    $('saveOne').onclick = async () => {
      const it = imgs[ci];
      if (it) saveFiles([{ name: outName(it), blob: await makeBlob(it) }]);
    };
    $('saveAll').onclick = async () => {
      const files = [];
      for (const it of imgs) files.push({ name: outName(it), blob: await makeBlob(it) });
      if (files.length) saveFiles(files, `portraits_${co.outW ? co.outW + 'px' : '원본'}`);
    };
    // 압축 없이 묶는 ZIP (PNG는 이미 압축돼 있음). 한글 이름을 위해 UTF-8 플래그를 켬
    const CRC = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })();
    function crc32(d) {
      let c = 0xffffffff;
      for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    }
    function makeZip(files) {
      const enc = new TextEncoder(),
        parts = [],
        central = [];
      let off = 0;
      const now = new Date(),
        dt = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1),
        dd = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      for (const f of files) {
        const nm = enc.encode(f.name),
          crc = crc32(f.data),
          sz = f.data.length;
        const lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 0x04034b50, true);
        lh.setUint16(4, 20, true);
        lh.setUint16(6, 0x0800, true);
        lh.setUint16(10, dt, true);
        lh.setUint16(12, dd, true);
        lh.setUint32(14, crc, true);
        lh.setUint32(18, sz, true);
        lh.setUint32(22, sz, true);
        lh.setUint16(26, nm.length, true);
        parts.push(lh, nm, f.data);
        const ch = new DataView(new ArrayBuffer(46));
        ch.setUint32(0, 0x02014b50, true);
        ch.setUint16(4, 20, true);
        ch.setUint16(6, 20, true);
        ch.setUint16(8, 0x0800, true);
        ch.setUint16(12, dt, true);
        ch.setUint16(14, dd, true);
        ch.setUint32(16, crc, true);
        ch.setUint32(20, sz, true);
        ch.setUint32(24, sz, true);
        ch.setUint16(28, nm.length, true);
        ch.setUint32(42, off, true);
        central.push(ch, nm);
        off += 30 + nm.length + sz;
      }
      const csz = central.reduce((s, p) => s + p.byteLength, 0),
        end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true);
      end.setUint16(8, files.length, true);
      end.setUint16(10, files.length, true);
      end.setUint32(12, csz, true);
      end.setUint32(16, off, true);
      return new Blob([...parts, ...central, end], { type: 'application/zip' });
    }

    // ----- 자주 쓰는 설정: 이름을 누르면 그 설정으로, 체크한 것은 「한 번에 저장」
    // 12-22 망령(1묶음) 「그림 하나로 토큰 · 초상 · 스탠딩을 한 번에」. kind = face(얼굴 쪽 구도) · all(전신)
    const SET_KEYS = ['shape', 'outW', 'bgOn', 'bgCol', 'ringOn', 'ringCol', 'ringW'];
    const setNow = () => Object.fromEntries(SET_KEYS.map(k => [k, co[k]]));
    const PRESET = (() => {
      const plain = { bgOn: false, bgCol: '#2b3440', ringOn: false, ringCol: '#2350d8', ringW: 4 };
      const BASIC = [
        { name: '토큰', kind: 'face', on: true, set: { ...plain, shape: 'circle', outW: 256 } },
        { name: '초상', kind: 'face', on: true, set: { ...plain, shape: 'square', outW: 512 } },
        { name: '스탠딩', kind: 'all', on: true, set: { ...plain, shape: 'fit', outW: 0 } }
      ];
      const SHAPES = { orig: '원본 비율', fit: '여백 없이', square: '정사각', circle: '원형', p34: '3:4', p23: '2:3', stand: '스탠디' };
      const list = ls.get('cutPresets') || BASIC;
      const save = () => ls.set('cutPresets', list);
      const picked = () => list.filter(p => p.on);
      const note = s => `${SHAPES[s.shape]} ${s.outW || '원본'}${s.ringOn ? ' · 테두리' : ''}${s.bgOn ? ' · 배경' : ''}`;

      function row(p) {
        const r = el('div', 'preset'),
          cb = el('input');
        cb.type = 'checkbox';
        cb.checked = !!p.on;
        cb.title = '한 번에 저장할 때 넣기';
        cb.setAttribute('aria-label', p.name + ' 넣기');
        cb.onchange = () => {
          p.on = cb.checked;
          save();
          sync();
        };
        const b = el('button', 'quiet');
        b.type = 'button';
        b.title = '이 설정으로 바꾸기';
        b.append(el('b', null, p.name), el('small', null, note(p.set)));
        b.onclick = () => apply(p);
        const x = el('button', 'tiny', '×');
        x.type = 'button';
        x.title = p.name + ' 지우기';
        x.onclick = () => {
          list.splice(list.indexOf(p), 1);
          save();
          render();
        };
        r.append(cb, b, x);
        return r;
      }
      function render() {
        $('presetList').replaceChildren(...list.map(row));
        sync();
      }
      function sync() {
        const n = picked().length;
        $('saveSet').textContent = `고른 ${n}가지 한 번에 저장`;
        $('saveSet').disabled = $('sendSet').disabled = !n || !imgs.length;
      }
      function apply(p) {
        setShape(p.set.shape);
        Object.assign(co, p.set);
        if (p.stand) Object.assign(ST, { hue: 0, pick: '' }, p.stand);
        const it = imgs[ci];
        if (it && it.auto && pose(it) === it.auto) setAuto(it, kindFor(p));
        syncSet();
        changed();
        renderStrip();
      }
      const kindFor = p => (p.kind === 'all' && p.set.shape === 'stand' ? 'stand' : p.kind);
      // 이 설정으로 한 장 그리기. 손으로 맞춘 얼굴 구도는 그대로 쓰고, 아니면 설정에 맞는 구도를 새로 잡는다. 끝나면 전부 제자리로
      function draw(it, p) {
        const keepCo = { ...co },
          keepSt = { ...ST },
          keepIt = { cx: it.cx, cy: it.cy, cw: it.cw, rot: it.rot, flip: it.flip, auto: it.auto, autoKind: it.autoKind, hadAlpha: it.hadAlpha };
        const byHand = p.kind === 'face' && (it.autoKind === 'face' || pose(it) !== it.auto),
          old = aspect(it);
        try {
          Object.assign(co, p.set);
          if (p.stand) Object.assign(ST, { hue: 0, pick: '' }, p.stand);
          if (byHand) it.cw *= Math.sqrt(aspect(it) / old);
          else {
            setAuto(it, kindFor(p));
            it.flip = keepIt.flip;
          }
          return makeCanvas(it, co.fmt);
        } finally {
          Object.assign(co, keepCo);
          Object.assign(ST, keepSt);
          Object.assign(it, keepIt);
        }
      }
      async function files(it, png) {
        const f = png ? FMT.png : FMT[co.fmt],
          out = [];
        for (const p of picked()) {
          const c = draw(it, p);
          out.push({ name: outName(it, p.name).replace(/\.\w+$/, '.' + f.ext), blob: await toBlob(c, f.mime, co.q / 100) });
        }
        return out;
      }
      /* 12-25 망령 「스탠디도 넣어둔거지? 프레임」: 도구에 한 번에 돌려줄 때 스탠디 모양을 보고 있으면, 「토큰」은 설정의 동그라미 대신 지금 화면의 스탠디 그대로 */
      async function toolFiles(it) {
        const out = await files(it, true);
        if (!isStand()) return out;
        const name = outName(it, '토큰').replace(/\.\w+$/, '.png');
        const tok = { name, blob: await toBlob(makeCanvas(it, 'png'), 'image/png') };
        return [tok, ...out.filter(f => f.name !== name)];
      }
      $('presetAdd').onclick = () => {
        const name = $('presetName').value.trim();
        if (!name) return $('presetName').focus();
        const it = imgs[ci],
          whole = ['orig', 'fit'].includes(co.shape) || (it && it.autoKind !== 'face' && pose(it) === it.auto);
        const p = { name, kind: whole ? 'all' : 'face', on: true, set: setNow(), ...(isStand() ? { stand: { ...ST } } : {}) },
          at = list.findIndex(x => x.name === name);
        if (at < 0) list.push(p);
        else list[at] = p;
        $('presetName').value = '';
        save();
        render();
      };
      $('presetName').onkeydown = e => {
        if (e.key === 'Enter') $('presetAdd').click();
      };
      $('saveSet').onclick = async () => {
        const it = imgs[ci];
        if (it) saveFiles(await files(it), safeName(it.name || it.orig));
      };
      return { render, sync, files, toolFiles };
    })();

    // ----- 웹툴로 보내기: 늘 PNG 로 (투명 유지 · 웹툴이 올릴 때 작게 바꾼다)
    $('sendOne').hidden = $('sendSet').hidden = !env.send;
    $('sendOne').onclick = () => {
      const it = imgs[ci];
      if (it) env.send(async () => [{ name: it.name.trim() || it.orig, blob: await toBlob(renderOut(it, outW(it)), 'image/png') }]);
    };
    $('sendSet').onclick = () => {
      const it = imgs[ci];
      if (it) env.send(async () => (await PRESET.files(it, true)).map(f => ({ ...f, name: f.name.replace(/\.\w+$/, '') })));
    };

    // ----- 붓: 배경 지우기가 놓친 곳을 손으로. 마스크(흰색 = 남김)에 칠하고, 문지르는 동안은 it.live 에 바로 보여 준다
    const BRUSH = (() => {
      const MAX = 1536; // 마스크 긴 변
      let mode = '',
        space = false,
        stroke = null,
        at = null;
      const size = () => +$('brushSize').value * (window.devicePixelRatio || 1); // 화면에서의 지름
      const toImg = (it, p) => {
        const f = frameRect(),
          [qx, qy] = toImgDelta(it, p[0] - f.x - f.w / 2, p[1] - f.y - f.h / 2, f.w / it.cw);
        return [it.cx + qx, it.cy + qy];
      };
      const copyOf = (img, w, h, fill) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        if (img) g.drawImage(img, 0, 0, w, h);
        else {
          g.fillStyle = fill;
          g.fillRect(0, 0, w, h);
        }
        return c;
      };
      function line(c, a, b, width, style, op) {
        const g = c.getContext('2d');
        g.save();
        g.globalCompositeOperation = op || 'source-over';
        g.strokeStyle = style;
        g.lineWidth = width;
        g.lineCap = g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(...a);
        g.lineTo(b[0] + 0.01, b[1]);
        g.stroke();
        g.restore();
      }
      function dab(p) {
        const { it, erase, mask, live, pat } = stroke,
          a = stroke.last || p,
          W = it.src.naturalWidth,
          d = size() / (frameRect().w / it.cw);
        const km = mask.width / W,
          kl = live.width / W,
          on = (q, k) => [q[0] * k, q[1] * k];
        line(mask, on(a, km), on(p, km), d * km, erase ? '#000' : '#fff');
        line(live, on(a, kl), on(p, kl), d * kl, erase ? '#000' : pat, erase ? 'destination-out' : 'source-over');
        stroke.last = p;
        draw();
      }
      function begin(it, p, flip) {
        HIST.mark();
        const W = it.src.naturalWidth,
          H = it.src.naturalHeight,
          k = Math.min(1, MAX / Math.max(W, H)),
          w = Math.round(W * k),
          h = Math.round(H * k);
        const live = copyOf(it.live || it.img, w, h);
        stroke = {
          it,
          erase: (mode === 'erase') !== flip,
          mask: copyOf(it.mask, w, h, '#fff'),
          live,
          pat: live.getContext('2d').createPattern(copyOf(it.src, w, h), 'no-repeat'),
          last: null
        };
        it.live = live;
        dab(toImg(it, p));
      }
      function start(it, p, flip) {
        if (!mode || space || !it) return false;
        begin(it, p, flip);
        return true;
      }
      function move(p) {
        if (!stroke) return false;
        dab(toImg(stroke.it, p));
        return true;
      }
      function end() {
        if (!stroke) return;
        const { it, mask } = stroke;
        stroke = null;
        it.mask = mask;
        BG.compose(it)
          .then(() => {
            reapply(it);
            renderStrip();
            changed();
          })
          .catch(e => cutMsg(e.message, 'err'));
      }
      function drawCursor(ctx, dpr) {
        if (!mode || !at || !imgs[ci]) return;
        ctx.save();
        ctx.beginPath();
        ctx.arc(at[0], at[1], size() / 2, 0, Math.PI * 2);
        ctx.lineWidth = 3 * dpr;
        ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.stroke();
        ctx.lineWidth = 1.5 * dpr;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.restore();
      }
      function hover(p) {
        at = p;
        if (mode && !stroke) draw();
      }
      const label = () => {
        $('brushV').textContent = $('brushSize').value;
      };
      function set(v) {
        mode = v;
        press($('brushSeg'), v);
        $('brushOpt').hidden = !v;
        stage.classList.toggle('brush', !!v);
        draw();
      }
      seg('brushSeg', set);
      $('brushSize').value = ls.get('brush') || 40;
      label();
      $('brushSize').oninput = e => {
        ls.set('brush', +e.target.value);
        label();
      };
      stage.addEventListener('pointerleave', () => {
        at = null;
        if (mode) draw();
      });
      const onSpace = down => e => {
        if (e.code !== 'Space' || !mode || !isOpen() || e.target.matches('input,select,textarea')) return;
        space = down;
        e.preventDefault();
      };
      document.addEventListener('keydown', onSpace(true));
      document.addEventListener('keyup', onSpace(false));
      return { start, move, end, hover, drawCursor };
    })();

    // ----- 같은 그림 하나 더 · 모두 빼기
    function duplicate() {
      const it = imgs[ci];
      if (!it) return;
      HIST.mark();
      const base = (it.name || it.orig).replace(/_\d+$/, ''),
        names = new Set(imgs.map(x => x.name));
      let n = 2;
      while (names.has(`${base}_${n}`)) n++;
      imgs.splice(ci + 1, 0, { ...it, id: newId(), name: `${base}_${n}`, thumb: null, live: null });
      select(ci + 1);
    }
    $('dupBtn').onclick = duplicate;
    $('clearAll').onclick = () => {
      HIST.mark(); // 손을 멈추기 전에 누르면 앞 손질과 한 장으로 합쳐져 되돌릴 때 같이 사라진다
      imgs.length = 0;
      select(-1);
      cutMsg('모두 뺐어요. 잘못 눌렀으면 Ctrl+Z로 되돌려요.', 'ok');
    };

    // ----- 되돌리기: 손을 멈출 때마다(settle) 구도 · 설정 · 그림 목록을 한 장씩 남긴다. 그림과 마스크는 고칠 때마다 새로 만들므로 가리키기만 하면 된다
    const HIST = (() => {
      const MAX = 60,
        MAX_MASKS = 12; // 마스크는 한 장에 몇 MB 라 따로 센다
      const FIELDS = ['cx', 'cy', 'cw', 'rot', 'flip', 'name', 'auto', 'autoKind', 'mask', 'hard', 'img', 'hadAlpha'];
      let list = [],
        pos = -1;
      const shot = () => ({ set: setNow(), st: { ...ST }, ci, imgs: imgs.map(it => ({ it, v: FIELDS.map(k => it[k]) })) });
      const same = (a, b) =>
        JSON.stringify([a.set, a.st]) === JSON.stringify([b.set, b.st]) &&
        a.imgs.length === b.imgs.length &&
        a.imgs.every((x, i) => x.it === b.imgs[i].it && x.v.every((y, k) => y === b.imgs[i].v[k]));
      const masks = () => new Set(list.flatMap(s => s.imgs.map(x => x.v[FIELDS.indexOf('mask')])).filter(Boolean)).size;
      function mark() {
        const s = shot();
        if (pos >= 0 && same(s, list[pos])) {
          list[pos].ci = ci;
          return;
        }
        list = [...list.slice(0, pos + 1), s];
        while (list.length > MAX || (list.length > 2 && masks() > Math.max(MAX_MASKS, imgs.length * 2))) list.shift();
        pos = list.length - 1;
        sync();
      }
      function go(d) {
        mark(); // 아직 안 남긴 마지막 손질부터 남기고
        const s = list[pos + d];
        if (!s) return;
        pos += d;
        Object.assign(co, s.set);
        Object.assign(ST, s.st);
        imgs.length = 0;
        s.imgs.forEach(x => {
          FIELDS.forEach((k, i) => {
            x.it[k] = x.v[i];
          });
          x.it.live = null;
          x.it.ver = (x.it.ver || 0) + 1;
          imgs.push(x.it);
        });
        syncSet();
        select(Math.min(s.ci < 0 ? 0 : s.ci, imgs.length - 1));
        sync();
      }
      function sync() {
        $('undoBtn').disabled = pos < 1;
        $('redoBtn').disabled = pos >= list.length - 1;
      }
      $('undoBtn').onclick = () => go(-1);
      $('redoBtn').onclick = () => go(1);
      document.addEventListener('keydown', e => {
        if (!isOpen() || !(e.ctrlKey || e.metaKey) || e.target.matches('input[type=text],input[type=number],textarea')) return;
        const k = e.key.toLowerCase(),
          d = k === 'y' || (k === 'z' && e.shiftKey) ? 1 : k === 'z' ? -1 : 0;
        if (d) {
          e.preventDefault();
          go(d);
        }
      });
      return { mark, sync };
    })();

    // ----- 기억하기: 설정은 늘, 그림은 env.keep 일 때만. 다음에 열면 하던 그대로
    const KEEP = (() => {
      const LIST = 'cutList',
        MAX = 40,
        src = id => 'cutSrc:' + id,
        msk = id => 'cutMask:' + id;
      const stored = new Map(); // id → 저장해 둔 마스크(없으면 null)
      let chain = Promise.resolve(),
        on = false;
      const put = (k, v) => idb('readwrite', st => st.put(v, k)),
        del = k => idb('readwrite', st => st.delete(k)),
        get = k => idb('readonly', st => st.get(k));
      async function saveOneImg(it) {
        if (!stored.has(it.id)) {
          await put(src(it.id), it.blob);
          stored.set(it.id, null);
        }
        if (stored.get(it.id) === it.mask) return;
        if (it.mask) await put(msk(it.id), await toBlob(it.mask, 'image/png'));
        else await del(msk(it.id));
        stored.set(it.id, it.mask);
      }
      async function saveImgs() {
        const list = imgs.filter(it => it.blob).slice(-MAX),
          ids = new Set(list.map(it => it.id));
        for (const it of list) await saveOneImg(it);
        await put(
          LIST,
          list.map(({ id, name, orig, cx, cy, cw, rot, flip, auto, autoKind, hard, mask }) => ({
            id,
            name,
            orig,
            cx,
            cy,
            cw,
            rot,
            flip,
            auto,
            autoKind,
            hard,
            masked: !!mask
          }))
        );
        for (const id of [...stored.keys()])
          if (!ids.has(id)) {
            await del(src(id));
            await del(msk(id));
            stored.delete(id);
          }
      }
      const save = () => {
        if (on) chain = chain.then(saveImgs).catch(() => {});
      };
      const load = blob =>
        new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = rej;
          im.src = URL.createObjectURL(blob);
        });
      async function openOne(x) {
        const blob = await get(src(x.id));
        if (!blob) return null;
        const img = await load(blob),
          { masked, ...rest } = x,
          it = { ...rest, blob, img, src: img, mask: null, thumb: null };
        const keep = pose(it);
        autoFit(it);
        it.srcAlpha = it.hadAlpha;
        [it.cx, it.cy, it.cw, it.rot, it.flip] = [x.cx, x.cy, x.cw, x.rot, x.flip];
        stored.set(x.id, null);
        const mb = masked && (await get(msk(x.id)));
        if (mb) {
          const m = await load(mb),
            c = document.createElement('canvas');
          c.width = m.naturalWidth;
          c.height = m.naturalHeight;
          c.getContext('2d').drawImage(m, 0, 0);
          it.mask = c;
          stored.set(x.id, c);
          await BG.compose(it);
        }
        return pose(it) === keep ? it : null;
      }
      async function restore() {
        if (!env.keep) return;
        try {
          const got = [];
          for (const x of (await get(LIST)) || []) {
            const it = await openOne(x).catch(() => null);
            if (it) got.push(it);
          }
          if (got.length) {
            imgs.unshift(...got);
            select(ci < 0 ? 0 : ci + got.length);
            cutMsg(`지난번에 하던 그림 ${got.length}장을 다시 열었어요.`, 'ok');
          }
        } catch {}
        on = true;
        save();
      }
      return { save, restore };
    })();
    let settleT = 0,
      setKey = 'cutSet';
    function settle() {
      clearTimeout(settleT);
      settleT = setTimeout(() => {
        HIST.mark();
        if (setKey) ls.set(setKey, setNow());
        KEEP.save();
      }, 350);
    }

    Object.assign(co, ls.get(setKey) || {});
    syncSet();
    PRESET.render();
    new ResizeObserver(resize).observe(stage);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
    renderStrip();
    updatePreview();
    HIST.mark();
    HIST.sync();
    KEEP.restore();
    return {
      addFiles,
      makeBlob,
      outName,
      cur: () => imgs[ci],
      all: () => imgs,
      msg: cutMsg,
      // 12-25 망령 「4판 제작기, 세션 노트에 업로더에 있는 기능들 이식」: 자주 쓰는 설정에서 고른 것(토큰 · 초상 · 스탠딩)을 한 번에 — 도구 안에 띄운 자르기 창이 돌려준다
      setFiles: it => PRESET.toolFiles(it),
      // 부르는 쪽이 모양을 정해 준 때는 그 모양을 다음을 위해 기억하지 않는다
      setShape(v) {
        setKey = '';
        setShape(v);
        syncSet();
        changed();
        renderStrip();
      }
    };
  }

  function mount(box, env) {
    box.innerHTML = HTML;
    return start(env);
  }
  return { mount };
})();
