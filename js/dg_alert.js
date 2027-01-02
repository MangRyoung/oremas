/* 던전 경계도 창 — 01-03 망령 「경계는 이걸 클릭해서 조절창이랑 룰 볼 수 있게 하는게 낫지 않아?」:
   무대의 SECURITY 칸을 누르면 열린다. GM 은 올리고 내리기 + 규칙, 플레이어는 지금 단계 + 규칙만.
   단계 · 수치는 dungeon_ui 의 것을 받아 쓴다(env) — 여기서 따로 적지 않는다 */
window.OM_DGAL = (() => {
  const sgn = n => (n < 0 ? '−' + -n : '+' + n);
  let env = null;
  function stepsHTML() {
    const btn = (a, v, why, num, name) =>
      `<button type="button" class="dgal-b ${num[0] === '−' ? 'dn' : 'up'}" data-al-do="${a}" data-v="${v}" data-w="${why}"><b>${num}</b><small>${name}</small></button>`;
    return (
      btn('enc', 'spot', '', '+10', '들켰다!') +
      env.STEPS.map(([n, , why]) => btn('al', n, why, sgn(n), why || (n > 0 ? '조금 올림' : '조금 내림'))).join('')
    );
  }
  function ctrlHTML(al) {
    return `<section class="dgw-sec"><div class="dgw-h"><b>조절</b><small>누르면 바로 바뀌고 채팅에 남는다</small></div><div class="dgal-bs">${stepsHTML()}</div>
    <div class="dgal-set"><label for="dgAlN">직접 적기</label><input type="number" id="dgAlN" min="0" max="100" value="${al}"><button type="button" class="dgw-b sm" data-al-do="set">바꾸기</button>${al >= 100 ? '<button type="button" class="dgw-b sm" data-al-do="kick">강제 퇴출 처리</button>' : ''}</div></section>`;
  }
  function levelsHTML(lv) {
    return env.LV.map(([from, name, , text], i) => {
      const to = env.LV[i + 1] ? env.LV[i + 1][0] - 1 : 0;
      return `<li class="${i === lv ? 'on' : ''}" style="--lc:${env.LVC[i]}"><span>${to ? `${from}~${to}` : from}%</span><b>${name}</b><p>${text}</p></li>`;
    }).join('');
  }
  function whenHTML(d) {
    const rows = [
      ['던전에 들어설 때', `${env.START}%에서 시작`],
      ['처음 가는 방', sgn(env.ROOM)],
      ['야생에게 들켰을 때', '+10'],
      ['휴식처에서 쉴 때 (긴 휴식 제외)', sgn(env.REST)],
      ...env.battle(d)
    ];
    return rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  }
  function draw() {
    const box = document.getElementById('dgAl');
    const d = box && env.cur();
    if (!d) return;
    const typing = document.activeElement && document.activeElement.id === 'dgAlN';
    if (typing && box.dataset.al === String(d.al)) return;
    const al = Math.max(0, Math.min(100, +d.al || 0));
    const lv = env.lvOf(al);
    box.dataset.al = String(d.al);
    box.style.setProperty('--lc', env.LVC[lv]);
    const marks = env.LV.slice(1, 4)
      .map(([from, name]) => `<i style="left:${from}%"><small>${from} ${name}</small></i>`)
      .join('');
    box.innerHTML = `${env.winHead(d.n || '던전', '경계도')}
   <div class="dgal-now"><b>${al}<small>%</small></b><div><strong>${env.LV[lv][1]}</strong><p>${env.LV[lv][3]}</p></div></div>
   <div class="dgal-bar"><span style="width:${al}%"></span>${marks}</div>
   ${env.gm() ? ctrlHTML(al) : ''}
   <section class="dgw-sec"><div class="dgw-h"><b>단계마다 달라지는 것</b></div><ul class="dgal-lv">${levelsHTML(lv)}</ul></section>
   <section class="dgw-sec"><div class="dgw-h"><b>오르내리는 때</b></div><div class="dgal-when">${whenHTML(d)}</div></section>`;
  }
  async function onClick(e) {
    const b = e.target.closest('[data-al-do]');
    const d = b && env.cur();
    if (!d) return;
    const k = b.dataset.alDo;
    if (k !== 'set') await env.act(k, b);
    else {
      const to = Math.max(0, Math.min(100, Math.round(+document.getElementById('dgAlN').value || 0)));
      await env.act('al', { dataset: { v: to - (+d.al || 0), w: '직접' } });
    }
    draw();
  }
  function open(e) {
    env = e;
    env.openWin('dgw-mid', '<div id="dgAl" class="dgw dgal"></div>').addEventListener('click', onClick);
    draw();
  }
  return { open, draw: () => env && draw() };
})();
