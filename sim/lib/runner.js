/* 12-22 판을 여러 줄로 나눠 돌리기 — 12-15 부터 웹툴 공격 창을 그대로 돌리면서 던전 한 판이 3 ~ 4초가 됐다(300판 = 20분). 한 줄로 돌리면 화면 서버까지 멈춰 있었다.
   createRunner({snapFile}) → {map(tasks, onRow, signal), size, close}. tasks 의 차례대로 rows 가 채워지고, 씨앗이 같으면 한 줄로 돌린 것과 글자까지 같다.
   스냅샷 · 야생 · 특성 파일이 바뀌면 일꾼을 새로 띄운다(dataStamp) */
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { Worker } = require('worker_threads');
const SIM = path.resolve(__dirname, '..');
const WATCHED = ['data/wild', 'data/abil', 'data/maker_dbedit.json'];
/* 한 코어는 화면 · 다른 일에 남긴다. SIM_JOBS 로 바꿀 수 있다 */
const poolSize = () => Math.max(1, +process.env.SIM_JOBS || Math.min(8, os.cpus().length - 1));

function filesOf(p) {
  if (!fs.existsSync(p)) return [];
  if (!fs.statSync(p).isDirectory()) return [p];
  return fs
    .readdirSync(p)
    .filter(f => f.endsWith('.json'))
    .map(f => path.join(p, f));
}
function dataStamp(snapFile) {
  return [snapFile, ...WATCHED.flatMap(p => filesOf(path.join(SIM, p)))]
    .map(f => {
      const s = fs.statSync(f);
      return f + s.mtimeMs + '_' + s.size;
    })
    .join('|');
}

function createRunner(opt) {
  const snapFile = () => (typeof opt.snapFile === 'function' ? opt.snapFile() : opt.snapFile);
  let crew = [],
    stamp = '';
  const queue = []; // 기다리는 판 {task, done}
  let serial = 0;

  function hire() {
    const worker = new Worker(path.join(__dirname, 'runner_worker.js'), { workerData: { snapFile: snapFile() } });
    const hand = { worker, now: null };
    const fail = why => {
      const job = hand.now;
      hand.now = null;
      crew = crew.filter(x => x !== hand);
      if (job) job.done({ error: why });
      feed();
    };
    worker.on('message', msg => {
      const job = hand.now;
      hand.now = null;
      if (job) job.done(msg);
      feed();
    });
    worker.on('error', e => fail(e.message));
    worker.unref();
    crew.push(hand);
  }
  function feed() {
    while (queue.length) {
      let hand = crew.find(x => !x.now);
      if (!hand && crew.length < poolSize()) {
        hire();
        hand = crew[crew.length - 1];
      }
      if (!hand) break;
      hand.now = queue.shift();
      hand.worker.ref();
      hand.worker.postMessage({ no: ++serial, task: hand.now.task });
    }
    for (const hand of crew) if (!hand.now) hand.worker.unref();
  }
  function freshen() {
    const now = dataStamp(snapFile());
    if (now === stamp) return;
    stamp = now;
    /* 돌고 있는 일꾼은 하던 판까지만 하고 물러난다 */
    for (const hand of crew) {
      if (!hand.now) hand.worker.terminate();
      else {
        const job = hand.now;
        const done = job.done;
        job.done = msg => {
          hand.worker.terminate();
          done(msg);
        };
      }
    }
    crew = [];
  }
  /* signal.stopped 가 켜지면 아직 안 나간 판은 버린다. 돌려주는 rows 는 앞에서부터 끊김 없이 끝난 데까지 — 빨리 끝난 판만 남아 결과가 쏠리지 않게 */
  function map(tasks, onRow, signal) {
    freshen();
    signal = signal || {};
    return new Promise((resolve, reject) => {
      const rows = new Array(tasks.length);
      let left = tasks.length,
        solid = 0,
        failed = null;
      const settle = () => {
        if (left) return;
        if (failed) reject(failed);
        else resolve(rows.slice(0, solid));
      };
      if (!left) return settle();
      const mine = tasks.map((task, i) => ({
        task,
        done: msg => {
          left--;
          if (msg.error && !failed) {
            failed = new Error(msg.error);
            drop();
          }
          if (msg.row) rows[i] = msg.row;
          while (solid < rows.length && rows[solid]) solid++;
          if (msg.row && onRow) onRow(rows, solid);
          settle();
        }
      }));
      const drop = () => {
        for (const job of mine) {
          const at = queue.indexOf(job);
          if (at < 0) continue;
          queue.splice(at, 1);
          left--;
        }
      };
      signal.stop = () => {
        signal.stopped = true;
        drop();
        settle();
      };
      queue.push(...mine);
      feed();
    });
  }
  const close = () => Promise.all(crew.map(x => x.worker.terminate()));
  return { map, close, size: poolSize };
}
module.exports = { createRunner, poolSize };
