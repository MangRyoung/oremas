/* 오래 걸리는 일(서버 lib/work.js 의 run · autoTest · battle · league · genDungeon)을 시키고 진행 막대 · 멈추기 단추 · 중간 결과를 그린다.
   index.html 의 본 스크립트보다 먼저 읽히고, 부를 때는 거기의 api · esc 를 쓴다 */
'use strict';
const JOB_LOOK_MS = 400;
const waitMs = ms => new Promise(done => setTimeout(done, ms));
/* 초 → 「3분 20초」 */
function spanKo(ms) {
  const sec = Math.max(1, Math.round(ms / 1000));
  if (sec < 60) return sec + '초';
  const min = Math.floor(sec / 60);
  if (min < 60) return min + '분' + (sec % 60 && min < 10 ? ' ' + (sec % 60) + '초' : '');
  return Math.floor(min / 60) + '시간' + (min % 60 ? ' ' + (min % 60) + '분' : '');
}
/* 판마다 걸린 시간을 일의 종류마다 기억해 다음에 돌리기 전에 어림을 보여 준다 */
const JobPace = {
  read() {
    try {
      return JSON.parse(localStorage.getItem('sim_pace') || '{}');
    } catch (e) {
      return {};
    }
  },
  of(kind) {
    return +this.read()[kind] || 0;
  },
  learn(kind, ms, done) {
    if (!kind || done < 3) return;
    const pace = this.read();
    pace[kind] = Math.round(ms / done);
    try {
      localStorage.setItem('sim_pace', JSON.stringify(pace));
    } catch (e) {}
  }
};
function jobBarHtml() {
  return `<div class="jobbar" role="status"><div class="jb-track"><i></i></div><span class="jb-text">준비하는 중…</span><button class="b sm" data-jobstop title="지금까지 끝난 판만으로 결과를 내요">멈추기</button></div>`;
}
function paintJobBar(box, look) {
  const share = look.total ? look.done / look.total : 0;
  box.querySelector('.jb-track i').style.width = (share * 100).toFixed(1) + '%';
  const left = look.done > 1 ? (look.ms / look.done) * (look.total - look.done) : 0;
  const words = [look.note, look.total ? `${look.done} / ${look.total}판` : '준비하는 중…'];
  if (look.stopped) words.push('멈추는 중…');
  else if (left > 1500) words.push('남은 약 ' + spanKo(left));
  box.querySelector('.jb-text').textContent = words.filter(Boolean).join(' · ');
}
/* 한두 번 안 닿는 것은 넘기고, 계속 안 닿으면 알린다 */
async function lookJob(id, since) {
  for (let tries = 0; ; tries++) {
    try {
      return await api('job', { id, since });
    } catch (e) {
      if (!(e instanceof TypeError)) throw e;
      if (tries >= 4) throw new Error('시뮬 서버에 닿지 않아요 — 검은 실행 창이 켜져 있는지 봐 주세요');
      await waitMs(1000);
    }
  }
}
/* 일 하나를 끝까지: opt = {bar: 진행 막대를 그릴 칸, kind: 걸린 시간을 기억할 이름, onPartial(중간 결과, 진행)}.
   → {result, ms, stopped, done, total}. 한 판도 못 끝내고 멈췄으면 result 는 빈 값 */
async function runJob(name, body, opt) {
  const { bar, kind, onPartial } = opt || {};
  const { id } = await api('jobStart', { name, body });
  if (bar) {
    bar.innerHTML = jobBarHtml();
    bar.querySelector('[data-jobstop]').onclick = async e => {
      e.target.disabled = true;
      await api('jobStop', { id }).catch(() => {});
    };
  }
  try {
    let since = -1;
    for (;;) {
      await waitMs(JOB_LOOK_MS);
      const look = await lookJob(id, since);
      since = look.done;
      if (look.failed) throw new Error(look.failed);
      if ('result' in look) {
        JobPace.learn(kind, look.ms, look.done);
        return look;
      }
      if (bar) paintJobBar(bar, look);
      if (look.partial && onPartial) onPartial(look.partial, look);
    }
  } finally {
    if (bar) bar.innerHTML = '';
  }
}
/* 비율 하나의 흔들림(95%, 윌슨 구간의 반폭). 0% · 100% 에서도 0 이 되지 않는다 */
function shareErr(share, n) {
  if (!n) return 1;
  const z = 1.96;
  return (z / (1 + (z * z) / n)) * Math.sqrt((share * (1 - share)) / n + (z * z) / (4 * n * n));
}
const errKo = (share, n) => '±' + Math.max(1, Math.round(shareErr(share, n) * 100)) + '%p';
/* 판 수 칸 옆 한 줄: 흔들림과 걸리는 시간 */
function paceKo(kind, n) {
  const pace = JobPace.of(kind);
  return `흔들림 ${errKo(0.5, n)} 안쪽` + (pace ? ` · 약 ${spanKo(pace * n)}` : '');
}
