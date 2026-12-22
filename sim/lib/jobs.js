/* 오래 걸리는 일(던전 여러 판 · 모의전 · 총당 · 던전 검증)의 목록 — 화면이 시작하고, 진행을 묻고, 멈춘다. 돌리기는 runner.js 일꾼들이 한다.
   일 하나 = WORK 의 함수(body, job). job.play(tasks, view) 로 판을 돌리면 끝난 수가 저절로 세어지고, view(지금까지 끝난 판) 이 중간 결과가 된다 */
'use strict';
const KEEP_DONE_MS = 10 * 60000;
/* 창을 닫아 아무도 묻지 않는 일은 멈춘다 (기록에 남기는 일은 끝까지). 뒤에 둔 탭은 브라우저가 1분에 한 번만 묻게 하므로 넉넉히 */
const LONELY_MS = 5 * 60000;

function createJobs(runner, work) {
  const jobs = new Map();
  let serial = 0;

  function sweep() {
    for (const [id, job] of jobs) if (job.endAt && Date.now() - job.endAt > KEEP_DONE_MS) jobs.delete(id);
  }
  function start(name, body) {
    if (!work[name]) throw new Error('모르는 일: ' + name);
    sweep();
    const id = 'job' + ++serial;
    const job = {
      id,
      name,
      at: Date.now(),
      done: 0,
      total: 0,
      note: '',
      view: null,
      stopped: false,
      signal: null,
      seenAt: Date.now(),
      keep: !!(body && body.save)
    };
    job.play = async (tasks, view, base) => {
      if (job.stopped) return [];
      const signal = (job.signal = {});
      job.total = (base || 0) + tasks.length;
      job.done = base || 0;
      let finished = 0,
        shown = -1;
      const rows = await runner.map(
        tasks,
        (all, solid) => {
          job.done = (base || 0) + ++finished;
          if (!job.keep && Date.now() - job.seenAt > LONELY_MS) halt(job);
          /* 중간 결과는 물어볼 때만 셈한다 */
          if (view && solid !== shown) job.view = () => view(all.slice(0, solid));
          shown = solid;
        },
        signal
      );
      return rows;
    };
    jobs.set(id, job);
    Promise.resolve()
      .then(() => work[name](body || {}, job))
      .then(
        result => Object.assign(job, { result, endAt: Date.now() }),
        e => Object.assign(job, { error: (e && e.message) || String(e), endAt: Date.now() })
      );
    return { id };
  }
  const find = id => {
    const job = jobs.get(String(id));
    if (!job) throw new Error('그 일은 이미 끝나 지워졌어요');
    return job;
  };
  /* since = 화면이 이미 본 끝난 판 수. 그대로면 중간 결과를 다시 보내지 않는다 */
  function look(id, since) {
    const job = find(id);
    job.seenAt = Date.now();
    const out = { id, done: job.done, total: job.total, note: job.note, ms: (job.endAt || Date.now()) - job.at, stopped: job.stopped };
    if (job.error) return Object.assign(out, { failed: job.error });
    if (job.endAt) return Object.assign(out, { result: job.result });
    if (job.view && job.done !== since) out.partial = job.view();
    return out;
  }
  function halt(job) {
    job.stopped = true;
    if (job.signal && job.signal.stop) job.signal.stop();
  }
  function stop(id) {
    halt(find(id));
    return { ok: 1 };
  }
  return { start, look, stop };
}
module.exports = { createJobs };
