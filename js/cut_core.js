/* 포트레이트 따기 한 벌 — 화면(HTML)과 동작. 쓰는 곳: oremas/cutter/index.html, 그리고 망령 PC 의 「업로더 화면.html」(통째로 들어 있다).
   고칠 때는 이 파일 · js/cut_tidy.js(그림 계산) · js/model_keep.js(모델 받기 · 보관) · css/cut.css · js/standee.js 만 고치고 `node tools/uploader_sync.js "<업로더 화면.html>"` 로 업로더 화면에 옮긴다.
   12-22 망령 「업로더 ui/기능/조작 … bgm도 포트레이트도 양쪽 다」: 두 벌이던 코드를 하나로 모으고 되돌리기 · 기억하기 · 자주 쓰는 설정 · 붓을 더함.
   OM_CUT.mount(box, env) → { addFiles, makeBlob, outName, cur, all, msg, setFiles, setShape }
   12-28 망령 「이 도구(에셋 정리 도구) 기능들을 적절히 추가해서 UI / 조작 / 편의성 모두 다 개선」: 할 일을 두 화면(자르기 · 모양 / 배경 · 조각 지우기)으로 나누고,
   여러 장에 한꺼번에 하는 단추는 그림 띠 바로 아래 한 줄(bulkBar)에 모았다 — 구석에 두면 없는 줄 안다(「일괄 배경 지우기 기능 없어?」).
     env = { ls: {get,set}, open(): 이 화면을 앞으로, isOpen(), dropTarget(node, {files}), send(files)|null: 웹툴로 보내기, keep: 그림을 이 브라우저에 기억할지 }
   12-28 망령 「기존 업로더랑 연계하는 기능도 제대로 넣어둬」: 다른 창이 주소 끝에 ?guest 를 붙여 열고 그림을 맡겼다가 돌려받는다(아래 GUEST — 주고받는 말의 모양도 거기). */
'use strict';
window.OM_CUT = (() => {
  const HTML = `
    <div class="cut" id="cutBox">
      <div class="cut-main">
        <div class="strip" id="cutThumbs"><button class="add" id="cutAdd" type="button">+ 이미지<br>불러오기</button></div>
        <div class="bulk" id="bulkBar">
          <b id="bulkN">모든 그림에 한꺼번에</b>
          <button type="button" class="quiet" id="bgAll">배경 지우기</button>
          <button type="button" class="quiet" id="bgStop" hidden>멈추기</button>
          <button type="button" class="quiet" id="bgRedo" title="고른 모델이 안 돼서 다른 모델로 지운 그림만, 고른 모델로 다시 지워요" hidden></button>
          <button type="button" class="quiet" id="pcAll" title="몸에서 떨어진 조각을 모아 보여 주고, 고른 것만 지워요">조각 지우기</button>
          <button type="button" class="quiet" id="bulkSave">전부 저장 <small id="bulkSaveAs"></small></button>
          <button type="button" class="back" id="guestBack" title="맡은 그림을 지금 저장 설정 그대로, 그림을 보낸 창에 돌려줘요" hidden>돌려주기</button>
          <label class="chk"><input type="checkbox" id="bgAuto"> 불러오면 배경 바로 지우기</label>
        </div>
        <div class="cutstat"><progress id="bgProg" max="1" value="0" hidden></progress><p class="msg" id="bgMsg" role="status"></p><p class="msg" id="cutMsg" role="status"></p></div>
        <div class="cutbar">
          <div class="seg" id="workSeg" role="group" aria-label="할 일">
            <button type="button" data-v="crop" aria-pressed="true">자르기 · 모양</button>
            <button type="button" data-v="trim" aria-pressed="false">배경 · 조각 지우기</button>
          </div>
          <span class="sp"></span>
          <button type="button" class="tiny" id="undoBtn" title="방금 한 일 되돌리기 (Ctrl+Z)">↶ 되돌리기</button>
          <button type="button" class="tiny" id="redoBtn" title="되돌린 것 다시 하기 (Ctrl+Shift+Z)">↷ 다시</button>
          <button type="button" class="tiny" id="dupBtn" title="같은 그림을 하나 더 두고 다른 곳을 따요 (D)">복제</button>
          <button type="button" class="tiny" id="clearAll">모두 빼기</button>
        </div>
        <div class="cutbar only-trim">
          <div class="seg" id="brushSeg" role="group" aria-label="지우는 도구">
            <button type="button" data-v="" aria-pressed="true" title="분홍 조각을 눌러 지워요 (1)">조각 누르기</button>
            <button type="button" data-v="erase" aria-pressed="false" title="문질러 지워요 (2)">지우개</button>
            <button type="button" data-v="keep" aria-pressed="false" title="지운 곳을 문질러 되살려요 (3)">되살리기</button>
          </div>
          <label class="chk" id="brushOpt" hidden>크기 <input type="range" id="brushSize" min="4" max="200" value="40" aria-label="붓 크기"><span class="num" id="brushV"></span></label>
          <span class="small" id="trimHint"></span>
        </div>
        <div class="stagebox">
          <canvas id="cutStage" aria-label="그림 판"></canvas>
          <button type="button" class="tiny only-trim" id="trimFit" title="그림 전체가 보이게 (0)">화면에 맞추기</button>
          <div class="grounds" id="groundSeg" role="group" aria-label="그림 아래 바탕색 — 저장되는 그림에는 안 들어가요">
            <button type="button" data-v="" aria-pressed="true" title="바탕: 체크무늬" aria-label="체크무늬 바탕"></button>
            <button type="button" data-v="#55585d" aria-pressed="false" title="바탕: 회색" aria-label="회색 바탕"></button>
            <button type="button" data-v="#111214" aria-pressed="false" title="바탕: 검정 — 흰 찌꺼기가 잘 보여요" aria-label="검정 바탕"></button>
            <button type="button" data-v="#3f9a5f" aria-pressed="false" title="바탕: 초록 — 흰 옷 · 회색 머리의 구멍이 잘 보여요" aria-label="초록 바탕"></button>
          </div>
        </div>
        <div class="keys only-crop">
          <span><kbd>드래그</kbd> 이동</span><span><kbd>휠</kbd>·<kbd>핀치</kbd> 확대</span><span><kbd>Shift</kbd>+<kbd>휠</kbd> 미세 확대</span><span><kbd>←↑→↓</kbd> 미세 이동</span>
          <span><kbd>Q</kbd><kbd>E</kbd> 회전</span><span><kbd>[</kbd><kbd>]</kbd> 이전·다음</span><span><kbd>Ctrl</kbd>+<kbd>Z</kbd> 되돌리기</span><span><kbd>D</kbd> 복제</span>
        </div>
        <div class="keys only-trim">
          <span><kbd>1</kbd> 조각</span><span><kbd>2</kbd> 지우개</span><span><kbd>3</kbd> 되살리기</span><span><kbd>[</kbd><kbd>]</kbd> 붓 크기</span><span><kbd>Alt</kbd> 붓 반대로</span>
          <span><kbd>휠</kbd>·<kbd>핀치</kbd> 확대</span><span><kbd>오른쪽 버튼</kbd>·<kbd>Space</kbd> 끌기 이동</span><span><kbd>←</kbd><kbd>→</kbd> 이전·다음</span><span><kbd>Ctrl</kbd>+<kbd>Z</kbd> 되돌리기</span>
        </div>
        <p class="small muted">여러 장이나 폴더째로 끌어다 놓아도 돼요. 핀터레스트 등에서 이미지를 복사했으면 Ctrl+V. 원본 파일은 바뀌지 않아요.</p>
      </div>
      <div class="cut-side">
        <div class="col only-crop">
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
            <div class="row"><span class="label">크기(px)</span>
              <div class="seg" id="bySeg" role="group" aria-label="크기를 맞출 쪽"><button type="button" data-v="w" aria-pressed="true">가로</button><button type="button" data-v="h" aria-pressed="false">높이</button></div></div>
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
            <div class="grp" id="ringWBox" hidden>
              <div class="row"><label for="ringW" class="small muted">테두리 두께</label><span class="num" id="ringWV">4%</span></div>
              <input type="range" id="ringW" min="1" max="15" value="4">
            </div>
            <label class="chk" title="인물 둘레를 따라 두르는 선이에요. 배경이 투명한 그림에만 들어가요"><input type="checkbox" id="lineOn"> 인물 외곽선 <input type="color" id="lineCol" value="#ffffff"></label>
            <div class="grp" id="lineBox" hidden>
              <div class="row"><label for="lineW" class="small muted">외곽선 두께</label><span class="num" id="lineWV">6px</span></div>
              <input type="range" id="lineW" min="1" max="20" value="6">
              <label class="chk"><input type="checkbox" id="lineSkip"> 이 그림에는 넣지 않기</label>
              <span class="small muted" id="lineNote"></span>
            </div>
          </div>
        </div>
        <div class="col only-trim">
          <div class="grp" id="pcBox">
            <span class="label">떨어진 조각</span>
            <p class="small" id="pcInfo"></p>
            <button type="button" id="pcOne">이 그림의 조각 지우기</button>
            <button type="button" class="quiet" id="pcAll2">모든 그림에서 골라 지우기</button>
            <p class="small muted">판에서 분홍 조각을 하나씩 눌러 지워도 돼요. 귀걸이나 놓친 무기까지 지웠으면 되돌리거나 「되살리기」로 문질러요.</p>
          </div>
          <div class="grp" id="bgBox">
            <span class="label">배경 지우기 · 이 PC에서 처리</span>
            <div class="grp">
              <select id="bgModel" aria-label="배경 지우기 모델">
                <option value="fine">애니 캐릭터 · 정밀 (추천)</option>
                <option value="anime">애니 캐릭터 · 빠르게</option>
                <option value="scene">사진 · 배경이 복잡한 그림</option>
              </select>
              <button type="button" id="bgOne">이 장 배경 지우기</button>
              <div class="row"><label for="bgHard" class="small muted">가장자리 단단함</label><span class="num" id="bgHardV">30</span></div>
              <input type="range" id="bgHard" min="0" max="100" value="30">
              <button type="button" class="quiet" id="bgUndo" title="배경 지우기와 지운 조각 · 붓질을 모두 없던 것으로">이 그림 처음으로</button>
              <p class="small muted" style="margin:0">무료예요. 처음 한 번만 AI 모델을 받아요 (정밀 490MB · 빠르게 180MB · 사진 120MB). 머리카락 틈까지 빼려면 「정밀」, 그래픽카드가 못 돌리면 저절로 가벼운 모델로 지워요. 여러 장은 왼쪽 위 「모든 그림에 한꺼번에」에서.</p>
            </div>
          </div>
        </div>
        <div class="col">
          <div class="grp">
            <span class="label">미리보기</span>
            <div class="pv">
              <figure><button type="button" id="pvOpen" title="저장될 모습 크게 보기"><img id="pvBig" class="checker" alt="내보낼 이미지 미리보기"></button><figcaption id="pvCap"></figcaption></figure>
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
    <dialog class="cutdlg" id="cutAsk"><p></p><div class="row"></div></dialog>
    <dialog class="cutdlg big" id="pvDlg"><img alt="저장될 모습"><div class="row"><span class="small muted" id="pvDlgCap"></span><button type="button" class="quiet" id="pvDlgX">닫기</button></div></dialog>
    <dialog class="cutdlg sheet" id="pcSheet"><h2>떨어진 조각</h2><p class="small muted">분홍 테두리가 있는 것만 지워요. 눌러서 넣고 빼요.</p><div id="pcCells"></div><div class="row"><button type="button" id="pcGo"></button><button type="button" class="quiet" id="pcX">취소</button></div></dialog>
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
    // 자르기 · 꾸미기 설정의 처음 값. outW 0 = 원본 크기(1:1 픽셀) · by = 크기를 가로(w)로 맞추나 높이(h)로 맞추나 · line* = 인물 둘레 외곽선(원본 픽셀)
    const SET_FIRST = {
      shape: 'orig',
      outW: 0,
      by: 'w',
      bgOn: false,
      bgCol: '#2b3440',
      ringOn: false,
      ringCol: '#2350d8',
      ringW: 4,
      lineOn: false,
      lineCol: '#ffffff',
      lineW: 6
    };
    const ASPECT = { square: 1, circle: 1, p34: 3 / 4, p23: 2 / 3, stand: 1 }; // orig = 이미지 원래 비율, fit = 투명한 여백을 뺀 비율
    const co = {
      ...SET_FIRST,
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
        const b = LINE.grow(it, trimBox(it.img));
        return b.w / b.h;
      }
      return it.img.naturalWidth / it.img.naturalHeight;
    }
    const sideW = it => (co.by === 'h' && co.outW ? Math.max(1, Math.round(co.outW * aspect(it))) : co.outW);
    const outW = it => sideW(it) || (it && isStand() ? 512 : 0) || (it ? Math.max(16, Math.min(8192, Math.round(it.cw))) : 0);
    const outH = it => (co.by === 'h' && co.outW ? co.outW : Math.round(outW(it) / aspect(it)));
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
    // 알림은 한 줄만: 새 글이 뜨면 앞의 글은 치운다(배경 지우는 중의 글만 같이 남는다)
    const cutMsg = (t, kind) => {
      if (!BG.busy()) $('bgMsg').textContent = '';
      $('cutMsg').textContent = t || '';
      $('cutMsg').className = 'msg ' + (kind || '');
    };
    const inDialog = () => !!$('cutter').querySelector('dialog[open]');
    /* 고르게 하는 작은 창. options = [[글, 돌려줄 값], …] · 그냥 닫으면 '' */
    function ask(text, options) {
      const dlg = $('cutAsk');
      dlg.querySelector('p').textContent = text;
      return new Promise(res => {
        let picked = '';
        dlg.querySelector('div').replaceChildren(
          ...options.map(([label, value], i) => {
            const b = el('button', i ? 'quiet' : '', label);
            b.type = 'button';
            b.onclick = () => {
              picked = value;
              dlg.close();
            };
            return b;
          })
        );
        dlg.onclose = () => res(picked);
        dlg.showModal();
      });
    }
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
      return it;
    }
    function loadImg(blob) {
      return new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = URL.createObjectURL(blob);
      });
    }
    /* 여러 장은 이름 차례로 하나씩 열고 첫 장을 보여 준다. 여러 장을 넣을 때만 이미 있는 파일을 건너뛴다(한 장을 일부러 또 넣는 것은 막지 않는다) */
    async function addFiles(files) {
      const all = [...files].filter(f => f.type.startsWith('image/') || /\.(png|webp|jpe?g|gif|avif)$/i.test(f.name));
      if (!all.length) return cutMsg('그림 파일만 불러올 수 있어요.', 'err');
      if (!isOpen()) env.open();
      const have = f => imgs.some(it => it.blob && it.blob.size === f.size && f.name.replace(/\.[^.]+$/, '') === it.orig);
      const list = all.length > 1 ? all.filter(f => !have(f)).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true })) : all;
      const bad = [];
      let first = null;
      for (const [i, f] of list.entries()) {
        if (list.length > 1) cutMsg(`그림 여는 중 ${i + 1} / ${list.length}`);
        const img = await loadImg(f).catch(() => null);
        if (!img) {
          bad.push(f.name);
          continue;
        }
        const it = addImage(img, f.name, f);
        if (!first) select(imgs.indexOf((first = it)));
        if (co.bgAuto && !it.hadAlpha) BG.run([it]);
      }
      renderStrip();
      updatePreview();
      settle();
      const same = all.length - list.length;
      cutMsg(
        [
          list.length > 1 && `그림 ${list.length - bad.length}장을 열었어요.`,
          same && `이미 있는 ${same}장은 건너뛰었어요.`,
          bad.length && `열지 못한 파일: ${bad.join(', ')}`
        ]
          .filter(Boolean)
          .join(' '),
        bad.length ? 'err' : 'ok'
      );
    }
    /* 폴더째 놓으면 안의 그림까지 모은다. 쓰는 쪽의 dropTarget 은 파일만 알아서, 폴더가 섞였을 때만 먼저 가로챈다 */
    async function walkEntry(entry, out) {
      if (entry.isFile) return out.push(await new Promise((res, rej) => entry.file(res, rej)));
      const reader = entry.createReader();
      for (;;) {
        const part = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!part.length) return;
        for (const x of part) await walkEntry(x, out);
      }
    }
    $('cutBox').addEventListener(
      'drop',
      async e => {
        const entries = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
        if (!entries.some(x => x.isDirectory)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        $('cutBox').classList.remove('over');
        const out = [];
        for (const x of entries) await walkEntry(x, out).catch(() => cutMsg('폴더를 읽지 못했어요.', 'err'));
        addFiles(out);
      },
      true
    );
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
        const b = LINE.grow(it, trimBox(it.img));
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
    function drawImg(ctx, it, ox, oy, s, img = it.live || LINE.of(it)) {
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
      if (TRIM.on()) return { x: 0, y: 0, w: stage.width, h: stage.height };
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
        photo: it.mask && !it.srcAlpha ? draw(it.src) : null
      });
    }
    // 그림 아래 바탕: 체크무늬나 고른 색(저장되는 그림에는 안 들어간다)
    function checker(ctx, x, y, w, h, sz) {
      if (co.ground) {
        ctx.fillStyle = co.ground;
        return ctx.fillRect(x, y, w, h);
      }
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
      if (!it) return drawEmpty(W, H, dpr);
      if (TRIM.on()) return TRIM.draw(it, W, H, dpr);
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
    }
    function drawEmpty(W, H, dpr) {
      sctx.fillStyle = css('--muted');
      sctx.font = `${15 * dpr}px ${css('--sans')}`;
      sctx.textAlign = 'center';
      ['그림을 여기에 끌어다 놓거나 눌러서 고르세요', '여러 장 · 폴더째로도 돼요'].forEach((t, i) => sctx.fillText(t, W / 2, H / 2 + i * 24 * dpr));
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
    }
    function renderOut(it, w, img) {
      if (isStand()) return renderStand(it, w);
      const h = w === outW(it) ? outH(it) : Math.round(w / aspect(it));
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
      drawImg(ctx, it, w / 2, h / 2, w / it.cw, img);
      ctx.restore();
      if (co.ringOn) drawRing(ctx, 0, 0, w, h);
      return c;
    }

    /* 저장용으로 그리기: 원본보다 작게 뽑을 때는 1:1 로 먼저 그린 뒤 또렷하게 줄인다(브라우저 축소는 조금 흐려진다) */
    function renderFine(it, w) {
      const full = Math.round(Math.min(it.cw, 4096));
      if (isStand() || w >= full * 0.98) return renderOut(it, w);
      const big = renderOut(it, full),
        small = document.createElement('canvas');
      small.width = w;
      small.height = outH(it);
      const px = big.getContext('2d').getImageData(0, 0, big.width, big.height);
      small.getContext('2d').putImageData(OM_TIDY.shrink(px, w, small.height), 0, 0);
      return small;
    }

    // ----- 미리보기·이미지 띠
    // 「전부 저장」이 지금 무엇으로 저장하는지 — 단추에 같이 적는다
    const saveNote = () =>
      [FMT[co.fmt].ext, co.outW ? (co.by === 'h' ? '높이 ' : '가로 ') + co.outW : '원본 크기', co.lineOn && !isStand() && '외곽선']
        .filter(Boolean)
        .join(' · ');
    let pvT = 0;
    function updatePreview() {
      clearTimeout(pvT);
      pvT = setTimeout(() => {
        const it = imgs[ci];
        $('outDim').textContent = $('pvCap').textContent = it ? `${outW(it)}×${outH(it)}${co.outW ? '' : isStand() ? ' (기본)' : ' (원본)'}` : '';
        $('saveAll').textContent = imgs.length > 1 ? `전부 저장 (${imgs.length}장)` : '전부 저장';
        LINE.sync(it);
        $('bulkSaveAs').textContent = saveNote();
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
        src = renderOut(it, 108, it.live || it.img); // 띠에서는 외곽선이 안 보이니 빼고 가볍게
      c.width = 108;
      c.height = 108;
      x.clearRect(0, 0, 108, 108);
      const h = 108 / aspect(it),
        sc = Math.min(1, 108 / h);
      x.drawImage(src, (108 - 108 * sc) / 2, (108 - h * sc) / 2, 108 * sc, h * sc);
    }
    /* 이름 앞이 모두 같으면(Nanashiko_Dress_…) 띠에서는 그만큼 빼고 보여 준다. 잘린 이름이 다 똑같아 보이지 않게 */
    function samePrefix() {
      if (imgs.length < 2) return 0;
      const names = imgs.map(it => it.name || it.orig);
      let n = 0;
      while (names.every(x => x.length > n + 1 && x[n] === names[0][n])) n++;
      const end = Math.max(...['_', ' ', '-'].map(c => names[0].lastIndexOf(c, n - 1))) + 1;
      return end > 5 ? end : 0;
    }
    $('cutThumbs').addEventListener(
      'wheel',
      e => {
        const box = $('cutThumbs');
        if (e.deltaX || box.scrollWidth <= box.clientWidth) return;
        e.preventDefault();
        box.scrollLeft += e.deltaY;
      },
      { passive: false }
    );
    function renderStrip() {
      const box = $('cutThumbs');
      box.querySelectorAll('.th').forEach(n => n.remove());
      const cut = samePrefix();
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
          const t = el('span', 'bgd' + (it.low ? ' low' : ''), it.srcAlpha ? '다듬음' : it.low || '누끼');
          t.title = it.low
            ? `고른 모델이 안 돼서 「${it.low}」 모델로 지운 이미지`
            : it.srcAlpha
              ? '조각을 지우거나 붓질한 이미지'
              : '배경을 지운 이미지';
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
        b.append(c, el('span', 'nm', (it.name || it.orig).slice(cut)), PIECES.tag(it), x);
        if (i === ci) it.stripEl = b;
        box.insertBefore(b, $('cutAdd'));
      });
      [
        'saveName',
        'saveOne',
        'saveAll',
        'bulkSave',
        'pvOpen',
        'sendOne',
        'sendSet',
        'applyAll',
        'flipBtn',
        'autoBtn',
        'fitBtn',
        'dupBtn',
        'clearAll'
      ].forEach(id => ($(id).disabled = !imgs.length));
      $('bulkN').textContent = imgs.length > 1 ? `그림 ${imgs.length}장에 한꺼번에` : '모든 그림에 한꺼번에';
      PRESET.sync();
      BG.sync();
      PIECES.scan();
      GUEST.sync();
    }
    // 고른 그림이 띠 안에 보이게. scrollIntoView 는 장 전체까지 움직여서 쓰지 않는다
    function showInStrip(node) {
      const box = $('cutThumbs'),
        a = node.offsetLeft - box.offsetLeft;
      if (a < box.scrollLeft) box.scrollLeft = a - 8;
      else if (a + node.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = a + node.offsetWidth - box.clientWidth + 8;
    }
    function select(i) {
      ci = i;
      renderStrip();
      changed();
      const it = imgs[ci];
      if (it) showInStrip(it.stripEl);
      $('saveName').value = it ? it.name : '';
      $('saveName').placeholder = it ? it.orig : '';
      $('saveName').disabled = !it;
    }

    // ----- 확대(로그 눈금)·회전
    const fitW = it => it.fit || Math.max(it.img.naturalWidth, it.img.naturalHeight * aspect(it)); // 전신이 딱 들어가는 폭 = 100%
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
    stage.addEventListener('contextmenu', e => TRIM.on() && e.preventDefault());
    stage.addEventListener('pointerdown', e => {
      if (!imgs[ci]) {
        $('cutFile').click();
        return;
      }
      if (e.button) e.preventDefault(); // 가운데 단추의 자동 스크롤을 막는다
      stage.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, stagePt(e));
      if (ptrs.size === 1 && !e.button && BRUSH.start(imgs[ci], stagePt(e), e.altKey)) return;
      if (ptrs.size === 1 && !e.button) PIECES.press(stagePt(e));
      else PIECES.release();
      BRUSH.end();
      stage.classList.add('drag');
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    });
    stage.addEventListener('pointermove', e => {
      BRUSH.hover(stagePt(e));
      PIECES.hover(stagePt(e));
      if (!imgs[ci] || !ptrs.has(e.pointerId)) return;
      if (BRUSH.move(stagePt(e))) return ptrs.set(e.pointerId, stagePt(e));
      if (PIECES.holding(stagePt(e))) return;
      const it = TRIM.lens(imgs[ci]);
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
      TRIM.moved(it);
    });
    const up = e => {
      BRUSH.end();
      if (e.type === 'pointerup') PIECES.tap(stagePt(e));
      PIECES.release();
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (!ptrs.size) stage.classList.remove('drag');
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener(
      'wheel',
      e => {
        if (!imgs[ci]) return;
        const it = TRIM.lens(imgs[ci]);
        e.preventDefault();
        // 휠 한 칸에 약 5%, Shift를 누르면 약 1% (Shift+휠은 브라우저가 가로 휠로 바꾸므로 deltaX도 봄)
        const d = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
        const [px, py] = stagePt(e);
        zoomAt(it, Math.exp(-d * (e.shiftKey ? 0.0001 : TRIM.on() ? 0.0015 : 0.0005)), px, py);
        TRIM.moved(it);
      },
      { passive: false }
    );
    document.addEventListener('keydown', e => {
      if (!isOpen() || inDialog() || e.target.matches('input,select,textarea')) return;
      const it = imgs[ci];
      if (!it) return;
      const r = $('cutter').getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return; // 화면에 보일 때만
      if ((e.ctrlKey || e.metaKey) && /^[a-z=+-]$/i.test(e.key)) return; // Ctrl+C 같은 것은 브라우저 몫
      if (TRIM.on()) return TRIM.key(e);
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
    // 모델은 처음 한 번만 받는다 — 받기 · 보관 · 이어 받기는 js/model_keep.js(OM_MODELKEEP).
    const BG = (() => {
      const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/';
      const HF = 'https://huggingface.co/';
      /* 12-28 망령 「누끼 따는 성능이 원 포토룸에 비해 좀 아쉽긴 하던데」: 「정밀」(ToonOut) · 「사진 · 복잡한 그림」(BiRefNet lite)을 더했다.
         need16: 그래픽카드(16비트 계산)가 있어야 돈다 — 없거나 메모리가 모자라면 alt 로 지운다.
         graph: 가중치는 허깅페이스의 원본 파일을 그대로 쓰고, 브라우저가 못 여는 자리만 고친 작은 설계도를 따로 붙인다(tools/toonout_graph.py).
         설계도가 원본 파일 속 자리를 가리키므로 주소의 판(resolve/<커밋>)을 바꾸면 설계도도 새로 만든다 */
      const MODELS = {
        // ToonOut (BiRefNet 을 애니 캐릭터로 더 가르친 것, MIT)
        fine: {
          label: '정밀',
          url: HF + 'sprited/birefnet-toonout-onnx/resolve/2ded6fe6063fe146b7b30d8b4cfc5636df322525/birefnet-toonout-fp16.onnx',
          graph: 'https://mangryoung.github.io/oremas/dl/toonout-graph.onnx.gz',
          size: 492e6,
          fit: 'stretch',
          norm: imagenet,
          gpu: true,
          need16: true,
          alt: 'anime'
        },
        // ISNet 애니 분할 (skytnt/anime-segmentation, Apache-2.0): 긴 변 1024 + 검은 여백, 0~1 입력, 출력 0~1
        anime: { label: '빠르게', url: HF + 'skytnt/anime-seg/resolve/main/isnetis.onnx', size: 176e6, fit: 'pad', norm: v => v / 255, gpu: true },
        // BiRefNet lite (MIT)
        scene: {
          label: '사진',
          url: HF + 'runes/birefnet-lite-webgpu/resolve/d553b221039609f1ab170e3c2e651b59f363c98a/birefnet_lite_webgpu_fp16.onnx',
          size: 123e6,
          fit: 'stretch',
          norm: imagenet,
          logit: true,
          gpu: true,
          need16: true,
          alt: 'photo'
        },
        // BRIA RMBG-1.4 (비상업 라이선스, 개인 사용 가능): v/255 - 0.5, 출력은 최소·최대로 맞춤
        photo: {
          label: '가벼운 사진',
          url: HF + 'briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx',
          size: 44e6,
          fit: 'stretch',
          norm: v => v / 255 - 0.5,
          minmax: true,
          gpu: false
        }
      };
      const S = 1024; // 모델이 받는 그림의 한 변
      function imagenet(v, c) {
        return (v / 255 - [0.485, 0.456, 0.406][c]) / [0.229, 0.224, 0.225][c];
      }
      const WORKER = `
let bytes = {}, sess = {};
// 그래픽카드가 낸 오류 글과 종류 — 값이 깨졌을 때 까닭에 붙여 보낸다
const gpu = { name: '', err: '' };
async function watchGpu(){
  try {
    const d = await ort.env.webgpu.device;
    if (!d || d.watched) return;
    d.watched = true;
    const a = d.adapterInfo || {};
    gpu.name = [a.vendor, a.architecture].filter(Boolean).join(' ');
    d.addEventListener('uncapturederror', e => { gpu.err = String(e.error && e.error.message || e.error).replace(/\\s+/g, ' ').slice(0, 160); });
    d.lost.then(i => { gpu.err = 'device lost: ' + (i.message || i.reason || ''); });
  } catch (e){}
}
const withGpu = t => gpu.err && !t.includes(gpu.err) ? t + ' (그래픽카드: ' + gpu.err + ')' : t;
async function make(id, ep){
  const s = await ort.InferenceSession.create(bytes[id].slice(), { executionProviders: [ep], graphOptimizationLevel: 'all' });
  if (ep === 'webgpu') await watchGpu();
  s.ep = ep; sess[id] = s; return s;
}
// 그래픽카드로만 도는 모델: 큰 가중치는 복사해 두지 않는다
async function makeBig(m){
  const opt = { executionProviders: ['webgpu'], graphOptimizationLevel: 'all' };
  if (m.graph) opt.externalData = [{ path: 'weights.bin', data: new Uint8Array(m.buf) }];
  const s = await ort.InferenceSession.create(new Uint8Array(m.graph || m.buf), opt);
  await watchGpu();
  s.ep = 'webgpu'; s.big = true; sess[m.model] = s;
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
      if (m.big){ await makeBig(m); return postMessage({ id: m.id, ok: true, ep: 'webgpu', gpu: gpu.name }); }
      bytes[m.model] = new Uint8Array(m.buf);
      let last;
      for (const ep of (m.gpu && self.navigator.gpu) ? ['webgpu', 'wasm'] : ['wasm']){
        try { await make(m.model, ep); return postMessage({ id: m.id, ok: true, ep, gpu: gpu.name }); } catch (e){ last = e; }
      }
      throw last;
    }
    if (m.type === 'run'){
      const go = async s => { const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', m.data, m.dims) }); return r[s.outputNames[0]].data; };
      let s = sess[m.model], out = null;
      gpu.err = '';
      try { out = await go(s); for (let i = 0; i < out.length; i += 997) if (out[i] !== out[i]){ out = null; break; } }
      catch (e){ if (s.big || s.ep !== 'webgpu') throw e; }
      if (!out && !s.big && s.ep === 'webgpu'){ s = await make(m.model, 'wasm'); out = await go(s); }   // 그래픽카드 쪽이 실패하면 CPU로 다시
      if (!out){
        await new Promise(r => setTimeout(r, 100));   // 그래픽카드의 오류 알림은 조금 늦게 온다
        throw new Error('마스크를 만들지 못했어요.');
      }
      const f = new Float32Array(out);
      return postMessage({ id: m.id, ok: true, out: f, ep: s.ep }, [f.buffer]);
    }
  } catch (e){ postMessage({ id: m.id, ok: false, error: withGpu(String(e && e.message || e)) }); }
};`;
      let worker = null,
        seq = 0,
        inited = null,
        loaded = {},
        running = false,
        tick = 0,
        gpuName = '',
        idleT = 0;
      const pend = new Map(),
        queue = [],
        waiters = [];
      // 줄 선 그림이 다 끝날 때를 기다린다(맡은 그림을 스스로 지워 돌려줄 때)
      const idle = () => (running ? new Promise(res => waiters.push(res)) : Promise.resolve());
      const msg = (t, kind) => {
        $('cutMsg').textContent = '';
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

      // 일꾼을 치운다 — 모델이 잡고 있던 그래픽카드 메모리도 같이 풀린다
      function closeWorker(err) {
        pend.forEach(p => p.rej(err));
        pend.clear();
        if (worker) worker.terminate();
        worker = null;
        inited = null;
        loaded = {};
      }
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
            closeWorker(new Error('AI 계산이 멈췄어요: ' + (e.message || '알 수 없는 오류')));
          };
        }
        const id = ++seq;
        return new Promise((res, rej) => {
          pend.set(id, { res, rej });
          worker.postMessage({ ...m, id }, transfer || []);
        });
      }
      async function graphBytes(m) {
        const b = new Uint8Array(await (await OM_MODELKEEP.small(m.graph)).arrayBuffer());
        if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer; // 서버가 이미 풀어서 준 것
        return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      }
      // 고른 모델이 이 컴퓨터에서 돌 수 있는지. 안 되면 대신 쓸 것을 고르고 까닭을 적어 둔다
      const cannot = {};
      const NO_GPU = '이 브라우저에서 그래픽카드 가속을 못 써서';
      async function usable(id) {
        const m = MODELS[id];
        if (!m.need16) return id;
        if (!(id in cannot)) {
          const ad = navigator.gpu && (await navigator.gpu.requestAdapter().catch(() => null));
          cannot[id] = ad && ad.features.has('shader-f16') ? '' : NO_GPU;
        }
        return cannot[id] ? m.alt : id;
      }
      async function ensure(id) {
        if (Object.keys(loaded).some(k => k !== id)) closeWorker(new Error('다른 모델로 바꿨어요.'));
        if (!inited)
          inited = call({ type: 'init', ort: ORT }).catch(e => {
            inited = null;
            throw new Error('AI 실행 도구를 받지 못했어요. 인터넷 연결을 확인해 주세요. (' + e.message + ')');
          });
        await inited;
        if (loaded[id]) return loaded[id];
        const m = MODELS[id];
        msg(`「${m.label}」 모델 준비 중…`);
        prog(-1);
        const bytes = await OM_MODELKEEP.bytes(m, { say: msg, prog });
        msg(`「${m.label}」 모델 여는 중… (처음엔 몇 초 걸려요)`);
        prog(-1);
        const graph = m.graph && (await graphBytes(m));
        const r = await call(
          { type: 'load', model: id, buf: bytes.buffer, graph, gpu: m.gpu, big: !!m.need16 },
          graph ? [bytes.buffer, graph] : [bytes.buffer]
        );
        if (r.gpu) gpuName = r.gpu;
        return (loaded[id] = r.ep);
      }

      // 이미지 → 입력 텐서 (CHW, float32)
      function toTensor(img, m) {
        const W = img.naturalWidth,
          H = img.naturalHeight;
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
          f[i] = m.norm(d[i * 4], 0);
          f[n + i] = m.norm(d[i * 4 + 1], 1);
          f[2 * n + i] = m.norm(d[i * 4 + 2], 2);
        }
        return { data: f, box: { x, y, w, h } };
      }
      // 출력 → 마스크 캔버스 (원본 비율로 잘라낸 회색 그림, 0~255)
      function toMask(v, m, box) {
        let lo = Infinity,
          hi = -Infinity;
        for (let i = 0; i < v.length; i++) {
          const a = v[i];
          if (a < lo) lo = a;
          if (a > hi) hi = a;
        }
        let map;
        if (m.minmax) map = a => (a - lo) / (hi - lo || 1);
        else if (m.logit || lo < -0.01 || hi > 1.01)
          map = a => 1 / (1 + Math.exp(-a)); // 확률이 아니면 시그모이드
        else map = a => a;
        const c = document.createElement('canvas');
        c.width = box.w;
        c.height = box.h;
        const g = c.getContext('2d', { willReadFrequently: true }), // 그림마다 남는 캔버스라 그래픽카드 메모리를 쓰지 않게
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
        const r = await call({ type: 'run', model: id, data, dims: [1, 3, S, S] }, [data.buffer]);
        loaded[id] = r.ep;
        return { mask: toMask(r.out, m, box), ep: r.ep, id };
      }
      /* 12-28 망령 「정밀로 어떻게 안되나? 작업 속도가 좀 걸려도 되니까」: 그래픽카드가 한 번 삐끗했다고 남은 그림을 다 대신할 모델로 넘기지 않는다.
         그림마다 일꾼을 새로 띄워(그래픽카드 메모리가 풀린다) 다시 해 본다. 내려받기 실패 같은 것은 다시 해 보지 않고 그대로 알린다.
         12-28 망령 「한 30장 넘어가면 막히나봄」(세 장이 잇달아 안 되자 남은 154장을 해 보지도 않고 넘겼다): 이제 접지 않는다.
         안 된 그림은 미뤄 뒀다가(held) 묶음 끝에 쉬었다 한 번 더 고른 모델로 해 보고(둘째 판), 그래도 안 된 것만 맨 끝에 대신할 모델로 지운다(셋째 판 · it.low).
         PASSES = 판마다 [그림 하나에 해 보는 횟수, 잇달아 이만큼 안 되면 남은 그림은 해 보지 않고 다음 판으로]. 안 되는 동안 그림마다 모델을 다시 여느라 시간을 버리지 않으려는 것 */
      const PASSES = [
          [3, 3],
          [1, 8]
        ],
        LAST = PASSES.length,
        REST = 2500,
        REST_PASS = 10000;
      const pass = new Map(),
        held = [];
      const lost = {},
        whyLost = {};
      /* 12-28 망령 「(다시 해 보는 중 안내) 이거 왜 이래?」: 삐끗한 까닭을 안내 글 · 끝 글에 같이 적고, 이 브라우저에도 적어 둔다(제보 때 그대로 읽는다).
         slips = 이번 묶음에서 다시 해 본 횟수와 마지막 까닭. 적어 두는 것은 때 · 모델 · 오류 글 · 그림 크기 · 그래픽카드 종류 · 띠의 장수뿐(그림 이름은 안 적는다) */
      const slips = { n: 0, why: '' };
      const FAIL_KEY = 'bgFail',
        FAIL_KEEP = 40;
      function noteFail(id, n, e, it) {
        slips.n++;
        slips.why = whyOf(e);
        const row = {
          at: new Date().toISOString(),
          model: id,
          n,
          why: String((e && e.message) || e).slice(0, 400),
          size: it.src.naturalWidth + '×' + it.src.naturalHeight,
          gpu: gpuName,
          imgs: imgs.length,
          done: imgs.filter(x => x.mask).length
        };
        idb('readonly', st => st.get(FAIL_KEY))
          .then(list => idb('readwrite', st => st.put([...(list || []), row].slice(-FAIL_KEEP), FAIL_KEY)))
          .catch(() => {});
      }
      // 그래픽카드 탓이 아닌 오류(받기 실패)
      const notGpu = e => /받지 못/.test((e && e.message) || '');
      /* 오류 글 → 화면에 보일 까닭. 표에 없는 것은 원문 그대로(제보 때 그대로 읽어 주실 수 있게) */
      const WHY = [
        [/out of memory|allocat|too large|exceeds|OOM|bad_alloc/i, '메모리가 모자람'],
        [/lost|destroyed|device/i, '그래픽카드 연결이 끊김'],
        [/마스크를 만들지/, '계산 값이 깨짐'],
        [/계산이 멈췄/, '계산이 멈춤']
      ];
      function whyOf(e) {
        const t = String((e && e.message) || e);
        const hit = WHY.find(([re]) => re.test(t));
        return (hit ? hit[1] + ' · ' : '') + t.replace(/\s+/g, ' ').slice(0, 140);
      }
      const rest = ms => new Promise(res => setTimeout(res, ms));
      // 이 그림을 고른 모델로 해 볼 차례인가 — 셋째 판이거나, 잇달아 안 돼서 건너뛰는 중이면 아니다
      function willTry(it, id) {
        const at = pass.get(it) || 0;
        return at < LAST && !(lost[id] >= PASSES[at][1]);
      }
      // 지우기 전에 모델을 열어 둔다(받는 중 · 여는 중 안내가 보이게). 고른 모델로 안 해 볼 그림이면 대신할 모델을, 건너뛸 그림이면 아무것도 안 연다
      async function ready(want, it) {
        let id = await usable(want);
        if (id === want && MODELS[id].need16 && !willTry(it, id)) {
          if ((pass.get(it) || 0) < LAST) return;
          id = MODELS[id].alt;
        }
        try {
          await ensure(id);
        } catch (e) {
          if (!MODELS[id].need16 || notGpu(e)) throw e;
          console.warn(e);
          noteFail(id, 0, e, it);
          closeWorker(e); // 여는 데서 실패한 것도 inferBest 가 다시 해 본다
        }
      }
      /* 고른 모델로 지운다. 못 지웠으면 null — pump 가 미뤄 둔다(held). 셋째 판의 그림은 대신할 모델로 지우고 low 를 단다 */
      async function inferBest(it, want, note) {
        const id = await usable(want),
          m = MODELS[id];
        if (id !== want || !m.need16) return infer(it, id);
        const at = pass.get(it) || 0;
        if (at >= LAST) return { ...(await infer(it, m.alt)), low: MODELS[m.alt].label };
        if (!willTry(it, id)) return null;
        const tries = PASSES[at][0];
        let why = null;
        for (let n = 1; n <= tries; n++) {
          try {
            const r = await infer(it, id);
            lost[id] = 0;
            return r;
          } catch (e) {
            if (notGpu(e)) throw e;
            why = e;
            console.warn(`「${m.label}」 ${n}번째 실패`, e);
            noteFail(id, n, e, it);
            closeWorker(e);
            if (n < tries) {
              note(`「${m.label}」 계산이 실패해서 다시 해 보는 중 (${n + 1}번째 · ${slips.why.slice(0, 70)})… ${it.name || it.orig}`);
              await rest(REST * n);
            }
          }
        }
        lost[id] = (lost[id] || 0) + 1;
        whyLost[id] = whyOf(why);
        return null;
      }
      /* 미뤄 둔 그림을 다음 판으로 넘긴다. 둘째 판 앞에서는 일꾼을 치우고 쉬었다가 간다(쉬는 사이 「그만」을 누르면 held 가 비어 있다) */
      async function nextPass(want) {
        held.forEach(it => pass.set(it, (pass.get(it) || 0) + 1));
        if (held.some(it => pass.get(it) < LAST)) {
          lost[want] = 0;
          closeWorker(new Error('쉬었다 다시 해요.'));
          msg(`「${MODELS[want].label}」 모델이 안 됐던 ${held.length}장을 잠깐 쉬었다 다시 해 봐요…`);
          sync();
          await rest(REST_PASS);
        }
        queue.push(...held.splice(0).filter(it => imgs.includes(it)));
      }
      // 줄 선 것 · 미뤄 둔 것을 다 내려놓는다
      function dropQueue() {
        queue.length = 0;
        held.length = 0;
        pass.clear();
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
        if (!it.srcAlpha) window.OM_TIDY.unmix(d, W, H);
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
      /* 묶음이 끝나고 IDLE 동안 쓰지 않으면 일꾼을 치운다 — 「정밀」 모델이 그래픽카드 메모리를 몇 GB 쥔 채로 창이 열려 있지 않게(12-28 · Claude 판단) */
      const IDLE = 180000;
      async function pump() {
        if (running) return;
        running = true;
        clearTimeout(idleT);
        slips.n = 0;
        sync();
        let ok = 0,
          fail = 0,
          last = null;
        while (queue.length) {
          const it = queue.shift();
          if (!imgs.includes(it)) {
            pass.delete(it);
            continue;
          }
          sync();
          const left = queue.length + held.length,
            want = $('bgModel').value;
          let base = '',
            t0 = 0;
          clearInterval(tick);
          tick = setInterval(() => {
            if (base) msg(`${base} ${Math.floor((performance.now() - t0) / 1000)}초`);
          }, 500);
          try {
            await ready(want, it);
            t0 = performance.now();
            base = `배경 지우는 중… ${it.name || it.orig}${left ? ` (남은 ${left}장)` : ''}`;
            msg(base);
            prog(-1);
            const r = await inferBest(it, want, t => {
              base = t;
              msg(t);
            });
            base = '';
            if (r) {
              last = r;
              pass.delete(it);
              it.mask = r.mask;
              it.low = r.low || '';
              await compose(it);
              reapply(it);
              ok++;
              if (it === imgs[ci]) changed();
              else drawThumb(it);
            } else held.push(it);
          } catch (e) {
            base = '';
            fail++;
            pass.delete(it);
            it.why = e.message || String(e);
            msg(it.why, 'err');
            console.error(e);
            if (/받지 못|멈췄/.test(e.message || '')) dropQueue();
          }
          clearInterval(tick);
          if (!queue.length && held.length) await nextPass($('bgModel').value);
        }
        running = false;
        idleT = setTimeout(() => !running && closeWorker(new Error('오래 쓰지 않아 모델을 내려놨어요.')), IDLE);
        prog(null);
        renderStrip();
        sync();
        if (ok) msg(`${ok}장 배경을 지웠어요${fail ? `, ${fail}장은 실패했어요` : ''}. ${howDone(last)}`, fail ? 'err' : 'ok');
        waiters.splice(0).forEach(res => res());
      }
      // 무엇으로 지웠는지 한 줄 — 고른 모델이 안 돌아 다른 것으로 지웠으면 까닭까지
      function howDone(r) {
        const want = $('bgModel').value,
          m = MODELS[r.id],
          low = lowList().length;
        if (low) {
          const why = [whyLost[want], gpuName].filter(Boolean).join(' · ');
          return `그 가운데 ${low}장은 「${MODELS[want].label}」 모델이 묶음 끝에 다시 해 봐도 안 돼서 「${MODELS[MODELS[want].alt].label}」 모델로 지웠어요${why ? ` (${why})` : ''}. 띠의 「${redoLabel(low)}」 를 누르면 그 그림만 다시 해 봐요.`;
        }
        if (r.id !== want && cannot[want]) return `${cannot[want]} 「${m.label}」 모델로 지웠어요.`;
        const again = slips.n ? ` 도중에 ${slips.n}번 실패해서 다시 했어요 (${slips.why}).` : '';
        return r.ep === 'webgpu'
          ? `「${m.label}」 모델 · 그래픽카드로 처리했어요.${again}`
          : `「${m.label}」 모델 · CPU로 처리했어요 (한 장에 10초쯤 걸려요).`;
      }
      function run(list) {
        list.forEach(it => {
          if (!queue.includes(it)) queue.push(it);
        });
        pump();
      }
      // 고른 모델이 안 돼서 다른 모델로 지운 그림 (손질을 시작한 것은 빼고 — 다시 지우면 붓질이 사라진다)
      const lowList = () => imgs.filter(it => it.low && it.mask && !it.srcAlpha);
      const redoLabel = n => `${MODELS[$('bgModel').value].label}로 다시 (${n})`;
      function sync() {
        const it = imgs[ci],
          low = lowList().length;
        $('bgOne').disabled = !it || running;
        $('bgAll').disabled = !imgs.length || running;
        $('bgStop').hidden = !running || !(queue.length + held.length);
        $('bgRedo').hidden = !low;
        $('bgRedo').disabled = running;
        $('bgRedo').textContent = redoLabel(low);
        $('bgUndo').disabled = !it || !it.mask || running;
        $('bgHard').disabled = !it || !it.mask;
        $('bgHard').value = it ? it.hard : co.hard;
        $('bgHardV').textContent = $('bgHard').value;
        $('bgOne').textContent = it && it.mask && !it.srcAlpha ? '이 장 다시 지우기' : '이 장 배경 지우기';
      }
      $('bgOne').onclick = () => {
        const it = imgs[ci];
        if (it) run([it]);
      };
      /* 이미 배경이 없는 그림 · 지운 그림은 건너뛴다. 손질한 것까지 다시 지우면 붓질이 사라진다 */
      $('bgAll').onclick = () => {
        const todo = imgs.filter(it => !it.mask && !it.srcAlpha);
        if (!todo.length) return msg('배경이 있는 그림이 없어요. 한 장을 다시 지우려면 「배경 · 조각 지우기」 화면에서 할 수 있어요.', 'ok');
        run(todo);
      };
      $('bgStop').onclick = () => {
        dropQueue();
        sync();
      };
      // 다른 모델로 지운 그림만 고른 모델로 다시 지운다
      $('bgRedo').onclick = () => {
        lost[$('bgModel').value] = 0;
        run(lowList());
      };
      $('bgUndo').onclick = () => {
        const it = imgs[ci];
        if (!it || !it.mask) return;
        it.img = it.src;
        it.mask = null;
        it.low = '';
        it.live = null;
        it.ver = (it.ver || 0) + 1;
        reapply(it);
        renderStrip();
        changed();
        msg('처음 그림으로 되돌렸어요.', 'ok');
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
      // 휴대폰은 500MB 를 받게 하지 않으려고 「빠르게」가 기본
      const pick = ls.get('bgPick') || (ls.get('bgModel') === 'photo' ? 'scene' : matchMedia('(pointer:coarse)').matches ? 'anime' : 'fine');
      $('bgModel').value = pick;
      $('bgModel').onchange = e => ls.set('bgPick', e.target.value);
      $('bgAuto').checked = co.bgAuto;
      $('bgAuto').onchange = e => {
        co.bgAuto = e.target.checked;
        ls.set('bgAuto', co.bgAuto ? '1' : '');
      };
      return { run, idle, sync, compose, msg, prog, busy: () => running };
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
    seg('workSeg', v => TRIM.set(v));
    seg('groundSeg', v => {
      co.ground = v;
      ls.set('cutGround', v);
      showGround();
      draw();
    });
    function showGround() {
      press($('groundSeg'), co.ground);
      $('pvBig').style.background = $('pvDlg').querySelector('img').style.background = co.ground;
    }
    seg('bySeg', v => {
      co.by = v;
      changed();
    });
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
      syncSet();
      changed();
    };
    $('ringCol').oninput = e => {
      co.ringCol = e.target.value;
      co.ringOn = true;
      syncSet();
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
      press($('bySeg'), co.by);
      $('lineOn').checked = co.lineOn;
      $('lineCol').value = co.lineCol;
      $('lineW').value = co.lineW;
      $('lineWV').textContent = co.lineW + 'px';
      $('sizeNum').value = co.outW || '';
      $('bgOn').checked = co.bgOn;
      $('bgCol').value = co.bgCol;
      $('ringOn').checked = co.ringOn;
      $('ringWBox').hidden = !co.ringOn;
      $('ringCol').value = co.ringCol;
      $('ringW').value = co.ringW;
      $('ringWV').textContent = co.ringW + '%';
    }
    // 크게 보기: 저장될 모습 그대로(바탕색만 고른 것)
    $('pvOpen').onclick = () => {
      const it = imgs[ci];
      if (!it) return;
      $('pvDlg').querySelector('img').src = renderFine(it, outW(it)).toDataURL('image/png');
      $('pvDlgCap').textContent = `${outName(it)} · ${outW(it)}×${outH(it)}`;
      $('pvDlg').showModal();
    };
    $('pvDlg').onclick = () => $('pvDlg').close();
    // 저장할 이름: 장마다 따로, 기본은 불러온 파일 이름
    $('saveName').oninput = e => {
      const it = imgs[ci];
      if (!it) return;
      it.name = e.target.value;
      const lbl = it.thumb && it.thumb.parentNode && it.thumb.parentNode.querySelector('.nm');
      if (lbl) {
        lbl.textContent = it.name || it.orig;
        lbl.parentNode.title = it.name || it.orig;
      }
      settle();
    };

    // ----- PC에 저장: 확장자·품질, 저장 폴더(고르면 그 폴더에 바로, 아니면 다운로드 폴더)
    const FMT = { png: { mime: 'image/png', ext: 'png' }, webp: { mime: 'image/webp', ext: 'webp' }, jpg: { mime: 'image/jpeg', ext: 'jpg' } };
    // 손으로 고른 확장자(cutFmt · cutQ)와 지금 확장자(cutFmtNow)를 따로 적는다 — 「에셋」이 webp 로 바꿔도 「토큰」을 누르면 고르던 것으로 돌아온다
    const fmtByHand = () => ({ fmt: FMT[ls.get('cutFmt')] ? ls.get('cutFmt') : 'png', q: +(ls.get('cutQ') || 92) });
    Object.assign(co, fmtByHand(), ls.get('cutFmtNow') || {});
    function syncFmt() {
      $('fmt').value = co.fmt;
      $('q').value = co.q;
      $('q').hidden = co.fmt === 'png';
      $('fmtNote').hidden = co.fmt !== 'jpg';
      $('qV').textContent = co.fmt === 'png' ? '' : `품질 ${co.q}`;
      $('extLbl').textContent = '.' + FMT[co.fmt].ext;
      ls.set('cutFmtNow', { fmt: co.fmt, q: co.q });
      updatePreview();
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
      const c = renderFine(it, outW(it));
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
      const fh = await dir.getFileHandle(name, { create: true }),
        w = await fh.createWritable();
      await w.write(blob);
      await w.close();
    }
    // 이미 쓴 이름이면 _2, _3…
    function freeName(name, used) {
      const dot = name.lastIndexOf('.');
      let n = name,
        k = 2;
      while (used.has(n)) n = `${name.slice(0, dot)}_${k++}${name.slice(dot)}`;
      used.add(n);
      return n;
    }
    /* 고른 폴더에 같은 이름이 있으면 어떻게 할지 묻는다. 돌려주는 것 = 저장할 일들(그만두면 null) */
    async function settleNames(jobs) {
      const there = new Set();
      for (const j of jobs) if (await dir.getFileHandle(j.name).catch(() => null)) there.add(j.name);
      if (!there.size) return jobs;
      const names = [...there].slice(0, 3).join('\n') + (there.size > 3 ? '\n…' : '');
      const how = await ask(`「${dir.name}」에 같은 이름의 파일이 ${there.size}개 있어요.\n${names}`, [
        ['덮어쓰기', 'over'],
        ['번호를 붙여 따로 저장', 'number'],
        ['있는 것은 건너뛰기', 'skip'],
        ['취소', '']
      ]);
      if (!how) return null;
      if (how === 'over') return jobs;
      if (how === 'skip') return jobs.filter(j => !there.has(j.name));
      for await (const n of dir.keys()) there.add(n);
      return jobs.map(j => ({ ...j, name: freeName(j.name, there) }));
    }
    /* jobs = [{ name, make(): blob }]. 고른 폴더가 있으면 거기에, 없으면 다운로드 폴더에(여러 장이면 ZIP 하나로).
       폴더 허락은 단추를 누른 직후에만 물을 수 있어서, 그림을 만들기 전에 폴더부터 확인한다 */
    async function saveFiles(jobs, zipName) {
      if (saving || !jobs.length) return;
      saving = true;
      try {
        const used = new Set();
        jobs = jobs.map(j => ({ ...j, name: freeName(j.name, used) }));
        const toDir = await dirReady();
        if (toDir) jobs = await settleNames(jobs);
        if (jobs) await makeAndSave(jobs, toDir, zipName);
      } catch (e) {
        cutMsg('저장하지 못했어요: ' + e.message, 'err');
      }
      BG.prog(null);
      saving = false;
    }
    let saving = false;
    async function makeAndSave(jobs, toDir, zipName) {
      const out = [];
      for (const [i, j] of jobs.entries()) {
        if (jobs.length > 1) {
          BG.prog(i / jobs.length);
          cutMsg(`저장하는 중 ${i + 1} / ${jobs.length}`);
          await new Promise(res => setTimeout(res));
        }
        const blob = await j.make();
        if (toDir) await writeToDir(j.name, blob);
        else out.push({ name: j.name, blob });
      }
      const what = jobs.length === 1 ? jobs[0].name : `${jobs.length}장을`;
      if (toDir) return cutMsg(jobs.length ? `「${dir.name}」에 ${what} 저장했어요.` : '모두 이미 있어서 건너뛰었어요.', 'ok');
      if (out.length === 1) saveLocal(out[0].name, out[0].blob);
      else {
        const files = [];
        for (const f of out) files.push({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) });
        saveLocal(zipName + '.zip', makeZip(files));
      }
      cutMsg(out.length === 1 ? `${what} 다운로드 폴더에 저장했어요.` : `${what} ZIP 하나로 다운로드 폴더에 저장했어요.`, 'ok');
    }
    const jobOf = it => ({ name: outName(it), make: () => makeBlob(it) });
    $('saveOne').onclick = () => imgs[ci] && saveFiles([jobOf(imgs[ci])]);
    $('saveAll').onclick = () => saveFiles(imgs.map(jobOf), `portraits_${co.outW ? co.outW + 'px' : '원본'}`);
    $('bulkSave').onclick = () => $('saveAll').click();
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
    const SET_KEYS = Object.keys(SET_FIRST);
    const setNow = () => Object.fromEntries(SET_KEYS.map(k => [k, co[k]]));
    const PRESET = (() => {
      /* 12-28 「에셋 정리 도구」의 저장 모양 둘: 에셋 = 흰 외곽선 6px + 높이 1024 webp, 정리본 = 지우기만 한 원래 크기 PNG. 예전부터 쓰던 목록에는 한 번만 더해 준다 */
      const ASSET = [
        { name: '에셋', kind: 'all', on: false, out: { fmt: 'webp', q: 80 }, set: { shape: 'orig', outW: 1024, by: 'h', lineOn: true } },
        { name: '정리본', kind: 'all', on: false, out: { fmt: 'png' }, set: { shape: 'orig', outW: 0 } }
      ];
      const plain = { bgOn: false, bgCol: '#2b3440', ringOn: false, ringCol: '#2350d8', ringW: 4 };
      const BASIC = [
        { name: '토큰', kind: 'face', on: true, set: { ...plain, shape: 'circle', outW: 256 } },
        { name: '초상', kind: 'face', on: true, set: { ...plain, shape: 'square', outW: 512 } },
        { name: '스탠딩', kind: 'all', on: true, set: { ...plain, shape: 'fit', outW: 0 } },
        ...ASSET
      ];
      const SHAPES = { orig: '원본 비율', fit: '여백 없이', square: '정사각', circle: '원형', p34: '3:4', p23: '2:3', stand: '스탠디' };
      const list = ls.get('cutPresets') || BASIC;
      const save = () => ls.set('cutPresets', list);
      if (!ls.get('cutAssetAdded')) {
        ASSET.filter(a => !list.some(p => p.name === a.name)).forEach(a => list.push(a));
        ls.set('cutAssetAdded', 1);
        save();
      }
      const picked = () => list.filter(p => p.on);
      const note = s =>
        [
          s.shape === 'orig' && s.outW ? '' : s.shape === 'orig' ? '원본 그대로' : SHAPES[s.shape],
          s.outW ? (s.by === 'h' ? '높이 ' : '') + s.outW : s.shape === 'orig' ? '' : '원본',
          s.lineOn && '외곽선',
          s.ringOn && '테두리',
          s.bgOn && '배경'
        ]
          .filter(Boolean)
          .join(' · ');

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
        Object.assign(co, SET_FIRST, p.set, fmtByHand(), p.out);
        if (TRIM.on()) TRIM.set('crop');
        syncFmt();
        if (p.stand) Object.assign(ST, { hue: 0, pick: '' }, p.stand);
        const it = imgs[ci];
        if (it && it.auto && pose(it) === it.auto) setAuto(it, kindFor(p));
        syncSet();
        LINE.refit();
        changed();
        renderStrip();
        cutMsg(`「${p.name}」 설정으로 바꿨어요. 「전부 저장」을 누르면 모든 그림에 똑같이 들어가요.`, 'ok');
      }
      const kindFor = p => (p.kind === 'all' && p.set.shape === 'stand' ? 'stand' : p.kind);
      // 이 설정으로 한 장 그리기. 손으로 맞춘 얼굴 구도는 그대로 쓰고, 아니면 설정에 맞는 구도를 새로 잡는다. 끝나면 전부 제자리로
      function draw(it, p, fmt) {
        const keepCo = { ...co },
          keepSt = { ...ST },
          keepIt = { cx: it.cx, cy: it.cy, cw: it.cw, rot: it.rot, flip: it.flip, auto: it.auto, autoKind: it.autoKind, hadAlpha: it.hadAlpha };
        const byHand = p.kind === 'face' && (it.autoKind === 'face' || pose(it) !== it.auto),
          old = aspect(it);
        try {
          Object.assign(co, SET_FIRST, p.set);
          if (p.stand) Object.assign(ST, { hue: 0, pick: '' }, p.stand);
          if (byHand) it.cw *= Math.sqrt(aspect(it) / old);
          else {
            setAuto(it, kindFor(p));
            it.flip = keepIt.flip;
          }
          return makeCanvas(it, fmt);
        } finally {
          Object.assign(co, keepCo);
          Object.assign(ST, keepSt);
          Object.assign(it, keepIt);
        }
      }
      // png 를 켜면 도구에 돌려줄 때처럼 늘 PNG 로. 아니면 설정이 정한 확장자, 없으면 고른 확장자
      function jobs(it, png) {
        return picked().map(p => {
          const own = p.out || co,
            fmt = png ? 'png' : own.fmt,
            f = FMT[fmt];
          return {
            name: outName(it, p.name).replace(/\.\w+$/, '.' + f.ext),
            make: () => toBlob(draw(it, p, fmt), f.mime, (own.q || co.q) / 100)
          };
        });
      }
      async function files(it, png) {
        const out = [];
        for (const j of jobs(it, png)) out.push({ name: j.name, blob: await j.make() });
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
        const p = {
            name,
            kind: whole ? 'all' : 'face',
            on: true,
            set: setNow(),
            out: { fmt: co.fmt, q: co.q },
            ...(isStand() ? { stand: { ...ST } } : {})
          },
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
      $('saveSet').onclick = () => {
        const it = imgs[ci];
        if (it) saveFiles(jobs(it), safeName(it.name || it.orig));
      };
      return { render, sync, files, toolFiles };
    })();

    // ----- 웹툴로 보내기: 늘 PNG 로 (투명 유지 · 웹툴이 올릴 때 작게 바꾼다)
    $('sendOne').hidden = $('sendSet').hidden = !env.send;
    $('sendOne').onclick = () => {
      const it = imgs[ci];
      if (it) env.send(async () => [{ name: it.name.trim() || it.orig, blob: await toBlob(renderFine(it, outW(it)), 'image/png') }]);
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
        const v = TRIM.lens(it),
          [qx, qy] = toImgDelta(v, p[0] - stage.width / 2, p[1] - stage.height / 2, stage.width / v.cw);
        return [v.cx + qx, v.cy + qy];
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
          d = size() / (stage.width / TRIM.lens(it).cw);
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
        it.ver = (it.ver || 0) + 1; // 앞 붓질을 아직 합치는 중이면 그 결과가 이번 붓질을 덮지 않게
        const W = it.src.naturalWidth,
          H = it.src.naturalHeight,
          fine = it.mask ? Math.max(it.mask.width, it.mask.height) : 0, // 조각을 지운 마스크는 더 촘촘하다 — 줄이면 지운 가장자리가 되살아난다
          k = Math.min(1, Math.max(MAX, fine) / Math.max(W, H)),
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
        if (!TRIM.on() || !mode || space || !it) return false;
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
        if (!mode || !at || space) return;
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
        if (TRIM.on() && mode && !stroke) draw();
      }
      const label = () => {
        $('brushV').textContent = $('brushSize').value;
      };
      function set(v) {
        mode = v;
        press($('brushSeg'), v);
        $('brushOpt').hidden = !v;
        PIECES.sync();
        cursor();
        draw();
      }
      const cursor = () => stage.classList.toggle('brush', TRIM.on() && !!mode && !space);
      function grow(d) {
        $('brushSize').value = +$('brushSize').value + d;
        $('brushSize').oninput();
        draw();
      }
      seg('brushSeg', set);
      $('brushSize').value = ls.get('brush') || 40;
      label();
      $('brushSize').oninput = () => {
        ls.set('brush', +$('brushSize').value);
        label();
      };
      stage.addEventListener('pointerleave', () => {
        at = null;
        if (mode) draw();
      });
      const onSpace = down => e => {
        if (e.code !== 'Space' || !TRIM.on() || !isOpen() || inDialog() || e.target.matches('input,select,textarea,button:focus-visible')) return;
        space = down;
        e.preventDefault();
        cursor();
        draw();
      };
      document.addEventListener('keydown', onSpace(true));
      document.addEventListener('keyup', onSpace(false));
      return { start, move, end, hover, drawCursor, set, grow, cursor, tool: () => mode, panning: () => space };
    })();

    /* ----- 「배경 · 조각 지우기」 화면: 자르기 구도와 따로 그림 전체를 보며 지운다. 여기서 확대하고 옮긴 것은 저장되는 구도에 영향이 없다.
       lens(it) = 판이 지금 보고 있는 자리 — 자르기 화면이면 그림의 구도 자체, 이 화면이면 따로 든 보기 */
    const TRIM = (() => {
      const views = new WeakMap();
      let on = false;
      function lens(it) {
        if (!on) return it;
        const v = views.get(it) || { rot: 0, free: false },
          W = it.src.naturalWidth,
          H = it.src.naturalHeight;
        views.set(it, v);
        v.src = it.src;
        v.flip = it.flip;
        v.fit = Math.max(W, (H * stage.width) / stage.height) * 1.06;
        if (!v.free) Object.assign(v, { cx: W / 2, cy: H / 2, cw: v.fit });
        return v;
      }
      function moved(v) {
        if (!on) return changed();
        v.free = true;
        draw();
      }
      function fit() {
        const it = imgs[ci];
        if (it) views.delete(it);
        draw();
      }
      function paint(it, W, H, dpr) {
        const v = lens(it),
          s = W / v.cw,
          w = it.src.naturalWidth * s,
          h = it.src.naturalHeight * s,
          x = W / 2 - (v.flip < 0 ? it.src.naturalWidth - v.cx : v.cx) * s;
        checker(sctx, x, H / 2 - v.cy * s, w, h, 10 * dpr);
        drawImg(sctx, v, W / 2, H / 2, s, it.live || it.img);
        PIECES.paint(it, v, s, dpr);
        BRUSH.drawCursor(sctx, dpr);
      }
      function set(v) {
        on = v === 'trim';
        press($('workSeg'), v);
        $('cutBox').dataset.work = v;
        if (env.keep) ls.set('cutWork', v);
        BRUSH.cursor();
        PIECES.sync();
        resize();
      }
      const KEYS = {
        1: () => BRUSH.set(''),
        2: () => BRUSH.set('erase'),
        3: () => BRUSH.set('keep'),
        0: fit,
        '[': () => BRUSH.grow(-6),
        ']': () => BRUSH.grow(6),
        ArrowLeft: () => ci > 0 && select(ci - 1),
        ArrowRight: () => ci < imgs.length - 1 && select(ci + 1)
      };
      function key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey || !KEYS[e.key]) return;
        e.preventDefault();
        KEYS[e.key]();
      }
      $('trimFit').onclick = fit;
      return { on: () => on, lens, moved, draw: paint, set, key };
    })();

    /* ----- 떨어진 조각: 몸에서 떨어진 찌꺼기를 찾아 표시하고 지운다(계산은 js/cut_tidy.js). 지운 것은 마스크에 남으므로 되돌리기 · 「되살리기」가 그대로 된다 */
    const PIECES = (() => {
      const CAP = 2048, // 긴 변이 이보다 크면 줄여서 찾는다
        SHOW = 300; // 고르는 창에 그리는 조각 수
      const seen = new Map(); // 그림 → 찾은 것(최근 두 장만. 그림 한 장에 몇 MB 라서)
      let spot = 0,
        held = null,
        timer = 0,
        working = false;

      function look(it) {
        const img = it.img;
        if (seen.has(img)) return seen.get(img);
        const W = it.src.naturalWidth,
          H = it.src.naturalHeight,
          k = Math.min(1, CAP / Math.max(W, H)),
          c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(W * k));
        c.height = Math.max(1, Math.round(H * k));
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, c.width, c.height);
        const px = g.getImageData(0, 0, c.width, c.height),
          alpha = new Uint8Array(c.width * c.height);
        for (let i = 0; i < alpha.length; i++) alpha[i] = px.data[i * 4 + 3];
        const opaque = alpha.every(v => v > 250),
          found = opaque ? { map: null, list: [], dust: 0 } : OM_TIDY.pieces(alpha, c.width, c.height);
        Object.assign(found, { w: c.width, h: c.height, k: c.width / W, opaque, tint: null });
        const odd = found.list.filter(p => p.big || p.inner).length;
        it.pc = { img, n: found.list.length, odd, dust: found.dust, opaque, lined: !opaque && OM_TIDY.lined(px) };
        seen.set(img, found);
        if (seen.size > 2) seen.delete(seen.keys().next().value);
        return found;
      }
      const info = it => (it.pc && it.pc.img === it.img ? it.pc : null);
      function know(it) {
        if (!info(it)) {
          seen.delete(it.img);
          look(it);
        }
        return it.pc;
      }

      /* 아직 안 본 그림을 쉬는 틈에 한 장씩 */
      function scan() {
        clearTimeout(timer);
        timer = setTimeout(() => {
          const it = imgs.find(x => !x.live && !info(x));
          if (!it) return;
          know(it);
          mark(it);
          if (it === imgs[ci]) {
            sync();
            draw();
          }
          scan();
        }, 40);
        sync();
      }
      function tag(it) {
        it.tagEl = el('small', 'pcn');
        mark(it);
        return it.tagEl;
      }
      function mark(it) {
        const i = info(it);
        if (it.tagEl) it.tagEl.textContent = i && i.n ? `조각 ${i.n}` : '';
      }
      const total = () => imgs.reduce((n, it) => n + ((info(it) && it.pc.n) || 0), 0);
      function sayInfo(i) {
        if (!i) return '';
        if (i.opaque) return '투명한 곳이 없는 그림이에요. 배경부터 지워 주세요.';
        if (!i.n) return i.dust ? '떨어진 조각은 없고 작은 점만 있어요.' : '떨어진 조각이 없어요.';
        return `조각 ${i.n}개를 찾았어요.` + (i.odd ? ` 그중 ${i.odd}개는 크거나 몸 안쪽에 있어서 무기 · 귀걸이일 수 있어요.` : '');
      }
      const HINTS = {
        '': '분홍으로 표시된 조각을 누르면 지워져요. 빈 곳을 끌면 움직여요.',
        erase: '몸에 붙은 찌꺼기를 문질러 지워요.',
        keep: '지운 곳을 문지르면 원래 그림이 돌아와요.'
      };
      function sync() {
        const it = imgs[ci],
          i = it && info(it),
          some = !!i && (i.n > 0 || i.dust > 0),
          stop = working || BG.busy();
        $('pcInfo').textContent = it ? sayInfo(i) || '조각을 찾는 중…' : '그림을 불러오면 떨어진 조각을 찾아 줘요.';
        $('pcOne').textContent = '이 그림의 조각 지우기' + (i && i.n ? ` (${i.n})` : '');
        $('pcOne').disabled = stop || !some;
        $('pcAll').textContent = '조각 지우기' + (total() ? ` (${total()})` : '');
        $('pcAll').disabled = $('pcAll2').disabled = stop || !imgs.length;
        $('trimHint').textContent = !it ? '' : i && i.opaque ? '배경이 있는 그림이에요. 「이 장 배경 지우기」부터 눌러 주세요.' : HINTS[BRUSH.tool()];
      }

      /* 고른 조각을 마스크에서 뺀다. ids = 조각 번호들 · dust = 작은 점도 */
      async function clear(it, ids, dust) {
        const f = look(it),
          W = it.src.naturalWidth,
          H = it.src.naturalHeight,
          mask = document.createElement('canvas');
        mask.width = W;
        mask.height = H;
        const g = mask.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, W, H);
        g.imageSmoothingQuality = 'high';
        if (it.mask) g.drawImage(it.mask, 0, 0, W, H);
        g.imageSmoothingEnabled = false;
        g.drawImage(
          spots(f, v => (v > 0 && ids.has(v)) || (v < 0 && dust), [0, 0, 0, 255], f.k < 1),
          0,
          0,
          W,
          H
        );
        it.mask = mask;
        await BG.compose(it);
        reapply(it);
      }
      /* 고른 칸만 칠한 판. wide = 한 칸 넓게(줄여서 찾았을 때 가장자리가 남지 않게) */
      function spots(f, pick, rgba, wide) {
        const c = document.createElement('canvas');
        c.width = f.w;
        c.height = f.h;
        const g = c.getContext('2d'),
          px = g.createImageData(f.w, f.h);
        const around = wide ? [0, 1, -1, f.w, -f.w] : [0];
        for (let i = 0; i < f.map.length; i++)
          if (f.map[i] && pick(f.map[i])) around.forEach(d => px.data[(i + d) * 4 + 3] || paintAt(px, i + d, rgba));
        g.putImageData(px, 0, 0);
        return c;
      }
      function paintAt(px, i, rgba) {
        if (i >= 0 && i * 4 < px.data.length) px.data.set(rgba, i * 4);
      }
      async function clearNow(it, ids, dust, text) {
        if (working || it.live) return;
        working = true;
        HIST.mark();
        await clear(it, ids, dust).catch(e => cutMsg(e.message, 'err'));
        working = false;
        spot = 0;
        renderStrip();
        changed();
        cutMsg(text, 'ok');
      }
      $('pcOne').onclick = () => {
        const it = imgs[ci];
        if (!it) return;
        const list = look(it).list;
        clearNow(it, new Set(list.map(p => p.g)), true, `${list.length ? `조각 ${list.length}개를` : '작은 점을'} 지웠어요. 잘못 지웠으면 Ctrl+Z.`);
      };

      // ----- 판에서: 표시 · 누르기
      const toStage = (v, s, x, y) => [stage.width / 2 + (x - v.cx) * s * v.flip, stage.height / 2 + (y - v.cy) * s];
      function boxOnStage(f, p, v, s, pad) {
        const a = toStage(v, s, p.x0 / f.k, p.y0 / f.k),
          b = toStage(v, s, (p.x1 + 1) / f.k, (p.y1 + 1) / f.k),
          x = Math.min(a[0], b[0]) - pad;
        return { x, y: a[1] - pad, w: Math.abs(b[0] - a[0]) + pad * 2, h: b[1] - a[1] + pad * 2 };
      }
      const live = it => (it && !it.live && info(it) && !it.pc.opaque ? look(it) : null);
      function paint(it, v, s, dpr) {
        const f = live(it);
        if (!f || !f.list.length) return;
        if (!f.tint) f.tint = spots(f, x => x > 0, [255, 79, 121, 150]);
        drawImg(sctx, v, stage.width / 2, stage.height / 2, s, f.tint);
        for (const p of f.list) {
          const b = boxOnStage(f, p, v, s, 6 * dpr),
            hot = !BRUSH.tool() && p.g === spot;
          if (hot) {
            sctx.fillStyle = 'rgba(255,79,121,.35)';
            sctx.fillRect(b.x, b.y, b.w, b.h);
          }
          sctx.lineWidth = (hot ? 3 : 1.5) * dpr;
          sctx.strokeStyle = hot ? '#fff' : '#ff4f79';
          sctx.strokeRect(b.x, b.y, b.w, b.h);
        }
      }
      function at(pt) {
        const it = imgs[ci],
          f = TRIM.on() && !BRUSH.tool() && !BRUSH.panning() && live(it);
        if (!f) return 0;
        const v = TRIM.lens(it),
          dpr = window.devicePixelRatio || 1;
        let best = 0,
          area = Infinity;
        for (const p of f.list) {
          const b = boxOnStage(f, p, v, stage.width / v.cw, 8 * dpr);
          if (pt[0] < b.x || pt[0] > b.x + b.w || pt[1] < b.y || pt[1] > b.y + b.h || b.w * b.h >= area) continue;
          area = b.w * b.h;
          best = p.g;
        }
        return best;
      }
      function hover(pt) {
        const g = at(pt);
        stage.style.cursor = g ? 'pointer' : '';
        if (g === spot) return;
        spot = g;
        draw();
      }
      // 조각 위에서 누르면 뗄 때 지운다. 끌면 이동으로 넘긴다(휴대폰에서 두 손가락 확대를 하다 지워지지 않게)
      function press(pt) {
        const g = at(pt);
        held = g ? { g, pt } : null;
      }
      function holding(pt) {
        if (!held) return false;
        if (Math.hypot(pt[0] - held.pt[0], pt[1] - held.pt[1]) < 6 * (window.devicePixelRatio || 1)) return true;
        held = null;
        return false;
      }
      function tap(pt) {
        if (held && at(pt) === held.g) clearNow(imgs[ci], new Set([held.g]), false, '조각을 지웠어요. 잘못 지웠으면 Ctrl+Z.');
      }

      // ----- 모든 그림에서 골라 지우기
      /* 12-26 떨어진 조각이 모두 귀걸이였던 일이 있어, 한꺼번에 지우기 전에 무엇을 지우는지 보여 준다. 크거나 몸 안쪽인 것은 빼고 시작한다 */
      async function openSheet() {
        const cells = [];
        let specks = [];
        working = true;
        for (const [i, it] of imgs.entries()) {
          BG.prog(i / imgs.length);
          cutMsg(`조각 찾는 중 ${i + 1} / ${imgs.length}`);
          await new Promise(res => setTimeout(res));
          const f = look(it);
          if (f.dust) specks.push(it);
          f.list.forEach(p =>
            cells.push({ it, g: p.g, odd: p.big || p.inner, on: !p.big && !p.inner, pic: cells.length < SHOW ? shotOf(it, f, p) : null })
          );
        }
        BG.prog(null);
        working = false;
        if (!cells.length) return noPieces(specks);
        cutMsg('');
        const ok = await pickCells(cells);
        if (ok) await clearMany(cells, specks);
        sync();
      }
      async function noPieces(specks) {
        const clearIt = imgs.filter(it => !know(it).opaque).length;
        if (specks.length) await clearMany([], specks);
        else cutMsg(clearIt ? '떨어진 조각이 없어요.' : '투명한 곳이 있는 그림이 없어요. 배경부터 지워 주세요.', clearIt ? 'ok' : 'err');
        sync();
      }
      function shotOf(it, f, p) {
        const S = 176,
          w = (p.x1 - p.x0 + 1) / f.k,
          h = (p.y1 - p.y0 + 1) / f.k,
          side = Math.max(w, h) * 1.5 + 60,
          k = S / side,
          x = (p.x0 + p.x1 + 1) / 2 / f.k - side / 2,
          y = (p.y0 + p.y1 + 1) / 2 / f.k - side / 2,
          c = document.createElement('canvas');
        c.width = c.height = S;
        const g = c.getContext('2d');
        g.fillStyle = co.ground || '#55585d';
        g.fillRect(0, 0, S, S);
        g.imageSmoothingQuality = 'high';
        g.drawImage(it.img, -x * k, -y * k, it.src.naturalWidth * k, it.src.naturalHeight * k);
        g.strokeStyle = '#ff4f79';
        g.lineWidth = 2;
        g.strokeRect((S - w * k) / 2 - 5, (S - h * k) / 2 - 5, w * k + 10, h * k + 10);
        return c;
      }
      function pickCells(cells) {
        const dlg = $('pcSheet'),
          box = $('pcCells');
        const count = () => {
          const n = cells.filter(c => c.on).length;
          $('pcGo').textContent = n ? `고른 조각 ${n}개 지우기` : '지울 것을 골라 주세요';
          $('pcGo').disabled = !n;
        };
        const cellEl = c => {
          const b = el('button', 'pccell');
          b.type = 'button';
          b.title = c.it.name;
          b.append(c.pic, el('span', null, c.it.name || c.it.orig));
          b.setAttribute('aria-pressed', c.on ? 'true' : 'false');
          b.onclick = () => {
            c.on = !c.on;
            b.setAttribute('aria-pressed', c.on ? 'true' : 'false');
            count();
          };
          return b;
        };
        const section = (title, list) => {
          if (!list.length) return [];
          const drawn = list.filter(c => c.pic).map(c => [c, cellEl(c)]),
            grid = el('div', 'pcgrid'),
            head = el('div', 'row'),
            all = el('button', 'tiny', '모두 고르기 · 빼기');
          all.type = 'button';
          all.onclick = () => {
            const on = !list.every(c => c.on);
            list.forEach(c => (c.on = on));
            drawn.forEach(([, b]) => b.setAttribute('aria-pressed', on ? 'true' : 'false'));
            count();
          };
          grid.append(...drawn.map(([, b]) => b));
          const more = list.length - drawn.length;
          head.append(el('span', 'label', `${title} ${list.length}개` + (more ? ` (그림은 ${drawn.length}개까지)` : '')), all);
          return [head, grid];
        };
        box.replaceChildren(
          ...section(
            '지울 조각',
            cells.filter(c => !c.odd)
          ),
          ...section(
            '확인해 볼 조각 — 크거나 몸 안쪽이라 무기 · 귀걸이일 수 있어요 ·',
            cells.filter(c => c.odd)
          )
        );
        count();
        return new Promise(res => {
          let ok = false;
          $('pcGo').onclick = () => {
            ok = true;
            dlg.close();
          };
          $('pcX').onclick = () => dlg.close();
          dlg.onclose = () => res(ok);
          dlg.showModal();
        });
      }
      async function clearMany(cells, specks) {
        const picked = cells.filter(c => c.on),
          todo = [...new Set([...picked.map(c => c.it), ...specks])];
        working = true;
        HIST.mark();
        for (const [i, it] of todo.entries()) {
          BG.prog(i / todo.length);
          cutMsg(`조각 지우는 중 ${i + 1} / ${todo.length}`);
          await clear(it, new Set(picked.filter(c => c.it === it).map(c => c.g)), true);
        }
        working = false;
        BG.prog(null);
        renderStrip();
        changed();
        const left = cells.length - picked.length;
        cutMsg(
          `${todo.length}장에서 ${picked.length ? `조각 ${picked.length}개를` : '작은 점을'} 지웠어요.${left ? ` ${left}개는 남겨 뒀어요.` : ''} Ctrl+Z 한 번이면 모두 돌아와요.`,
          'ok'
        );
      }
      $('pcAll').onclick = $('pcAll2').onclick = openSheet;

      return { scan, sync, tag, know, paint, hover, press, holding, tap, release: () => (held = null) };
    })();

    /* ----- 인물 외곽선: 투명한 그림의 둘레를 따라 원본 크기에서 두른 뒤 자르고 줄인다(기존 에셋과 같은 차례).
       이미 흰 외곽선이 있는 그림은 스스로 빠지고, 장마다 「이 그림에는 넣지 않기」로 바꿀 수 있다(noLine: 안 정함이면 자동) */
    const LINE = (() => {
      const made = new Map(); // 그림 → { key, canvas }. 최근 세 장만
      const skip = it => it.noLine ?? PIECES.know(it).lined;
      const ready = it => co.lineOn && !isStand() && (!!it.mask || it.srcAlpha) && !skip(it);
      function of(it) {
        if (!ready(it)) return it.img;
        const key = co.lineW + co.lineCol,
          old = made.get(it.img);
        if (old && old.key === key) return old.canvas;
        const c = document.createElement('canvas');
        c.width = it.src.naturalWidth;
        c.height = it.src.naturalHeight;
        const g = c.getContext('2d', { willReadFrequently: true }),
          rgb = [1, 3, 5].map(i => parseInt(co.lineCol.slice(i, i + 2), 16));
        g.drawImage(it.img, 0, 0, c.width, c.height);
        g.putImageData(OM_TIDY.line(g.getImageData(0, 0, c.width, c.height), co.lineW, rgb), 0, 0);
        made.delete(it.img);
        made.set(it.img, { key, canvas: c });
        if (made.size > 3) made.delete(made.keys().next().value);
        return c;
      }
      /* 「여백 없이」로 자를 때 외곽선이 잘리지 않게 그만큼 넓힌다(그림 밖으로는 안 나간다) */
      function grow(it, b) {
        if (!ready(it)) return b;
        const x = Math.max(0, b.x - co.lineW),
          y = Math.max(0, b.y - co.lineW);
        return {
          x,
          y,
          w: Math.min(it.src.naturalWidth, b.x + b.w + co.lineW) - x,
          h: Math.min(it.src.naturalHeight, b.y + b.h + co.lineW) - y
        };
      }
      // 외곽선에 따라 넓이가 달라지는 것은 「여백 없이」뿐
      function refit(change) {
        const still = imgs.filter(it => it.auto && pose(it) === it.auto);
        if (change) change();
        if (co.shape === 'fit') still.forEach(it => setAuto(it, it.autoKind));
      }
      function note(it) {
        if (!it) return '';
        if (!it.mask && !it.srcAlpha) return '배경이 있는 그림이라 안 들어가요. 배경부터 지워 주세요.';
        return it.noLine == null && skip(it) ? '이미 흰 외곽선이 있는 그림이라 뺐어요.' : '';
      }
      function sync(it) {
        $('lineBox').hidden = !co.lineOn;
        if (!co.lineOn) return;
        $('lineSkip').checked = !!it && skip(it);
        $('lineSkip').disabled = !it;
        $('lineNote').textContent = note(it);
      }
      const set = change => {
        refit(change);
        syncSet();
        changed();
      };
      $('lineOn').onchange = e => set(() => (co.lineOn = e.target.checked));
      $('lineW').oninput = e => set(() => (co.lineW = +e.target.value));
      $('lineCol').oninput = e => set(() => Object.assign(co, { lineCol: e.target.value, lineOn: true }));
      $('lineSkip').onchange = e => imgs[ci] && set(() => (imgs[ci].noLine = e.target.checked));
      return { of, grow, refit, sync };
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
      const FIELDS = ['cx', 'cy', 'cw', 'rot', 'flip', 'name', 'auto', 'autoKind', 'mask', 'hard', 'img', 'hadAlpha', 'noLine'];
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
        if (!isOpen() || inDialog() || !(e.ctrlKey || e.metaKey) || e.target.matches('input[type=text],input[type=number],textarea')) return;
        const k = e.key.toLowerCase(),
          d = k === 'y' || (k === 'z' && e.shiftKey) ? 1 : k === 'z' ? -1 : 0;
        if (d) {
          e.preventDefault();
          go(d);
        }
      });
      return { mark, sync };
    })();

    /* 12-28 망령 「기존 업로더랑 연계하는 기능도 제대로 넣어둬 배경제거하고 에셋정리기 하기 편하게」: 다른 창이 이 장을 ?guest 로 열고 그림을 맡기면 받아서 열고,
       다듬은 뒤 「돌려주기」 로 지금 저장 설정 그대로 한 장씩 돌려준다(나나시코 「그림 고르기」 도구 — PC 의 파일로 연 장이라 주소가 달라도 받는다).
       맡은 그림에는 guest 표시('new' 맡음 · 'sent' 돌려줌)를 해서 하던 그림과 섞이지 않고, 다음 묶음이 오면 이미 돌려준 것은 띠에서 뺀다.
       주고받는 말 — 이 장: { src: 'om-cut-guest', t: 'ready' | 'took', n | 'file', name, orig, i, n, blob, bg, low, why | 'done', n | 'note', text }
                    연 창: { src: 'om-cut-host', t: 'files', files, label, work, model | 'got', ok, why } — 'file' 하나마다 'got' 을 기다린다
       'file' 의 bg = 배경을 어떻게 했나('done' 지움 · 'had' 처음부터 없었음 · 'none' 못 지움), low = 고른 모델 대신 쓴 모델, why = 못 지운 까닭 */
    /* 12-28 망령 「원본 폴더와 출력 폴더만 고르면 끝까지 도는 완성판」: work 'auto' 로 맡긴 그림은 한 장씩 배경을 지워 바로 돌려준다
       (「폴더 통째로 배경 지우기」 탭 js/cut_batch.js 가 이 장을 안에 띄워 쓴다 — 그래서 연 창이 없으면 바깥 창을 본다). 한 장이 안 돼도 멈추지 않고 bg 'none' 으로 알린다.
       지우는 동안의 안내 글은 'note' 로 알려서, 바깥 창이 멈춘 것인지 오래 걸리는 것인지 가릴 수 있다 */
    const GUEST = (() => {
      const host = new URLSearchParams(location.search).has('guest') ? window.opener || (window.parent !== window ? window.parent : null) : null;
      const WAIT = 30000,
        NOTE_EVERY = 700;
      let to = '*',
        label = '보낸 곳',
        busy = false,
        wait = null;
      const mine = () => imgs.filter(it => it.guest);
      const say = m => host.postMessage({ src: 'om-cut-guest', ...m }, to);
      const stem = name => String(name).replace(/\.[^.]+$/, '');
      function sync() {
        const n = mine().length;
        $('guestBack').hidden = !host || !n;
        $('guestBack').disabled = busy;
        $('guestBack').textContent = `「${label}」에 돌려주기 (${n}장)`;
      }
      // 이미 돌려준 그림을 띠에서 뺀다. 되돌리기(Ctrl+Z)로 다시 꺼낼 수 있다
      function dropSent() {
        const sent = imgs.filter(it => it.guest === 'sent');
        if (!sent.length) return 0;
        HIST.mark();
        for (const it of sent) imgs.splice(imgs.indexOf(it), 1);
        select(Math.min(ci, imgs.length - 1));
        return sent.length;
      }
      async function take(m) {
        const files = [...(m.files || [])].filter(f => f instanceof Blob && f.name);
        if (!files.length) return;
        label = String(m.label || label).slice(0, 30);
        const gone = dropSent();
        await addFiles(files);
        for (const f of files) {
          const it = imgs.find(x => x.blob === f || (x.blob && x.blob.size === f.size && x.orig === stem(f.name)));
          if (it) it.guest = 'new';
        }
        if (m.work === 'trim') TRIM.set('trim');
        sync();
        settle();
        const n = imgs.filter(it => it.guest === 'new').length;
        cutMsg(
          `「${label}」에서 그림 ${n}장을 받았어요.${gone ? ` 이미 돌려준 ${gone}장은 뺐어요.` : ''} 다 다듬은 뒤 「돌려주기」 를 눌러 주세요.`,
          'ok'
        );
        say({ t: 'took', n });
        if (m.work === 'auto') auto(m.model);
      }
      const answer = () =>
        new Promise((res, rej) => {
          wait = { res, rej };
          setTimeout(() => rej(new Error('그림을 보낸 창이 답하지 않아요.')), WAIT);
        });
      function onGot(m) {
        if (!wait) return;
        if (m.ok === false) wait.rej(new Error(String(m.why || '보낸 창이 저장하지 못했어요.')));
        else wait.res();
      }
      const bgOf = it => (it.mask ? 'done' : it.srcAlpha ? 'had' : 'none');
      // list 를 한 장씩 돌려준다. first 가 있으면 돌려주기 전에 그 장에 먼저 한다(스스로 배경 지우기)
      async function give(list, first) {
        if (busy || !list.length) return;
        if (host.closed) return cutMsg('그림을 보낸 창이 닫혀 있어요. 「전부 저장」 으로 저장해 주세요.', 'err');
        busy = true;
        sync();
        const used = new Set();
        try {
          for (const [i, it] of list.entries()) {
            if (first) await first(it);
            BG.prog(i / list.length);
            cutMsg(`돌려주는 중 ${i + 1} / ${list.length}`);
            const how = { bg: bgOf(it), low: it.low || '', why: it.why || '' };
            say({ t: 'file', name: freeName(outName(it), used), orig: it.orig, i, n: list.length, ...how, blob: await makeBlob(it) });
            await answer();
            it.guest = 'sent';
          }
          say({ t: 'done', n: list.length });
          cutMsg(`「${label}」에 ${list.length}장을 돌려줬어요. 그 창에서 저장된 자리를 볼 수 있어요.`, 'ok');
        } catch (e) {
          cutMsg('돌려주다 멈췄어요: ' + e.message, 'err');
        }
        BG.prog(null);
        wait = null;
        busy = false;
        sync();
        settle();
      }
      const back = () => give(mine());
      async function auto(model) {
        if ([...$('bgModel').options].some(o => o.value === model)) $('bgModel').value = model;
        let told = '';
        const noteT = setInterval(() => {
          const text = $('bgMsg').textContent || $('cutMsg').textContent;
          if (text !== told) say({ t: 'note', text: (told = text) });
        }, NOTE_EVERY);
        await give(
          imgs.filter(it => it.guest === 'new'),
          async it => {
            if (it.srcAlpha) return;
            BG.run([it]);
            await BG.idle();
          }
        );
        clearInterval(noteT);
      }
      const ON = { files: take, got: onGot };
      function open() {
        if (!host) return;
        window.addEventListener('message', e => {
          if (e.source !== host || !e.data || e.data.src !== 'om-cut-host' || !ON[e.data.t]) return;
          to = e.origin === 'null' ? '*' : e.origin;
          ON[e.data.t](e.data);
        });
        $('guestBack').onclick = back;
        say({ t: 'ready' });
      }
      return { sync, open };
    })();

    // ----- 기억하기: 설정은 늘, 그림은 env.keep 일 때만. 다음에 열면 하던 그대로
    const KEEP = (() => {
      const LIST = 'cutList',
        MAX = 100,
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
          list.map(({ id, name, orig, cx, cy, cw, rot, flip, auto, autoKind, hard, noLine, guest, mask }) => ({
            id,
            name,
            orig,
            guest,
            cx,
            cy,
            cw,
            rot,
            flip,
            auto,
            autoKind,
            hard,
            noLine,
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
      async function openOne(x) {
        const blob = await get(src(x.id));
        if (!blob) return null;
        const img = await loadImg(blob),
          { masked, ...rest } = x,
          it = { ...rest, blob, img, src: img, mask: null, thumb: null };
        const keep = pose(it);
        autoFit(it);
        it.srcAlpha = it.hadAlpha;
        [it.cx, it.cy, it.cw, it.rot, it.flip] = [x.cx, x.cy, x.cw, x.rot, x.flip];
        stored.set(x.id, null);
        const mb = masked && (await get(msk(x.id)));
        if (mb) {
          const m = await loadImg(mb),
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
    co.ground = ls.get('cutGround') || '';
    showGround();
    syncSet();
    TRIM.set(env.keep && ls.get('cutWork') === 'trim' ? 'trim' : 'crop');
    PRESET.render();
    new ResizeObserver(resize).observe(stage);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
    renderStrip();
    updatePreview();
    HIST.mark();
    HIST.sync();
    KEEP.restore();
    GUEST.open();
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
